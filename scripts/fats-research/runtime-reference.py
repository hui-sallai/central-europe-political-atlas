"""Fingerprint every admitted core and controller calculation from the independent Python share audit.

Run audit-share-pairs.py first to materialise its independently decoded, hash-pinned CSV outputs.
Default checks the versioned fingerprints. --record writes the small research-only reference.
"""
import argparse
import csv
import hashlib
import json
from collections import defaultdict
from decimal import Decimal, ROUND_FLOOR
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REVIEW = ROOT / "docs/research-fats/verification"
AUDIT = ROOT / ".tmp-fats/share-audit"


def amount(text):
    if text == "":
        return ""
    s = format(Decimal(text), "f")
    return s.rstrip("0").rstrip(".") if "." in s else s


def share(text):
    # Compare the independently computed shares far below the displayed precision.
    # The non-half-bin offset avoids a language-dependent tie at exact published decimal values.
    return "" if not text else str((Decimal(text) * 1000000 + Decimal("0.314159")).to_integral_value(rounding=ROUND_FLOOR))


def source(filename):
    path = AUDIT / filename
    saved = json.loads((REVIEW / "share-pair-audit.json").read_text())["full_audit_files"][filename]
    if hashlib.sha256(path.read_bytes()).hexdigest() != saved["sha256"]:
        raise ValueError(filename + " does not match independent audit")
    with path.open() as f:
        yield from csv.DictReader(f)


def fingerprint(groups):
    return {group: {"rows": len(rows), "sha256": hashlib.sha256("".join(line + "\n" for line in sorted(rows)).encode()).hexdigest()}
            for group, rows in sorted(groups.items())}


def reference():
    groups = defaultdict(list)
    for r in source("core-pairs.csv"):
        if r["layer"] == "ifats_pre2008":
            continue
        values = [r[k] for k in ("layer", "geo", "year", "nace", "variable", "numerator_id", "denominator_id", "num_flag", "den_flag")]
        values += [amount(r["numerator"]), amount(r["denominator"]), share(r["share_pct"])]
        values += [r[k] for k in ("population", "population_fats_id", "population_sbs_id", "eligibility", "line_from_previous_year")]
        groups["core/" + r["layer"] + "/" + r["geo"]].append("\t".join(values))
    for r in source("all-candidate-controller-pairs.csv"):
        values = [r[k] for k in ("numerator_id", "denominator_id", "table", "variable", "numerator_flag", "denominator_flag")]
        values += [amount(r["numerator"]), amount(r["denominator"]), share(r["share_pct"])]
        q, geo = r["numerator_id"].split(":")[:2]
        groups["controller/" + q + "/" + geo].append("\t".join(values))
    return {"candidate_sha256": "3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a",
            "groups": fingerprint(groups)}


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--record", action="store_true")
    args = p.parse_args()
    expected = json.dumps(reference(), indent=1) + "\n"
    path = REVIEW / "runtime-calculation-reference.json"
    if args.record:
        path.write_text(expected)
    if path.read_text() != expected:
        raise SystemExit("Runtime reference differs")
    print("Runtime calculation fingerprints match the complete independent pair audits.")
