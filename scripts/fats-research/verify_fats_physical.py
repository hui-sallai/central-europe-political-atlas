#!/usr/bin/env python3
"""Audit the immutable FATS candidate against the archived Eurostat cells; standard library, no network.

Run after acquire-eurostat-fats.mjs --offline and build-fats-store.mjs. The original
validate_fats.py separately compares every staged record. This check also reconstructs
candidate membership, compares all nine encoded fields, and distinguishes repeated cells.
"""
import argparse
import csv
import io
import hashlib
import json
import math
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DOSSIER = ROOT / "docs/research-fats"
RAW = DOSSIER / "raw"
CANDIDATE = ROOT / ".tmp-fats/candidate/fats_observations.json"
RECEIPT = DOSSIER / "verification/physical_membership.json"
MANIFEST_SHA = "b7947d2377fea44ee8e46415b3b6488998c8fd714c836a4366a6727112f0e8af"
STAGED_SHA = "55aa27e8d1d2149636ec77692580fdd328db87e311f5ab96651fcdb527113e55"
CANDIDATE_SHA = "3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a"
COLUMNS = ["query_id", "geo", "period", "nace", "indicator_code", "c_ctrl", "value", "obs_flag", "status"]
GEOS = set("AT CZ DE HR HU PL RO RS SI SK".split())
CORE = set("ENT_NR EMP_NR AV_MEUR NETTUR_MEUR V11110 V16110 V12150 V12110".split())
ECONOMY_VARS = set("EMP_NR AV_MEUR V16110 V12150".split())
EGI_SHARE = {"EMP_PC", "AV_PC"}
EGI_CHANGE = {"EMP_PCH_PRE", "AV_PCH_PRE"}
DETAIL = {"ctrl_detail": "WRL_REST", "g1b08_detail": "WRL_X_REP"}
INDUSTRY_ECONOMIES = {"activ_controlling", "g1a08_controlling_a", "g1a08_controlling_b"}
PRIORITY = set("DE AT NL LU US CN_X_HK KR JP FR IT CH UK".split())

