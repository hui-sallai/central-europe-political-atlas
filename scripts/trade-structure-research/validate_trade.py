#!/usr/bin/env python3
"""Independent validator for the staged product-trade layer (owner brief 2026-12-01).

Standard library only; shares no code with the Node scripts. It decodes the archived gzip JSON-stat responses itself and
re-derives every gate, share, interval, RCA value, common period and the candidate selection.

    python3 -I scripts/trade-structure-research/validate_trade.py
"""
import csv
import gzip
import hashlib
import json
import math
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs/research-trade-structure"
RAW = OUT / "raw"
REPS = ["DE", "AT", "PL", "CZ", "SK", "HU", "SI", "HR", "RO", "XS"]
EU27 = ["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK"]
AGG = ["WORLD", "INT_EU27_2020", "EXT_EU27_2020"]
COUNTRY_PARTNERS = ["DE", "AT", "FR", "IT", "NL", "US", "CN", "KR", "JP", "PL", "CZ", "SK", "HU", "SI", "HR", "RO", "XS", "GB", "CH", "TR", "RU", "HK", "TW"]
CHAPTERS = [f"{i:02d}" for i in range(1, 98) if i != 77] + ["99"]
YEARS = [str(y) for y in range(2002, 2026)]
FOCUS = ["27", "30", "39", "40", "72", "84", "85", "87", "90", "94"]
FDI_SHA = "976a4b0b37b288500d056f088c23514d1ba2fc8037971d1a2135b47d0bb59f7c"
FATS_SHA = "3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a"
ALLOWED_CHANGES = (".gitignore", "docs/research-trade-structure/", "scripts/trade-structure-research/")
BACKLOG_FILE = "development_backlog.json"  # the shared research backlog under docs/ (one appended block)

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))


def sha(b):
    return hashlib.sha256(b).hexdigest()


