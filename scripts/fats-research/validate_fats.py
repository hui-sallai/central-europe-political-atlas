#!/usr/bin/env python3
"""Independent validation of the staged inward FATS layer (owner brief 2026-11-30).

Written separately from the JavaScript builders (standard library only) so that decoding, counts, shares and common
periods are re-derived from the archived raw responses rather than trusted from the builders. Read-only.

    python3 -I scripts/fats-research/validate_fats.py

Requires the staged store (.tmp-fats/fats_staged_observations.json, rebuilt by
`node scripts/fats-research/acquire-eurostat-fats.mjs --offline`) and the candidate store
(.tmp-fats/candidate/fats_observations.json, `node scripts/fats-research/build-fats-store.mjs`).
"""
import csv
import hashlib
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "docs/research-fats/raw"
RESULTS = ROOT / "docs/research-fats/results"
STAGED = ROOT / ".tmp-fats/fats_staged_observations.json"
CANDIDATE = ROOT / ".tmp-fats/candidate/fats_observations.json"
PROPOSAL = ROOT / "docs/research-fats/admission_proposal.json"
FDI_SHA = "976a4b0b37b288500d056f088c23514d1ba2fc8037971d1a2135b47d0bb59f7c"
GEOS = ["DE", "AT", "PL", "CZ", "SK", "HU", "SI", "HR", "RO", "RS"]
LAYER_YEARS = {"ifats_ebs": (2021, 2100), "ifats_fats": (2008, 2020), "ifats_pre2008": (2003, 2007), "egi_ratio": (2008, 2100),
               "sbs_ebs": (2021, 2100), "sbs_hist": (2005, 2020)}
UNIT_SUFFIX = {"MEUR": "MIO_EUR", "_NR": "NR", "TEUR": "THS_EUR", "_PC": "PC"}
ADDITIVE = {"ENT_NR", "EMP_NR", "AV_MEUR", "NETTUR_MEUR", "VAL_OUT_MEUR", "EXPN_SAL_BEN_MEUR", "GRSINV_TNCA_MEUR", "PUR_MEUR",
            "V11110", "V16110", "V16130", "V12150", "V12110", "V12120", "V13310", "V15110"}
CODES = {"ifats_ebs": ("WORLD", "WRL_REST"), "ifats_fats": ("WORLD", "WRL_X_REP"), "ifats_pre2008": ("WORLD", "WRL_X_REP")}
SBS = {"ifats_ebs": "sbs_ebs_totals", "ifats_fats": "sbs_hist_totals"}

results = []


def record(name, ok, detail):
    results.append({"check": name, "status": "pass" if ok else "FAIL", "detail": detail})


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def decode(doc):
    """JSON-stat 2.0 → list of (dims, value, flag). Row-major order over doc['id'] with sizes doc['size']."""
    ids, size = doc["id"], doc["size"]
    cats = []
    for d in ids:
        index = doc["dimension"][d]["category"]["index"]
        cats.append([k for k, _ in sorted(index.items(), key=lambda kv: kv[1])] if isinstance(index, dict) else list(index))
    values = doc.get("value") or {}
    status = doc.get("status") or {}
    if isinstance(values, list):
        values = {str(i): v for i, v in enumerate(values) if v is not None}
    keys = sorted({int(k) for k in values} | {int(k) for k in status})
    out = []
    for key in keys:
        dims, rem = {}, key
        for i in reversed(range(len(ids))):
            dims[ids[i]] = cats[i][rem % size[i]]
            rem //= size[i]
        out.append((dims, values.get(str(key)), status.get(str(key))))
    return out