# Reviewed against the archived c_ctrl dimension labels. Payment areas, territorial groupings
# and non-allocated categories must never enter a list of individual controlling economies.
ECONOMIES = set("""
AD AE AF AG AI AL AM AN AO AQ AR AS AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EL ER ES ET FI FJ FK FM FO
FR GA GD GE GG GH GI GL GM GN GQ GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP
KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MD ME MG MH MK ML MM MN MO MP MR MS MT
MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PN PS PT PW PY QA RO RS RU RW
SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ
UA UG UK UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE ZA ZM ZW CN_X_HK
""".split())
AGGREGATES = {
    **dict.fromkeys("INT_EU INT_EU25 INT_EU27_2007 INT_EU28 INT_EU27_2020 EXT_EU25 EXT_EU27_2007 EXT_EU28 EXT_EU27_2020".split(), "EU grouping"),
    **dict.fromkeys("EUR AFR AME ASI OCE_PLR".split(), "continental grouping"),
    **dict.fromkeys("EXT_EU_NAL EXT_EU27_2007_NAL".split(), "unallocated"),
    **dict.fromkeys(["WRL_X_REP", "WRL_REST"], "foreign controlled total"),
    **dict.fromkeys(["DOM", "CONTROL"], "domestically controlled total"),
    "ESC_UCI": "equally shared control", "OFFSHO": "offshore centres", "WORLD": "all enterprises",
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read_json(path):
    return json.loads(path.read_bytes())


def sha(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def category(code):
    if code in ECONOMIES:
        return "individual economy"
    require(code in AGGREGATES, f"unreviewed controller {code}")
    return AGGREGATES[code]


def official_unit(label):
    units = {"number": "NR", "million euro": "MIO_EUR", "thousand euro": "THS_EUR",
             "percentage": "PC", "percentage change (t/t-1)": "PCH_PRE"}
    suffix = label.rsplit(" - ", 1)[-1]
    require(suffix in units, f"unreviewed official unit: {suffix}")
    return units[suffix]


def status_label(value, flags):
    flags = (flags or "").lower()
    if not flags:
        require(value is not None, "unflagged absent observation")
        return "published"
    if "c" in flags:
        require(value is None, "confidential cell carries a value")
        return "confidential"
    if value is None and "n" in flags:
        return "not_for_publication"
    if "z" in flags:
        return "not_applicable"
    if value is None:
        return "unavailable_flagged"
    for code, label in (("p", "provisional"), ("r", "revised"), ("e", "estimated"),
                        ("s", "estimated"), ("u", "low_reliability"), ("b", "break_in_series"),
                        ("d", "definition_differs")):
        if code in flags:
            return label
    return "published_flagged"


def decode_jsonstat(doc):
    """Decode the union of sparse value and status indexes; an omitted index has no observation."""
    dims, sizes = doc["id"], doc["size"]
    require((doc["version"], doc["class"]) == ("2.0", "dataset"), "unexpected JSON-stat schema")
    require(len(dims) == len(set(dims)) == len(sizes), "duplicate or mismatched dimensions")
    axes = []
    for dim, size in zip(dims, sizes):
        index = doc["dimension"][dim]["category"]["index"]
        if isinstance(index, dict):
            require(sorted(index.values()) == list(range(size)), f"invalid {dim} positions")
            axis = sorted(index, key=index.get)
        else:
            axis = index
        require(len(axis) == len(set(axis)) == size, f"invalid {dim} size")
        axes.append(axis)
    def sparse(field):
        x = doc.get(field, {})
        if isinstance(x, list):
            return {i: v for i, v in enumerate(x) if v is not None}
        return {int(i): v for i, v in x.items()}
    values, flags = sparse("value"), sparse("status")
    for index in values.keys() | flags.keys():
        require(0 <= index < math.prod(sizes), "invalid cell index")
        i = index
        values_at = {}
        for d, axis in reversed(list(zip(dims, axes))):
            i, offset = divmod(i, len(axis))
            values_at[d] = axis[offset]
        yield values_at, values.get(index), flags.get(index)


def decode_compact(doc):
    require(doc.get("schema_version") == "atlas-fats-store-v1", "unsupported compact schema")
    require(doc["columns"] == COLUMNS, "unsupported columns")
    dictionaries = doc["dictionaries"]
    require(set(dictionaries) == set(COLUMNS) - {"value"}, "invalid compact dictionaries")
    for name, dictionary in dictionaries.items():
        require(isinstance(dictionary, list) and len(dictionary) == len(set(dictionary)), f"invalid dictionary {name}")
        require(all(isinstance(v, str) or (v is None and name in ("c_ctrl", "obs_flag")) for v in dictionary),
                f"invalid dictionary entries for {name}")
    require(len(doc["rows"]) == doc["record_count"], "invalid record count")
    seen = set()
    for row in doc["rows"]:
        require(isinstance(row, list) and len(row) == len(COLUMNS), "invalid compact row width")
        decoded = []
        for code, index in zip(COLUMNS, row):
            if code == "value":
                require(index is None or (type(index) in (int, float) and math.isfinite(index)), "invalid value")
                decoded.append(index)
            else:
                require(type(index) is int and 0 <= index < len(dictionaries[code]), f"invalid {code} index")
                decoded.append(dictionaries[code][index])
        q, geo, year, nace, indicator, controller, value, flag, status = decoded
        require(q in doc["queries"] and geo in GEOS and year.isdigit() and len(year) == 4, "invalid query, country or period")
        require(status == status_label(value, flag), "invalid derived status")
        key = (q, geo, year, nace, indicator, controller)
        require(key not in seen, "duplicate observation ID")
        seen.add(key)
        yield key, value, flag


def oid(key):
    return ":".join(x if x is not None else "NA" for x in key)


def decode_archive(manifest):
    archive = {}
    units = {}
    controls = {}
    counts = Counter()
    by_query = {}
    for q, entry in manifest["queries"].items():
        doc = read_json(ROOT / entry["raw_file"])
        require(doc["updated"] == entry["updated"], f"source update mismatch: {q}")
        dim = doc["dimension"]
        for code, label in dim.get("c_ctrl", {}).get("category", {}).get("label", {}).items():
            # The same REFERENCE-period display name can differ between dated tables.
            controls.setdefault(code, {})[entry["table"]] = label
            category(code)
        indicator = "indic_sbs" if "indic_sbs" in dim else "indic_sb"
        industry = "nace_r1" if "nace_r1" in dim else "nace_r2"
        for code, label in dim[indicator]["category"]["label"].items():
            unit = official_unit(label)
            require(units.setdefault(code, unit) == unit, f"inconsistent unit {code}")
        records = {}
        for dims, value, flag in decode_jsonstat(doc):
            require(dims["freq"] == "A" and dims["geo"] in GEOS, "outside acquired reporting scope")
            key = (dims["geo"], dims["time"], dims[industry], dims[indicator], dims.get("c_ctrl"))
            require(key not in records, f"duplicate {q} cell")
            records[key] = value, flag
            counts["numeric"] += value is not None
            counts[status_label(value, flag)] += 1
        by_query[q] = len(records)
        archive[q] = records
    return archive, controls, units, counts, by_query


def verify_hashes(proposal, manifest):
    expected = {}
    for q, row in manifest["queries"].items():
        path = ROOT / row["raw_file"]
        require(path.stat().st_size == row["bytes"] == proposal["raw_responses"][q]["bytes"], f"size {q}")
        require(row["sha256"] == proposal["raw_responses"][q]["sha256"], f"proposal {q}")
        expected[path] = row["sha256"]
    for t, row in manifest["tables"].items():
        require(row["dataflow_sha256"] == proposal["dataflows"][t], f"dataflow {t}")
        expected[ROOT / row["dataflow_file"]] = row["dataflow_sha256"]
    for t, row in manifest["constraints"].items():
        require(row["sha256"] == proposal["content_constraints"][t], f"constraint {t}")
        expected[ROOT / row["file"]] = row["sha256"]
    for f, row in read_json(RAW / "evidence/evidence_manifest.json")["files"].items():
        expected[RAW / "evidence" / f] = row["sha256"]
    expected[RAW / "manifest.json"] = MANIFEST_SHA
    require(proposal["raw_manifest_sha256"] == MANIFEST_SHA, "manifest proposal")
    for p, digest in expected.items():
        require(sha(p) == digest, f"hash mismatch in {p.name}")
    expected[RAW / "evidence/evidence_manifest.json"] = sha(RAW / "evidence/evidence_manifest.json")
    require(set(expected) == {p for p in RAW.rglob("*") if p.is_file()}, "unexpected archive inventory")
    return {str(p.relative_to(RAW)): h for p, h in sorted(expected.items())}


def overlaps(archive, manifest, included):
    # An exact table identity is table plus all axes. For the cross-table diagnostic only,
    # compare the same framework/axes while omitting table; leave all observations intact.
    previous, scoped = {}, set()
    stats, mismatches = defaultdict(Counter), []
    for q, cells in archive.items():
        table, layer = (manifest["queries"][q][k] for k in ("table", "layer"))
        for key, (v, f) in cells.items():
            full = (q, *key)
            if included is not None and full not in included:
                continue
            table_key = (table, key)
            require(table_key not in scoped, "overlapping slices in same table")
            scoped.add(table_key)
            other = previous.get((layer, key))
            if other is not None:
                t1, q1, v1, f1 = other
                names = " / ".join(sorted((t1, table)))
                count = stats[names]
                count["overlap"] += 1
                count["same_value_and_flag"] += (v, f) == (v1, f1)
                count["different_flags"] += f != f1
                count["different_availability"] += (v is None) != (v1 is None)
                if v1 is not None and v is not None:
                    count["both_numeric"] += 1
                    if v != v1:
                        count["any_numeric_difference"] += 1
                        outside = abs(v - v1) > max(.5, abs(v) * 1e-9)
                        count["dossier_numeric_difference"] += outside
                        mismatches.append({"ids": [oid((q1, *key)), oid(full)], "values": [v1, v],
                                           "flags": [f1, f], "above_dossier_tolerance": outside})
            else:
                previous[layer, key] = (table, q, v, f)
    return {"unique_table_axis_cells": len(scoped), "distinct_framework_axis_coordinates_omitting_table": len(previous),
            "by_table_pair": stats, "all_differing_numerical_pairs": sorted(mismatches, key=lambda m: m["ids"])}


def membership(archive):
    expected, threshold_rows, qualifications = set(), {}, {}
    for q, cells in archive.items():
        if q == "g1a03_aggregate":
            continue
        exact, rounded = set(), set()
        qualified = {}
        if q in DETAIL:
            for (g, y, n, var, code), (v, _) in cells.items():
                if category(code) != "individual economy" or var not in ECONOMY_VARS or v is None:
                    continue
                den = cells.get((g, y, n, var, DETAIL[q]), (None,))[0]
                if den is None or den <= 0:
                    continue
                pct = Decimal(str(v)) * 100 / Decimal(str(den))
                criterion = g, n, var, code
                if pct >= 1:
                    exact.add(criterion)
                # The dossier's Math.round rounds positive values to the nearest .01 before keeping them.
                if pct >= Decimal("0.995"):
                    rounded.add(criterion)
                if pct >= Decimal("0.995") and pct < 1:
                    qualified.setdefault(criterion, []).append({"id": oid((q, g, y, n, var, code)),
                        "denominator_id": oid((q, g, y, n, var, DETAIL[q])), "value": v, "denominator": den})
            for key in sorted((rounded - exact)):
                if key[-1] not in PRIORITY:
                    threshold_rows[oid((q, *key))] = qualified[key]
            qualifications[q] = {
                "exact_geography_industry_variable_controller_groups": len(exact),
                "rounded_groups": len(rounded),
                "rounded_only_excluding_priority": len([key for key in rounded - exact if key[-1] not in PRIORITY]),
            }
        for key in cells:
            g, y, n, var, control = key
            if var not in CORE | EGI_SHARE | EGI_CHANGE:
                continue
            if q in INDUSTRY_ECONOMIES | DETAIL.keys():
                if var not in ECONOMY_VARS:
                    continue
                if (q in DETAIL and category(control) == "individual economy" and control not in PRIORITY and
                        (g, n, var, control) not in exact):
                    continue
            expected.add((q, *key))
    return expected, qualifications, threshold_rows


def check_research_controller_rows(archive, expected):
    rows = list(csv.DictReader(io.StringIO((DOSSIER / "results/controlling_economy_structure.csv").read_text())))
    recorded = {r["id"] for r in rows}
    require(len(rows) == len(recorded), "duplicate research controller identity")
    domains = {
        "ctrl_detail": ("ctrl_detail", "WRL_REST"),
        "g1b08_detail": ("g1b08_detail", "WRL_X_REP"),
        "activ_controlling": ("activ_aggregate", "WRL_REST"),
    }
    groups, maximum = defaultdict(set), {}
    for q, (den_query, control) in domains.items():
        for (g, y, n, var, code), (v, _) in archive[q].items():
            if var not in ECONOMY_VARS or category(code) != "individual economy":
                continue
            if q == "activ_controlling" and n == "B-S_X_O_S94":
                continue  # Only the detailed source supplies the business-economy controller comparison.
            k = (q, g, n, var, code)
            groups[k].add(oid((q, g, y, n, var, code)))
            dv = archive[den_query].get((g, y, n, var, control), (None,))[0]
            if v is None or dv is None or dv <= 0:
                continue
            share = Decimal(str(v)) * 100 / Decimal(str(dv))
            maximum[k] = max(share, maximum.get(k, share))
    eligible, rounded = set(), set()
    near = []
    for k, ids in groups.items():
        high = maximum.get(k)
        if k[-1] in PRIORITY or (high is not None and high >= 1):
            eligible.update(ids)
        elif high is not None and high >= Decimal("0.995"):
            near.append({"query_reporter_nace_variable_controller": oid(k), "max_unrounded_pct": str(high),
                         "rows": len(ids)})
        if k[-1] in PRIORITY or (high is not None and high >= Decimal("0.995")):
            rounded.update(ids)
    require(recorded == rounded, "rounded research controller selection differs from recorded IDs")
    available = {oid(k) for k in expected}
    return {"result_rows": len(rows), "strictly_unrounded_result_rows": len(eligible),
            "rounded_only_groups": sorted(near, key=lambda row: row["query_reporter_nace_variable_controller"]),
            "numerator_ids_missing_from_candidate": sorted(recorded - available),
            "recorded_denominator_ids_missing_from_candidate": sorted({r["denominator_id"] for r in rows if r["denominator_id"]} - available),
            "store_only_rows_in_corresponding_published_result_domains": {
                q: sum(len(ids - recorded) for k, ids in groups.items() if k[0] == q and ids <= available)
                for q in domains}}



def unpaired_sbs(archive, expected):
    # The original population checker indexes WORLD in the matching canonical FATS table.
    # Older Serbian SBS data, in particular, cannot substitute for a historical FATS series.
    missing, numerical = Counter(), Counter()
    examples = {}
    for q, geo, y, n, var, code in sorted(expected, key=oid):
        if q not in ("sbs_hist_totals", "sbs_ebs_totals"):
            continue
        queries = ["activ_aggregate"] if q == "sbs_ebs_totals" else ["g1a08_totals_a", "g1a08_totals_b"]
        if not any((geo, y, n, var, "WORLD") in archive[k] for k in queries):
            missing[geo] += 1
            numerical[geo] += archive[q][(geo, y, n, var, code)][0] is not None
            examples.setdefault(geo, oid((q, geo, y, n, var, code)))
    return {"missing_same_axes_world_by_geo": dict(missing), "count": sum(missing.values()), "numerical_rows": sum(numerical.values()), "examples": examples}


def audit():
    manifest, proposal = read_json(RAW / "manifest.json"), read_json(DOSSIER / "admission_proposal.json")
    hashes = verify_hashes(proposal, manifest)
    require(sha(ROOT / ".tmp-fats/fats_staged_observations.json") == STAGED_SHA, "staged reproduction digest")
    archive, controls, units, statuses, by_query = decode_archive(manifest)
    require(len(archive) == 14 and len(manifest["tables"]) == 9, "source inventory")
    require((sum(by_query.values()), statuses["numeric"], statuses["confidential"]) ==
            (702964, 611625, 87930), "source counts")
    expected, qualifications, threshold_rows = membership(archive)
    candidate = read_json(CANDIDATE)
    require(candidate["status"] == "candidate_not_admitted", "unexpected embedded status")
    require(sha(CANDIDATE) == CANDIDATE_SHA == proposal["candidate_store"]["sha256"], "candidate digest")
    require(CANDIDATE.stat().st_size == proposal["candidate_store"]["bytes"] == 7483954, "candidate size")
    actual, state, eligible_years = set(), Counter(), defaultdict(set)
    nonpositive = Counter()
    candidate_counts, flags, flags_with_values, egi, with_values = Counter(), Counter(), Counter(), Counter(), 0
    for key, v, f in decode_compact(candidate):
        q, g, y, n, var, code = key
        require((v, f) == archive[q][key[1:]], f"candidate-source mismatch {oid(key)}")
        actual.add(key)
        eligible_years[q].add(y)
        candidate_counts[q] += 1
        state[status_label(v, f)] += 1
        flags[f or "(none)"] += 1
        flags_with_values[f or "(none)"] += v is not None
        with_values += v is not None
        if v is not None:
            nonpositive["zeroes"] += v == 0
            nonpositive["negative"] += v < 0
        if var in EGI_SHARE | EGI_CHANGE:
            egi[var] += 1
    require(actual == expected, f"membership disagrees: extra {len(actual-expected)}, missing {len(expected-actual)}")
    require(len(actual) == 269447 and with_values == 233362, "bounded count")
    require(candidate_counts == proposal["candidate_store"]["records_by_query"], "per-query population")
    for q in candidate_counts:
        source, header = manifest["queries"][q], candidate["queries"][q]
        require(all(header[a] == source[b] for a, b in [("table","table"),("layer","layer"),("url","url"),
                    ("retrieved_at","retrieved_at"),("raw_sha256","sha256")]), f"candidate source header {q}")
    require(set(candidate["queries"]) == set(candidate_counts), "unexpected query metadata")
    source_overlap = overlaps(archive, manifest, None)
    require(sum(p["above_dossier_tolerance"] for p in source_overlap["all_differing_numerical_pairs"]) == 13, "cross-table discrepancies")
    controller_observations = Counter(k[-1] for cells in archive.values() for k in cells if k[-1])
    return {
        "research_commit": "7223c1ec2168ddcb7b426d13706c8ee0bd922d8d", "raw_manifest_sha256": MANIFEST_SHA,
        "full_staged_file_sha256": STAGED_SHA, "archive_file_sha256": hashes, "raw_query_rows": by_query, "raw_numeric": statuses.pop("numeric"),
        "raw_statuses": statuses, "raw_overlap": source_overlap, "candidate_sha256": CANDIDATE_SHA,
        "candidate_bytes": CANDIDATE.stat().st_size, "candidate_query_rows": candidate_counts, "candidate_numeric": with_values,
        "candidate_years_by_query": {q: sorted(ys) for q, ys in eligible_years.items()},
        "candidate_statuses": state, "candidate_published_nonpositive": nonpositive, "candidate_original_flags": flags, "candidate_numeric_by_original_flag": flags_with_values,
        "candidate_overlap": overlaps(archive, manifest, actual), "indicator_units_from_official_labels": units,
        "egi_variable_rows": egi, "unpaired_sbs_input_rows": unpaired_sbs(archive, expected), "reviewed_control_categories": {
            c: {"category": category(c), "official_labels": labels, "staged_query_rows": controller_observations[c]}
            for c, labels in controls.items()},
        "full_partner_selection": qualifications, "rounded_only_outside_priorities": threshold_rows,
        "controller_result_ids": check_research_controller_rows(archive, expected),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="compare output with the versioned research receipt")
    parser.add_argument("--write-receipt", action="store_true", help="write only the research receipt")
    args = parser.parse_args()
    result = audit()
    text = json.dumps(result, ensure_ascii=False, indent=1, sort_keys=True) + "\n"
    if args.check:
        require(RECEIPT.read_text() == text, "physical verification receipt differs")
    elif args.write_receipt:
        RECEIPT.write_text(text)
    print(json.dumps({"status": "pass", "query_rows": sum(result["raw_query_rows"].values()),
        "candidate_rows": sum(result["candidate_query_rows"].values()), "candidate_sha256": CANDIDATE_SHA}))


if __name__ == "__main__":
    main()
