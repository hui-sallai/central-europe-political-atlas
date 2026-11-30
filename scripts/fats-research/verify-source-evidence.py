"""Verify provenance and the sanitized copyright capture without reading a publisher session.

With --published-refs, verify the content digest against every file reachable from the
provided git ls-remote --heads --tags inventory. Only counts and public research IDs
are emitted. This verifier never contacts a server or writes research data.
"""
import argparse
import hashlib
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
DOSSIER = ROOT / "docs/research-fats"
RAW = DOSSIER / "raw"
EVIDENCE = RAW / "evidence"
RESEARCH = "7223c1ec2168ddcb7b426d13706c8ee0bd922d8d"
COMPROMISING_CAPTURE_DIGEST = "f786eb405171b53c9f5f6670fafe30a31f800e0ca66846f370694bb1d5c5524b"
SAFE_CAPTURE_DIGEST = "0596793fe5b312a7b45785ce4ecae24c5aebbcbd551cce9264c1dbfb6ddbcfcc"
# Values must never be included in diagnostics. The discarded response has no public copy.
CLIENT_MARKER = re.compile(
    rb"(?:[?&;]p_auth=|(?:JSESSIONID|Liferay\.authToken)\s*[=:]\s*[\x22\x27]?)[A-Za-z0-9_-]{6,}"
    rb"|(?:clientIp|remoteAddr|remoteAddress|getRemoteAddr)[\x22\x27\s():=.a-zA-Z{}]{0,50}"
    rb"(?:\d{1,3}\.){3}\d{1,3}", re.I
)


def check(ok, message):
    if not ok:
        raise ValueError(message)


def read_json(path):
    return json.loads(path.read_bytes())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git(*args, data=None):
    return subprocess.check_output(["git", *args], cwd=ROOT, input=data)


def official_url(url):
    u = urlsplit(url)
    return u.scheme == "https" and u.netloc == "ec.europa.eu" and u.path.startswith("/eurostat/")


def archive_check():
    evidence = read_json(EVIDENCE / "evidence_manifest.json")
    rights = read_json(DOSSIER / "rights_assessments.json")
    manifest = read_json(RAW / "manifest.json")
    capture = evidence["files"]["eurostat_copyright_notice.txt"]
    check(not capture["full_response_archived"] and capture["full_response_sha256"] == COMPROMISING_CAPTURE_DIGEST,
          "discarded response identity differs")
    check(capture["sha256"] == SAFE_CAPTURE_DIGEST == rights["terms"]["sha256"], "text capture identity differs")
    for name, record in evidence["files"].items():
        check(Path(name).name == name and official_url(record["url"]), "unexpected evidence location")
        data = (EVIDENCE / name).read_bytes()
        check(len(data) == record["bytes"] and sha(data) == record["sha256"], "changed archived evidence")
        check(not CLIENT_MARKER.search(data), "possible client metadata in archived evidence")
    check(set(rights["datasets"]) == set(manifest["tables"]), "dataset rights coverage differs")
    for code, table in manifest["tables"].items():
        flow = ET.parse(RAW / f"dataflow_{code}.xml")
        annotations = {a.findtext("{*}AnnotationType"): a for a in flow.findall(".//{*}Annotation")}
        source = {s.text for s in annotations["SOURCE_INSTITUTIONS"].findall("{*}AnnotationText")}
        check(source == {"Eurostat"}, f"additional or missing institutional attribution: {code}")
        doi = ET.fromstring(annotations["DISSEMINATION_DOI_XML"].findtext("{*}AnnotationTitle"))
        check(doi.findtext(".//{*}notation") == table["doi"] == rights["datasets"][code]["doi"], f"DOI differs: {code}")
        check(rights["datasets"][code]["reuse"] == "cleared_with_conditions", "unexpected rights scope")
    for q, record in manifest["queries"].items():
        response = read_json(ROOT / record["raw_file"])
        check(official_url(record["url"]) and response["source"] == response["extension"]["agencyId"] == "ESTAT",
              f"unexpected data origin: {q}")
    # Check new and modified research material as well as the pinned archive. Exclude
    # ignored private scratch storage. Only the existence of a match is reported.
    candidate_paths = git("ls-files", "-co", "--exclude-standard", "-z", "--",
                          "docs/research-fats", "scripts/fats-research",
                          "tests/tooling/*fats*").split(b"\0")
    checked_paths = 0
    for path in filter(None, candidate_paths):
        file = ROOT / path.decode()
        if file.is_file():
            data = file.read_bytes()
            check(sha(data) != COMPROMISING_CAPTURE_DIGEST and not CLIENT_MARKER.search(data),
                  "possible unsanitized publisher response in the candidate")
            checked_paths += 1
    return {"candidate_research_files_checked": checked_paths,
            "archived_evidence_files": len(evidence["files"]), "attributed_tables": len(manifest["tables"]),
            "estat_responses": len(manifest["queries"]), "sanitized_capture_sha256": SAFE_CAPTURE_DIGEST}


def published_history(ref_file):
    if ref_file:
        refs = {row.split()[0] for row in ref_file.read_text().splitlines() if row.strip()}
    else:
        refs = {RESEARCH}
    check(refs and all(re.fullmatch(r"[0-9a-f]{40}", ref) for ref in refs), "invalid Git reference inventory")
    revisions = ("\n".join(sorted(refs)) + "\n").encode()
    object_ids = git("rev-list", "--objects", "--no-object-names", "--stdin", data=revisions)
    types = git("cat-file", "--batch-check=%(objectname) %(objecttype)", data=object_ids)
    blobs = [line.split()[0] for line in types.splitlines() if line.endswith(b" blob")]
    scanned_bytes = 0
    with subprocess.Popen(["git", "cat-file", "--batch"], cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as reader:
        for oid in blobs:
            reader.stdin.write(oid + b"\n")
            reader.stdin.flush()
            header = reader.stdout.readline().split()
            check(header[:2] == [oid, b"blob"], "incomplete history read")
            size = int(header[2])
            digest = hashlib.sha256()
            remaining = size
            while remaining:
                chunk = reader.stdout.read(min(remaining, 1024 * 1024))
                check(bool(chunk), "truncated Git object")
                digest.update(chunk)
                remaining -= len(chunk)
            check(reader.stdout.read(1) == b"\n", "invalid object boundary")
            check(digest.hexdigest() != COMPROMISING_CAPTURE_DIGEST, "discarded copyright response found in Git history")
            scanned_bytes += size
        reader.stdin.close()
        check(reader.wait() == 0, "Git object reader failed")
    return {"distinct_revision_tips": len(refs), "reachable_blobs": len(blobs),
            "bytes_hashed": scanned_bytes, "discarded_response_matches": 0}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--published-refs", type=Path)
    args = parser.parse_args()
    result = archive_check()
    result["history"] = published_history(args.published_refs)
    print(json.dumps(result, indent=2))