def main():
    manifest = json.loads((RAW / "manifest.json").read_text())
    # 1. raw hashes
    bad = [q["raw_file"] for q in manifest["queries"].values() if sha(ROOT / q["raw_file"]) != q["sha256"]]
    bad += [t["dataflow_file"] for t in manifest["tables"].values() if sha(ROOT / t["dataflow_file"]) != t["dataflow_sha256"]]
    bad += [c["file"] for c in manifest["constraints"].values() if sha(ROOT / c["file"]) != c["sha256"]]
    ev = json.loads((RAW / "evidence/evidence_manifest.json").read_text())
    bad += [f for f, v in ev["files"].items() if sha(RAW / "evidence" / f) != v["sha256"]]
    # archived evidence must not carry per-request client data (IP addresses, portal session tokens)
    leaks = [str(f.relative_to(ROOT)) for f in RAW.rglob("*") if f.is_file() and f.suffix in (".htm", ".html", ".txt", ".tsv", ".xml", ".json")
             and re.search(rb"(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])|authToken|p_auth=|JSESSIONID|getRemoteAddr", f.read_bytes())]
    record("no client IP address or session token in the raw archive", not leaks, f"files with matches: {leaks}")
    record("raw response, dataflow, constraint and evidence hashes", not bad,
           f"{len(manifest['queries'])} responses, {len(manifest['tables'])} dataflows, {len(manifest['constraints'])} constraints, {len(ev['files'])} evidence files; mismatches: {bad}")

    # 2. independent decoding vs the staged store
    staged = json.loads(STAGED.read_text())
    store = {r["id"]: r for r in staged["records"]}
    record("no duplicate observation ids (staged store)", len(store) == len(staged["records"]), f"{len(staged['records'])} records, {len(store)} unique ids")
    mine = {}
    per_query = {}
    for qid, q in manifest["queries"].items():
        doc = json.loads((ROOT / q["raw_file"]).read_text())
        n = 0
        for dims, value, flag in decode(doc):
            if dims["geo"] not in GEOS:
                continue
            nace = dims.get("nace_r2") or dims.get("nace_r1")
            indic = dims.get("indic_sbs") or dims.get("indic_sb")
            oid = ":".join([qid, dims["geo"], dims["time"], nace, indic, dims.get("c_ctrl") or "NA"])
            mine[oid] = (value, flag)
            n += 1
        per_query[qid] = n
    missing = [k for k in mine if k not in store]
    extra = [k for k in store if k not in mine]
    diff = [k for k, (v, f) in mine.items() if k in store and (store[k]["value"] != v or (store[k]["obs_flag"] or None) != (f or None))]
    record("independent JSON-stat decoding reproduces every staged record (id, value, flag)", not (missing or extra or diff),
           f"decoded {len(mine)}; missing {len(missing)}, extra {len(extra)}, differing {len(diff)}; per query {per_query}")
    record("observation count", staged["record_count"] == len(mine) == len(store), f"record_count {staged['record_count']}")

    # 3. units and framework separation
    unit_bad, year_bad, class_bad = [], [], []
    for r in staged["records"]:
        code = r["indicator_code"]
        expected = next((u for s, u in UNIT_SUFFIX.items() if code.endswith(s)), None)
        if re.fullmatch(r"V\d{5}", code):
            expected = "NR" if code in ("V11110", "V16110", "V16130") else "MIO_EUR" if code in ("V12150", "V12110", "V12120", "V13310", "V15110") else "THS_EUR"
        if code.endswith("PCH_PRE"):
            expected = "PCH_PRE"
        if expected != r["unit"]:
            unit_bad.append(r["id"])
        lo, hi = LAYER_YEARS[r["layer"]]
        if not lo <= int(r["period"]) <= hi:
            year_bad.append(r["id"])
        if (r["layer"] == "ifats_pre2008") != (r["classification"] == "NACE_R1_1"):
            class_bad.append(r["id"])
    record("unit consistency (indicator code → unit)", not unit_bad, f"mismatches {len(unit_bad)} {unit_bad[:3]}")
    record("statistical-framework separation (periods within layer bounds; NACE Rev. 1.1 only in the pre-2008 layer)", not (year_bad or class_bad),
           f"out-of-bounds {len(year_bad)} {year_bad[:3]}; classification {len(class_bad)}")

    # 4. confidentiality and missing data preserved
    conf_val = [r["id"] for r in staged["records"] if "c" in (r["obs_flag"] or "").lower() and r["value"] is not None]
    null_unflagged = [r["id"] for r in staged["records"] if r["value"] is None and not r["obs_flag"]]
    zero_flagged = [r["id"] for r in staged["records"] if r["value"] == 0 and r["status"] == "confidential"]
    raw_null = sum(1 for v, f in mine.values() if v is None)
    st_null = sum(1 for r in staged["records"] if r["value"] is None)
    record("confidential and missing cells preserved (no value on 'C', no unflagged null, nulls equal raw)",
           not (conf_val or null_unflagged or zero_flagged) and raw_null == st_null, f"value on C {len(conf_val)}; unflagged null {len(null_unflagged)}; raw nulls {raw_null} = staged nulls {st_null}")

    # 5. shares re-derived independently
    def find(layer, geo, period, nace, indic, ctrl):
        for qid, q in manifest["queries"].items():
            if q["layer"] != layer:
                continue
            r = store.get(":".join([qid, geo, period, nace, indic, ctrl]))
            if r:
                return r
        return None

    rows = list(csv.DictReader((RESULTS / "foreign_control_shares.csv").open()))
    share_bad, elig_bad = [], []
    for row in rows:
        layer = row["layer"]
        allc, forc = CODES[layer]
        a = find(layer, row["geo"], row["period"], row["nace"], row["indicator"], allc)
        f = find(layer, row["geo"], row["period"], row["nace"], row["indicator"], forc)
        # documented rule: a share needs a positive all-enterprise denominator (value added can be negative)
        expect = 100 * f["value"] / a["value"] if a and f and a["value"] is not None and a["value"] > 0 and f["value"] is not None else None
        got = float(row["share_pct"]) if row["share_pct"] else None
        if (expect is None) != (got is None) or (expect is not None and abs(expect - got) > 0.0051):  # 2-decimal rounding
            share_bad.append(row["numerator_id"] or row["denominator_id"])
        if row["indicator"] not in ADDITIVE:
            share_bad.append(f"non-additive {row['indicator']}")
        # population check re-derived from SBS for the same code (parent section where SBS lacks the code)
        if got is not None and layer in SBS:
            def pop(nace):
                # "absent" only when SBS publishes no cell for the code; a withheld SBS cell fails the check
                s = store.get(":".join([SBS[layer], row["geo"], row["period"], nace, row["indicator"], "NA"]))
                w = find(layer, row["geo"], row["period"], nace, row["indicator"], "WORLD")
                if not s:
                    return "absent"
                return bool(w and w["value"] is not None and s["value"] not in (None, 0) and abs(w["value"] / s["value"] - 1) <= 0.02)
            ok = pop(row["nace"])
            if ok == "absent" and re.match(r"^[B-S]\d", row["nace"]):
                ok = pop(row["nace"][0])
            ok = ok is True
            dflag = "d" in (a["obs_flag"] or "") or "d" in (f["obs_flag"] or "")
            expected_elig = bool(ok) and not dflag
            if expected_elig != (row["cross_country_eligible"] == "true"):
                elig_bad.append(f"{row['geo']}:{row['period']}:{row['nace']}:{row['indicator']}")
    record("foreign-controlled shares re-derived from the staged cells (same table, year, NACE, additive variable)", not share_bad,
           f"{len(rows)} share rows; mismatches {len(share_bad)} {share_bad[:3]}")
    record("FATS/SBS denominator compatibility and flag-d eligibility re-derived", not elig_bad, f"mismatches {len(elig_bad)} {elig_bad[:3]}")

    # 6. common periods re-derived for every series
    cp = json.loads((RESULTS / "common_periods.json").read_text())
    elig = {}
    for row in rows:
        elig[(row["layer"], row["geo"], row["period"], row["nace"], row["indicator"])] = (row["share_pct"] != "", row["cross_country_eligible"] == "true")
    cp_bad = []
    for key, entry in cp["series"].items():
        layer, nace, indic = key.split("|")
        periods = sorted({p for (l, g, p, n, i) in elig if l == layer})
        for group, members in cp["groups"].items():
            pub = [p for p in periods if all(elig.get((layer, g, p, nace, indic), (False, False))[0] for g in members)]
            el = [p for p in periods if all(elig.get((layer, g, p, nace, indic), (False, False))[1] for g in members)]
            if pub != entry[group]["published_common"] or el != entry[group]["eligible_common"]:
                cp_bad.append(f"{key}|{group}")
    record("common periods re-derived (published and eligible, every series and group)", not cp_bad, f"{len(cp['series'])} series × {len(cp['groups'])} groups; mismatches {len(cp_bad)} {cp_bad[:3]}")

    # 7. candidate store: hash, count, ids, values identical to the staged cells
    cand_text = CANDIDATE.read_bytes()
    cand = json.loads(cand_text)
    proposal = json.loads(PROPOSAL.read_text())
    ids, cand_bad = set(), []
    for row in cand["rows"]:
        vals = [cand["dictionaries"][c][row[i]] if c in cand["dictionaries"] else row[i] for i, c in enumerate(cand["columns"])]
        rec = dict(zip(cand["columns"], vals))
        oid = ":".join([rec["query_id"], rec["geo"], rec["period"], rec["nace"], rec["indicator_code"], rec["c_ctrl"] or "NA"])
        ids.add(oid)
        s = store.get(oid)
        if not s or s["value"] != rec["value"] or (s["obs_flag"] or None) != (rec["obs_flag"] or None) or s["status"] != rec["status"]:
            cand_bad.append(oid)
    ok = hashlib.sha256(cand_text).hexdigest() == proposal["candidate_store"]["sha256"] and len(cand["rows"]) == proposal["candidate_store"]["record_count"] == len(ids)
    record("candidate store matches the admission proposal hash and the staged cells", ok and not cand_bad,
           f"{len(cand['rows'])} rows, {len(ids)} unique ids, sha256 {hashlib.sha256(cand_text).hexdigest()}; cell mismatches {len(cand_bad)}")
    raw_ok = all(proposal["raw_responses"][q]["sha256"] == m["sha256"] for q, m in manifest["queries"].items()) and len(proposal["raw_responses"]) == len(manifest["queries"])
    record("admission proposal lists every raw response with its exact hash", raw_ok, f"{len(proposal['raw_responses'])} listed")

    # 8. existing FDI store invariance and frozen boundaries
    fdi = [sha(ROOT / "src/data/fdi/fdi_observations.json"), sha(ROOT / "public/research-data/fdi_observations.json")]
    record("admitted FDI store and public mirror unchanged", fdi == [FDI_SHA, FDI_SHA], f"{fdi}")
    base = subprocess.run(["git", "merge-base", "HEAD", "origin/main"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    changed = subprocess.run(["git", "diff", "--name-only", base], cwd=ROOT, capture_output=True, text=True).stdout.split()
    untracked = subprocess.run(["git", "ls-files", "--others", "--exclude-standard"], cwd=ROOT, capture_output=True, text=True).stdout.split()
    frozen = [p for p in changed + untracked if p.startswith(("src/", "public/", "tests/ui/__screenshots__/")) or re.search(r"(preregistration|closure|simulation|frozen_output_hashes)", p)]
    record("frozen boundaries: no change under src/, public/ or screenshot baselines; no hash-registered file touched", not frozen,
           f"base {base[:12]}; changed or new files outside docs/scripts/.gitignore: {frozen}")

    width = max(len(r["check"]) for r in results)
    for r in results:
        print(f"{r['status']:4}  {r['check']:<{width}}  {r['detail']}")
    failed = [r for r in results if r["status"] != "pass"]
    print(json.dumps({"status": "fail" if failed else "pass", "checks": len(results), "failed": len(failed)}))
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