def read_csv(p):
    with open(p, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def num(s):
    return None if s in ("", None) else float(s)


def close(a, b, tol=1e-6):
    if a is None or b is None:
        return a is None and b is None
    return abs(a - b) <= tol * max(1.0, abs(b))


manifest = json.loads((RAW / "manifest.json").read_text())

# 1. leak check: no client IP or session tokens in archived bytes or evidence captures
leak = re.compile(rb"(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])|authToken|p_auth=|JSESSIONID|getRemoteAddr")
leaks = []
for p in sorted(RAW.rglob("*")):
    if p.is_file():
        b = gzip.decompress(p.read_bytes()) if p.suffix == ".gz" else p.read_bytes()
        if p.name.endswith(".xml.gz"):
            b = re.sub(rb"urn:sdmx:[^\"]*", b"", b)  # SDMX URNs carry version numbers like 1.0.0.0-style strings
        m = leak.search(b)
        if m:
            leaks.append(f"{p.name}:{m.group(0)[:20]!r}")
check("no_ip_or_session_token_in_archive", not leaks, "; ".join(leaks[:5]))

# 2. hashes (decompressed raw + archive bytes), structures and evidence captures
bad = []
for k, m in {**manifest["structures"], **manifest["queries"]}.items():
    f = ROOT / m["raw_file"]
    a = f.read_bytes()
    if sha(gzip.decompress(a)) != m["raw_sha256"]:
        bad.append(f"{k} raw")
    if m.get("archive_sha256") and sha(a) != m["archive_sha256"]:
        bad.append(f"{k} archive")
ev = json.loads((RAW / "evidence/evidence_manifest.json").read_text())
for e in ev["files"]:
    if sha((RAW / "evidence" / e["file"]).read_bytes()) != e["capture_sha256"]:
        bad.append(e["file"])
check("archive_hashes", not bad, "; ".join(bad))

# 3. independent JSON-stat decoding
V = {}
dups = []
counts = {}
units_bad = []
neg = 0
for q in manifest["query_order"]:
    m = manifest["queries"][q]
    if m["source"] != "eurostat_comext":
        continue
    doc = json.loads(gzip.decompress((ROOT / m["raw_file"]).read_bytes()))
    ids, size = doc["id"], doc["size"]
    cats = []
    for d in ids:
        idx = doc["dimension"][d]["category"]["index"]
        cats.append([c for c, _ in sorted(idx.items(), key=lambda kv: kv[1])])
    n = 0
    for key, v in doc["value"].items():
        i = int(key)
        coord = {}
        for d, s, c in zip(reversed(ids), reversed(size), reversed(cats)):
            coord[d] = c[i % s]
            i //= s
        k = (q, coord["reporter"], coord["partner"], coord["product"], "exports" if coord["flow"] == "2" else "imports", coord["indicators"], coord["time"])
        if k in V:
            dups.append(k)
        V[k] = v
        n += 1
        if coord["indicators"] not in ("VALUE_EUR", "QUANTITY_KG") or coord["freq"] != "A":
            units_bad.append(k)
        if isinstance(v, (int, float)) and v < 0:
            neg += 1
    counts[q] = n
    if n != m["cells"]:
        dups.append((q, "cells", n, m["cells"]))
check("independent_decoding_counts", all(counts[q] == manifest["queries"][q]["cells"] for q in counts), str(sum(counts.values())))
check("no_duplicate_cells", not dups, str(dups[:3]))
check("units_and_frequency", not units_bad, str(units_bad[:3]))
check("trade_values_non_negative", neg == 0, str(neg))

staged = ROOT / ".tmp-trade/trade_staged_observations.json"
if staged.exists():
    b = staged.read_bytes()
    st = json.loads(b)
    check("staged_store_hash_and_count", sha(b) == manifest["staged_store"]["sha256"] and st["record_count"] == len(V) == manifest["staged_store"]["record_count"], f"{st['record_count']} vs {len(V)}")
else:
    check("staged_store_hash_and_count", False, "run acquire-comext-trade.mjs --offline first")

# 4. reporter / partner / product scope
scope_bad = []
for (q, rep, partner, product, flow, ind, y) in V:
    if q == "hs2_eu27_reference":
        if rep not in EU27 or partner != "WORLD":
            scope_bad.append((q, rep, partner))
    elif rep not in REPS:
        scope_bad.append((q, rep))
    if q.startswith("hs2_") and product not in CHAPTERS + ["TOTAL"]:
        scope_bad.append((q, product))
    if partner not in AGG + COUNTRY_PARTNERS or partner == rep:
        scope_bad.append((q, rep, partner))
check("reporter_partner_product_scope", not scope_bad, str(scope_bad[:3]))


def val(q, rep, partner, product, flow, y, ind="VALUE_EUR"):
    return V.get((q, rep, partner, product, flow, ind, y))


def bq(rep):
    return f"hs2_bilateral_{rep}"


# 5. HS2 gates and product shares
gates = {}
for rep in REPS:
    for flow in ("exports", "imports"):
        for y in YEARS:
            tot = val(bq(rep), rep, "WORLD", "TOTAL", flow, y)
            if tot is None:
                continue
            s = sum(val(bq(rep), rep, "WORLD", c, flow, y) or 0 for c in CHAPTERS)
            gap = (s - tot) / tot if tot > 0 else None
            un = (val(bq(rep), rep, "WORLD", "99", flow, y) or 0) / tot if tot > 0 else None
            reasons = []
            if not tot > 0:
                reasons.append("total_not_positive")
            if gap is None or abs(gap) > 0.005:
                reasons.append("product_identity_gap")
            if un is None or un > 0.05:
                reasons.append("unallocated_above_5pct")
            if rep == "XS" and int(y) < 2010:
                reasons.append("serbia_trade_system_before_2010")
            gates[(rep, flow, y)] = reasons
gate_rows = read_csv(OUT / "results/product_gates_hs2.csv")
gbad = [r for r in gate_rows if (r["eligible"] == "true") != (not gates.get((r["reporter"], r["flow"], r["year"]), ["missing"])) or r["reasons"] != ";".join(gates[(r["reporter"], r["flow"], r["year"])])]
check("hs2_gates", len(gate_rows) == len(gates) and not gbad, f"{len(gate_rows)} rows, {len(gbad)} mismatches")

share_rows = read_csv(OUT / "results/product_shares_hs2.csv")
sbad = 0
for r in share_rows:
    q = bq(r["reporter"])
    v = val(q, r["reporter"], "WORLD", r["product"], r["flow"], r["year"])
    t = val(q, r["reporter"], "WORLD", "TOTAL", r["flow"], r["year"])
    exp_ok = not gates[(r["reporter"], r["flow"], r["year"])]
    if v != num(r["value_eur"]) or t != num(r["total_eur"]) or not t > 0 or abs(100 * v / t - num(r["share_pct"])) > 5e-7 or (r["cross_country_eligible"] == "true") != exp_ok:
        sbad += 1
    if r["denominator_id"].split(":")[:3] != r["numerator_id"].split(":")[:3] or r["denominator_id"].split(":")[3] != "TOTAL":
        sbad += 1
expected_share_rows = sum(1 for (rep, flow, y) in gates for c in CHAPTERS if val(bq(rep), rep, "WORLD", c, flow, y) is not None)
check("product_shares_recomputed", sbad == 0 and len(share_rows) == expected_share_rows, f"{len(share_rows)} rows, {sbad} mismatches")

# 6. product concentration intervals
cbad = 0
for r in read_csv(OUT / "results/product_concentration_hs2.csv"):
    rep, flow, y = r["reporter"], r["flow"], r["year"]
    tot = val(bq(rep), rep, "WORLD", "TOTAL", flow, y)
    s = [val(bq(rep), rep, "WORLD", c, flow, y) / tot for c in CHAPTERS if c != "99" and val(bq(rep), rep, "WORLD", c, flow, y) is not None]
    lo = sum(x * x for x in s)
    gap = (sum(val(bq(rep), rep, "WORLD", c, flow, y) or 0 for c in CHAPTERS) - tot) / tot
    res = max(0.0, (val(bq(rep), rep, "WORLD", "99", flow, y) or 0) / tot + max(0.0, -gap))
    hi = lo + 2 * max(s) * res + res * res
    if abs(lo - num(r["hhi_lower"])) > 1e-6 or abs(hi - num(r["hhi_upper"])) > 1e-6:
        cbad += 1
check("product_concentration_intervals", cbad == 0, str(cbad))

# 7. RCA with explicit reference groups
ref = "hs2_eu27_reference"
complete = [y for y in YEARS if all((val(ref, g, "WORLD", "TOTAL", "exports", y) or 0) > 0 for g in EU27)]
rbad = 0
rca_rows = read_csv(OUT / "results/specialisation_rca_reference.csv")
for r in rca_rows:
    rep, y, c = r["reporter"], r["year"], r["product"]
    x = val(bq(rep), rep, "WORLD", c, "exports", y)
    xt = val(bq(rep), rep, "WORLD", "TOTAL", "exports", y)
    if y in complete:
        et = sum(val(ref, g, "WORLD", "TOTAL", "exports", y) for g in EU27)
        ec = sum(val(ref, g, "WORLD", c, "exports", y) or 0 for g in EU27)
        exp = (x / xt) / (ec / et) if ec > 0 else None
    else:
        exp = None
    got = num(r["rca_eu27_reference"])
    if (exp is None) != (got is None) or (exp is not None and abs(exp - got) > 1e-6 * max(1, exp)):
        rbad += 1
    members = [m for m in REPS if not gates.get((m, "exports", y), ["x"])]
    if len(members) == 10:
        at = sum(val(bq(m), m, "WORLD", "TOTAL", "exports", y) for m in REPS)
        ac = sum(val(bq(m), m, "WORLD", c, "exports", y) or 0 for m in REPS)
        exp2 = (x / xt) / (ac / at) if ac > 0 else None
    else:
        exp2 = None
    got2 = num(r["specialisation_atlas10_reference"])
    if (exp2 is None) != (got2 is None) or (exp2 is not None and abs(exp2 - got2) > 1e-6 * max(1, exp2)):
        rbad += 1
    if "world" in r["label"].lower() and "not world" not in r["label"].lower():
        rbad += 1
check("rca_reference_groups", rbad == 0 and len(rca_rows) > 0, f"{len(rca_rows)} rows, {rbad} mismatches, EU27 complete years {complete[0] if complete else None}–{complete[-1] if complete else None}")
incons = read_csv(OUT / "results/reference_query_consistency.csv")
check("eu27_reference_matches_bilateral_queries", len(incons) == 0, str(len(incons)))

# 8. bilateral exposure: same-query WORLD denominators, published values only, aggregates never summed
bbad = 0
bil = read_csv(OUT / "results/bilateral_product_exposure.csv")
for r in bil:
    q = bq(r["reporter"])
    v = val(q, r["reporter"], r["partner"], r["product"], r["flow"], r["year"])
    w = val(q, r["reporter"], "WORLD", r["product"], r["flow"], r["year"])
    if v != num(r["value_eur"]) or w != num(r["world_eur"]) or abs(100 * v / w - num(r["share_of_world_pct"])) > 5e-7:
        bbad += 1
    if r["denominator_id"].split(":")[2] != "WORLD" or r["numerator_id"].split(":")[0] != r["denominator_id"].split(":")[0]:
        bbad += 1
check("bilateral_shares_same_query_world_denominator", bbad == 0 and len(bil) > 0, f"{len(bil)} rows, {bbad} mismatches")

pbad = 0
pc = read_csv(OUT / "results/partner_concentration_bounds.csv")
for r in pc:
    q = bq(r["reporter"])
    w = val(q, r["reporter"], "WORLD", r["product"], r["flow"], r["year"])
    sh = [val(q, r["reporter"], p, r["product"], r["flow"], r["year"]) / w for p in COUNTRY_PARTNERS if p != r["reporter"] and val(q, r["reporter"], p, r["product"], r["flow"], r["year"]) is not None]
    cov = sum(sh)
    lo = sum(s * s for s in sh)
    res = max(0.0, 1 - cov)
    hi = min(1.0, lo + 2 * max(sh + [0]) * res + res * res)
    if abs(lo - num(r["hhi_lower"])) > 1e-6 or abs(hi - num(r["hhi_upper"])) > 1e-6 or (r["point_value_eligible"] == "true") != (res <= 0.05):
        pbad += 1
    if r["point_value_eligible"] != "true" and r["hhi_point"] != "":
        pbad += 1
check("partner_concentration_intervals", pbad == 0 and len(pc) > 0, f"{len(pc)} rows, {pbad} mismatches, {sum(r['point_value_eligible'] == 'true' for r in pc)} point-eligible")

# 9. strategic products: published values; unit values only with positive mass; same-query TOTAL
tbad = 0
strat = read_csv(OUT / "results/strategic_products.csv")
for r in strat:
    q = r["numerator_id"].split(":")[0]
    v = val(q, r["reporter"], "WORLD", r["code"], r["flow"], r["year"])
    kg = val(q, r["reporter"], "WORLD", r["code"], r["flow"], r["year"], "QUANTITY_KG")
    if v != num(r["value_eur"]) or (kg if kg is not None else None) != num(r["net_mass_kg"]):
        tbad += 1
    if r["unit_value_eur_per_kg"] and not (kg and kg > 0 and abs(v / kg - num(r["unit_value_eur_per_kg"])) <= 1e-6 * max(1, v / kg)):
        tbad += 1
    if r["denominator_id"].split(":")[0] != q:
        tbad += 1
check("strategic_products", tbad == 0 and len(strat) > 0, f"{len(strat)} rows, {tbad} mismatches")

# 10. common periods
cp = json.loads((OUT / "results/common_periods.json").read_text())
cpbad = []
for g, c in cp["groups"].items():
    for flow in ("exports", "imports"):
        exp = [y for y in YEARS if all((m, flow, y) in gates and not gates[(m, flow, y)] for m in c["members"])]
        if c[f"hs2_product_shares_{flow}_eligible"] != exp:
            cpbad.append((g, flow))
    if c["rca_eu27_reference_eligible"] != [y for y in c["hs2_product_shares_exports_eligible"] if y in complete]:
        cpbad.append((g, "rca"))
check("common_periods", not cpbad and cp["eu27_reference_complete_years"] == complete, str(cpbad))

# 11. FATS / FDI integration reads admitted stores without modification and reproduces the source values
fdi_b = (ROOT / "src/data/fdi/fdi_observations.json").read_bytes()
fats_b = (ROOT / "src/data/fats/fats_observations.json").read_bytes()
check("fdi_and_fats_store_invariance", sha(fdi_b) == FDI_SHA and sha(fats_b) == FATS_SHA and sha((ROOT / "public/research-data/fdi_observations.json").read_bytes()) == FDI_SHA and sha((ROOT / "public/research-data/fats_observations.json").read_bytes()) == FATS_SHA)
fats = json.loads(fats_b)
cols = fats["columns"]
dic = fats["dictionaries"]
fats_val = {}
for row in fats["rows"]:
    d = {c: (dic[c][row[i]] if c in dic else row[i]) for i, c in enumerate(cols)}
    fats_val[":".join([d["query_id"], d["geo"], d["period"], d["nace"], d["indicator_code"], d["c_ctrl"] or "NA"])] = d["value"]
fdi_val = {r["id"]: r["value"] for r in json.loads(fdi_b)["records"]}
ibad = 0
bridge = read_csv(OUT / "results/cpa_fats_fdi_bridge.csv")
for r in bridge:
    for share_col, id_col in (("fats_foreign_employment_share_pct", "fats_employment_ids"), ("fats_foreign_value_added_share_pct", "fats_value_added_ids")):
        if not r[id_col]:
            if r[share_col]:
                ibad += 1
            continue
        n_id, d_id = r[id_col].split()
        n, d = fats_val.get(n_id), fats_val.get(d_id)
        if r[share_col] and (n is None or d is None or not d > 0 or abs(round(100 * n / d, 2) - num(r[share_col])) > 0.006):
            ibad += 1
    if r["fdi_id"] and fdi_val.get(r["fdi_id"]) != num(r["fdi_inward_position_meur"]):
        ibad += 1
    for t in r["trade_ids"].split():
        q, rep, p, prod, fl, ind, y = t.split(":")
        if V.get((q, rep, p, prod, "exports" if fl == "2" else "imports", ind, y)) is None:
            ibad += 1
    if "ratio" in r and r.get("ratio"):
        ibad += 1
check("fats_fdi_bridge_reproduces_admitted_values", ibad == 0 and len(bridge) > 0, f"{len(bridge)} rows, {ibad} mismatches")

# 12. candidate store: independent selection, ids, counts, proposal hash
prop = json.loads((OUT / "admission_proposal.json").read_text())
cand_p = ROOT / prop["candidate_store"]["staged_path"]
if cand_p.exists():
    cb = cand_p.read_bytes()
    cand = json.loads(cb)
    cd, cc = cand["dictionaries"], cand["columns"]
    got = set()
    for row in cand["rows"]:
        d = {c: (cd[c][row[i]] if c in cd else row[i]) for i, c in enumerate(cc)}
        got.add((d["query_id"], d["reporter"], d["partner"], d["product"], d["flow"], d["indicator"], d["period"], d["value"]))
    exp = set()
    for k, v in V.items():
        q, rep, partner, product, flow, ind, y = k
        keep = (q.startswith("hs2_bilateral_") and (partner in AGG or product in FOCUS + ["TOTAL"])) or \
               (q.startswith("strategic_") and ((ind == "VALUE_EUR" and partner in AGG + ["DE", "CN", "US", "KR", "JP"]) or (ind == "QUANTITY_KG" and partner == "WORLD"))) or \
               (q == "cpa_structure" and (partner in AGG or re.fullmatch(r"\d\d|TOTAL", product))) or \
               q in ("hs2_eu27_reference", "bec4_enduse")
        if keep:
            exp.add(k + (v,))
    check("candidate_store_selection_and_hash", got == exp and len(cand["rows"]) == len(exp) == prop["candidate_store"]["record_count"] and sha(cb) == prop["candidate_store"]["sha256"],
          f"{len(cand['rows'])} rows; expected {len(exp)}")
else:
    check("candidate_store_selection_and_hash", False, "run build-trade-store.mjs first")
pr = prop.get("raw_responses", {})
check("proposal_raw_hashes", pr and all(manifest["queries"][q]["raw_sha256"] == h for q, h in pr.items()) and set(pr) == {q for q in manifest["queries"] if manifest["queries"][q]["source"] == "eurostat_comext"})

# 13. frozen boundaries: only the research paths change relative to the merge-base with origin/main
base = subprocess.run(["git", "merge-base", "HEAD", "origin/main"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
changed = set(subprocess.run(["git", "diff", "--name-only", base], cwd=ROOT, capture_output=True, text=True).stdout.split())
changed |= {l[3:] for l in subprocess.run(["git", "status", "--porcelain", "--untracked-files=all"], cwd=ROOT, capture_output=True, text=True).stdout.splitlines()}
# Owner approval 2026-12-01 of the admission proposal adds exactly one refresh run. Its governance and test files are an
# explicit list; its data files must carry the exact hashes of the owner_approved register record (checked below).
ADMISSION_RUN = "eurostat-comext-products-20261201"
ADMISSION_CODE = {
    ".claude/hooks/research-data-writers.json", "docs/legal-security/data_refresh_amendments.json",
    "docs/political-data/source-closure/data-refresh-amendments.mjs", "scripts/data-refresh/apply.mjs",
    "scripts/data-refresh/lib.mjs", "scripts/data-refresh/units.mjs", "src/lib/refreshProvenance.ts",
    "tests/tooling/data-refresh-amendments.test.mjs", "tests/tooling/institutions-registry.test.mjs",
    "tests/tooling/refresh-provenance.test.mjs", "tests/tooling/trade-refresh-admission.test.mjs",
    "tests/ui/data-refresh-provenance.spec.ts",
    # Owner approval 2026-12-01 of the exact refreshProvenance.ts hash (UI amendment trade-refresh-history-summary-2026-12-01).
    "docs/legal-security/ui_governance_amendments.json",
}
LEDGER = "src/data/data-refresh/refresh_ledger.jsonl"
register = json.loads((ROOT / "docs/legal-security/data_refresh_amendments.json").read_text())
approved = [r for r in register["refreshes"] if r["run_id"] == ADMISSION_RUN and r["status"] == "owner_approved"]
admission_data = {f["path"]: f["sha256"] for f in approved[0]["files"]} if len(approved) == 1 else {}
# Owner approval 2026-12-01 ("批准公开镜像") of the first public mirror: one exact store copy, one attribution file and the
# minimal exporter change. Its code files are an explicit list; its public files must carry the sync record's hashes.
MIRROR_SYNC = "eurostat-comext-products-first-mirror"
MIRROR_CODE = {
    "docs/legal-security/export_mirror_sync_records.json", "docs/political-data/source-closure/ui-amendments.mjs",
    "scripts/export-research-data.mjs", "scripts/trade-structure-research/trade-attribution.mjs",
    "tests/tooling/trade-mirror.test.mjs", "tests/tooling/ui-amendment.test.mjs",
}
syncs = json.loads((ROOT / "docs/legal-security/export_mirror_sync_records.json").read_text())["syncs"]
mirror_records = [r for r in syncs if r["sync_id"] == MIRROR_SYNC and r["status"] == "owner_approved"]
mirror_data = {f["path"]: f["sha256"] for f in mirror_records[0]["files"]} if admission_data and len(mirror_records) == 1 else {}
# Integration can use only the separately owner-approved, hash-pinned presentation set.
# With no arguments the research-stage check retains its original boundary.
integration_paths = set()
if sys.argv[1:] == ["--integration"]:
    presentation_id = "codex-comext-product-research-presentation"
    records = json.loads((ROOT / "docs/legal-security/ui_governance_amendments.json").read_text())["amendments"]
    presentation = [r for r in records if r["amendment_id"] == presentation_id and r["status"] == "owner_approved"]
    flags = ("canonical_data_change_allowed", "public_research_data_change_allowed",
             "political_data_change_allowed", "model_change_allowed", "release_change_allowed")
    valid_record = len(presentation) == 1 and presentation[0].get("baseline") == "e64a2991ee623939182c534e781ea1cbd1654f17"
    if valid_record:
        files = presentation[0].get("files", [])
        valid_record = bool(files) and all(presentation[0].get(flag) is False for flag in flags)
        for item in files:
            path = item["path"]
            if (not re.fullmatch(r"src/(components|lib)/[A-Za-z0-9]+\.tsx?", path)
                    or path.endswith("Engine.ts") or path.endswith("Transforms.ts")
                    or item["classification"] not in ("DATA_PRESENTATION", "SOURCE_ATTRIBUTION_UI", "METHODOLOGY_PRESENTATION")
                    or not (ROOT / path).is_file() or sha((ROOT / path).read_bytes()) != item["sha256"]):
                valid_record = False
                break
        if valid_record:
            integration_paths.update(item["path"] for item in files)
    check("approved_integration_presentation", valid_record, presentation_id)

    # The separately reviewed trade-network fallback is part of an older protected component.
    loading_proposal = OUT / "verification/trade-network-loading-proposal.json"
    loading_path = "src/components/AnalysisWorkbench.tsx"
    loading_digest = "5696b8532636cdd02a0d6036bae94b9c6ac7a48d6b358702891f6802262b83c4"
    valid_loading = False
    if sha(loading_proposal.read_bytes()) == loading_digest:
        requested = json.loads(loading_proposal.read_bytes())["presentation"]
        matching = [r for r in records if r.get("amendment_id") == requested["amendment_id"]]
        valid_loading = (len(matching) == 1 and matching[0].get("status") == "owner_approved"
                         and all(matching[0].get(k) == v for k, v in requested.items())
                         and sha((ROOT / loading_path).read_bytes()) == requested["files"][0]["sha256"])
    check("approved_trade_loading_locale", valid_loading, loading_path)
    if valid_loading:
        integration_paths.add(loading_path)

    # The mobile reference images have their own approval, independent of the UI pins.
    screenshot_proposal = OUT / "verification/mobile-screenshot-proposal.json"
    review_receipt = json.loads((OUT / "verification/presentation-receipt.json").read_text())
    approved_proposal_sha = "81da2b8af7f12d2857c1ba52e628d604a93b54044f648edf9984e532d8e99470"
    valid_screens = (review_receipt.get("status") == "owner_approved"
                     and review_receipt.get("mobile_screenshots", {}).get("proposal_sha256") == approved_proposal_sha
                     and sha(screenshot_proposal.read_bytes()) == approved_proposal_sha)
    screen_paths = set()
    if valid_screens:
        for item in json.loads(screenshot_proposal.read_bytes())["files"]:
            path = item["path"]
            target = ROOT / path
            if not target.is_file() or sha(target.read_bytes()) != item["proposed_sha256"]:
                valid_screens = False
                break
            screen_paths.add(path)
    check("approved_mobile_screenshots", valid_screens and len(screen_paths) == 6,
          "six pinned mobile Data Explorer PNGs; existing thresholds")
    if valid_screens and len(screen_paths) == 6:
        integration_paths.update(screen_paths)

    # The annual comparison may yield to a product-trade URL only at its separately approved file hash.
    link_proposal = OUT / "verification/national-comparison-product-link-proposal.json"
    link_digest = "7d3a7b3caa761f9bced6a7fa9b02d25f0d5ac11c7e16ac86ce4bac92192a25fa"
    link_path = "src/components/NationalComparisonWorkspace.tsx"
    link_receipt = review_receipt.get("preserve_product_research_links", {})
    valid_link = False
    if link_proposal.is_file() and sha(link_proposal.read_bytes()) == link_digest:
        requested = json.loads(link_proposal.read_bytes())["presentation"]
        matching = [r for r in records if r.get("amendment_id") == requested["amendment_id"]]
        valid_link = (len(matching) == 1 and matching[0].get("status") == "owner_approved"
                      and matching[0].get("proposal_sha256") == link_digest
                      and all(matching[0].get(k) == v for k, v in requested.items())
                      and review_receipt.get("status") == "owner_approved"
                      and link_receipt.get("proposal_sha256") == link_digest
                      and link_receipt.get("exact_file") == requested["files"][0]
                      and (ROOT / link_path).is_file()
                      and sha((ROOT / link_path).read_bytes()) == requested["files"][0]["sha256"])
    check("approved_product_link_preservation", valid_link, link_path)
    if valid_link:
        integration_paths.add(link_path)

    integration_paths.update(("tests/ui/trade-product-context.spec.ts", "tests/ui/trade-product-explorer.spec.ts",
                              "tests/tooling/trade-product-research.test.mjs"))
elif sys.argv[1:]:
    raise SystemExit("usage: validate_trade.py [--integration]")

outside = sorted(p for p in changed if not p.startswith(ALLOWED_CHANGES) and not (p.startswith("docs/") and p.endswith("/" + BACKLOG_FILE) and p.count("/") == 2)
                 and not (admission_data and (p in ADMISSION_CODE or p in admission_data))
                 and not (mirror_data and (p in MIRROR_CODE or p in mirror_data))
                 and p not in integration_paths)
check("frozen_boundaries", not outside, ", ".join(outside[:8]))

# 14. admission scope: exactly the approved trade files at their hashes, the ledger as it stood at admission, no unapproved public copy
if admission_data:
    problems = []
    for path_, digest in admission_data.items():
        if path_ == LEDGER:
            lines = (ROOT / LEDGER).read_text().rstrip("\n").split("\n")
            idx = [i for i, l in enumerate(lines) if json.loads(l).get("run_id") == ADMISSION_RUN]
            if len(idx) != 1 or sha(("\n".join(lines[: idx[0] + 1]) + "\n").encode()) != digest:
                problems.append("ledger at admission")
        elif sha((ROOT / path_).read_bytes()) != digest:
            problems.append(path_)
    trade_files = sorted(str(p.relative_to(ROOT)) for p in (ROOT / "src/data/trade").rglob("*") if p.is_file())
    if trade_files != sorted(p for p in admission_data if p.startswith("src/data/trade/")):
        problems.append("unexpected src/data/trade content")
    if prop["candidate_store"]["sha256"] != admission_data.get("src/data/trade/trade_product_observations.json"):
        problems.append("admitted store differs from the proposal")
    if any(p.startswith("public/") and "trade" in p and p not in mirror_data for p in changed):
        problems.append("public trade file without mirror approval")
    check("admission_scope", not problems, ", ".join(problems) or f"{ADMISSION_RUN}: {len(admission_data)} exact files")

# 15. mirror scope: exactly the approved public pair, the store copy byte-identical to the admitted store, and the
# exporter equal to the pin carried by the admission record
if mirror_data:
    problems = []
    store_path = "src/data/trade/trade_product_observations.json"
    public_trade = sorted(str(p.relative_to(ROOT)) for p in (ROOT / "public").rglob("*trade_product*") if p.is_file())
    if public_trade != sorted(mirror_data):
        problems.append("unexpected public trade files")
    for path_, digest in mirror_data.items():
        if not (ROOT / path_).is_file() or sha((ROOT / path_).read_bytes()) != digest:
            problems.append(path_)
    if mirror_data.get("public/research-data/trade_product_observations.json") != admission_data.get(store_path):
        problems.append("store copy is not the admitted store")
    pin = approved[0].get("export_script_pin") or {}
    if pin.get("path") != "scripts/export-research-data.mjs" or sha((ROOT / pin["path"]).read_bytes()) != pin.get("sha256"):
        problems.append("exporter differs from its approved pin")
    check("mirror_scope", not problems, ", ".join(problems) or f"{MIRROR_SYNC}: {len(mirror_data)} exact public files")

w = max(len(n) for n, _, _ in results)
for n, ok, d in results:
    print(f"{'PASS' if ok else 'FAIL'}  {n.ljust(w)}  {d}")
failed = [n for n, ok, _ in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
sys.exit(1 if failed else 0)
