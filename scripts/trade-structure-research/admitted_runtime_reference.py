"""Reproduce the product research acceptance references using only admitted inputs.

Run with --write to create the integration reference, or --check to verify it.
Keys remain query-qualified. Nothing in this script may write to the data store.
"""
import argparse
import hashlib
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STORE = ROOT / "src/data/trade/trade_product_observations.json"
MANIFEST = ROOT / "src/data/trade/trade_manifest.json"
REFERENCE = ROOT / "docs/research-trade-structure/verification/admitted-runtime-reference.json"
EU27 = "AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split()
ATLAS = "AT CZ DE HR HU PL RO SI SK XS".split()
CHAPTERS = [f"{n:02}" for n in range(1, 98) if n != 77]
AGGREGATES = {"WORLD", "INT_EU27_2020", "EXT_EU27_2020"}


def scaled(n):
    # Quantisation only for cross-language comparison (resolution 1e-6).
    return "" if n is None else str(math.floor(n * 1_000_000 + .314159))


def ratio(n, d):
    return None if n is None or d is None or d <= 0 else n / d


def family(query):
    if query.startswith("hs2_bilateral_"):
        return "hs2"
    if query.startswith("strategic_"):
        return "hs46"
    return {"cpa_structure": "cpa", "bec4_enduse": "bec4"}[query]


class Fingerprints:
    def __init__(self):
        self.hashes = {}
        self.counts = Counter()

    def add(self, group, *fields):
        line = "|".join(str(x) for x in fields) + "\n"
        self.hashes.setdefault(group, hashlib.sha256()).update(line.encode("ascii"))
        self.counts[group] += 1

    def summary(self):
        return {key: {"count": self.counts[key], "sha256": value.hexdigest()}
                for key, value in sorted(self.hashes.items())}


def interval(values, total):
    """Residual can include unreported trade of an identified category."""
    if not values or total is None or total <= 0 or sum(values) > total:
        return None
    observed = sum(values)
    coverage = observed / total
    residual = (total - observed) / total
    shares = [v / total for v in values]
    lower = sum(s * s for s in shares)
    upper = lower + 2 * max(shares) * residual + residual * residual
    assert 0 <= lower <= upper <= 1 + 1e-12
    return (lower, upper, coverage, residual)


def bridge_reference(result, counts):
    """Match CPA goods, NACE activity and directional financial positions for one year."""
    fats = json.loads((ROOT / "src/data/fats/fats_observations.json").read_bytes())
    m = json.loads((ROOT / "src/data/fats/fats_manifest.json").read_bytes())
    fdi = json.loads((ROOT / "src/data/fdi/fdi_observations.json").read_bytes())
    groups = ["20", "21", "26", "27", "272", "28", "29", "291", "293", "30"]
    fat = {}
    sectors = defaultdict(set)
    axes = [fats["dictionaries"][col] for col in fats["columns"][:6]]
    for packed in fats["rows"]:
        key = tuple(labels[i] for labels, i in zip(axes, packed))
        q, geo, y, nace, variable, controller = key
        if q not in ("activ_aggregate", "g1a08_totals_a", "g1a08_totals_b", "sbs_ebs_totals", "sbs_hist_totals"):
            continue
        sectors[q].add(nace)
        id_ = ":".join(str(v) if v is not None else "NA" for v in key)
        flag = fats["dictionaries"]["obs_flag"][packed[7]] or ""
        fat[key] = (packed[6], flag, id_)
    positions = {}
    for row in fdi["records"]:
        # These exact codes correspond to net inward, all instruments, immediate,
        # rest of world, all entities and million euro in the admitted FDI manifest.
        if (row["query_id"] == "pos_activity" and row["stk_flow"] == "NI"
                and row["fdi_item"] == "DI__D__F" and row["counterp"] == "IMM"
                and row["partner"] == "WRL_REST" and row["entity"] == "TOTAL"
                and row["unit"] == "MIO_EUR"):
            key = (row["country_slug"], row["period"], row["nace_r2"])
            assert key not in positions
            positions[key] = row
    for rep in ATLAS:
        geo = "RS" if rep == "XS" else rep
        slug = fdi["countries"][geo]
        for year in range(2008, 2026):
            y = str(year)
            modern = year >= 2021
            qset = ["activ_aggregate"] if modern else ["g1a08_totals_a", "g1a08_totals_b"]
            sbs = "sbs_ebs_totals" if modern else "sbs_hist_totals"
            sbs_codes = m["tables"][m["queries"][sbs]["table"]]["industries"]
            foreign = "WRL_REST" if modern else "WRL_X_REP"
            for cpa in groups:
                division = "C" + cpa[:2]
                nace = "C29_C30" if modern and division in ("C29", "C30") else division
                fdi_nace = "" if nace in ("C27", "C30") else nace
                pos = positions.get((slug, y, fdi_nace), {})
                result.add("bridge_activity", rep, y, cpa, nace, fdi_nace, pos.get("id", ""),
                           scaled(pos.get("value")), pos.get("status", ""))
                for measure, variable in [("employment", "EMP_NR" if modern else "V16110"),
                                          ("value_added", "AV_MEUR" if modern else "V12150")]:
                    q = next((q for q in qset if nace in sectors[q]), None)
                    empty = (None, "", "")
                    num = fat.get((q, geo, y, nace, variable, foreign), empty)
                    den = fat.get((q, geo, y, nace, variable, "WORLD"), empty)
                    share = ratio(num[0], den[0])
                    level = "strict" if nace in sbs_codes else (
                        "qualified_parent_only" if modern and nace == "C29_C30" else None)
                    code = "C" if level == "qualified_parent_only" else nace
                    world = fat.get((q, geo, y, code, variable, "WORLD"), empty)
                    comparison = fat.get((sbs, geo, y, code, variable, None), empty)
                    if share is None:
                        eligibility = "unavailable"
                    elif "d" in num[1] + den[1]:
                        eligibility = "definition_or_population_mismatch"
                    elif level is None or world[0] is None or comparison[0] is None or min(world[0], comparison[0]) <= 0:
                        eligibility = "population_unverified"
                    elif "d" in world[1] + comparison[1] or abs(world[0] - comparison[0]) > .02 * comparison[0] + 1e-10:
                        eligibility = "definition_or_population_mismatch"
                    else:
                        eligibility = level
                    counts["bridge_" + measure + "_" + eligibility] += 1
                    result.add("bridge_" + measure, rep, y, cpa, num[2], den[2], num[1],
                               den[1], scaled(None if share is None else 100 * share), eligibility)


def reference():
    encoded = STORE.read_bytes()
    store = json.loads(encoded)
    metadata = json.loads(MANIFEST.read_bytes())
    digest = hashlib.sha256(encoded).hexdigest()
    assert digest == metadata["normalized_store"]["sha256"]
    assert store["columns"] == ["query_id", "reporter", "partner", "product",
                                "flow", "indicator", "period", "value", "source_flag"]
    axes = [store["dictionaries"][col] for col in store["columns"][:7]]
    observations = {}
    partners = defaultdict(list)
    unique_cells = {}
    counts = Counter()
    for packed in store["rows"]:
        key = tuple(labels[i] for labels, i in zip(axes, packed))
        q, r, p, c, f, u, y = key
        v, flag = packed[7], store["dictionaries"]["source_flag"][packed[8]]
        assert key not in observations
        observations[key] = v
        coordinate = (store["queries"][q]["dataset"], *key[1:])
        assert unique_cells.setdefault(coordinate, (v, flag)) == (v, flag)
        counts["query_ids"] += 1
        counts["zeroes"] += v == 0
        if p not in AGGREGATES and u == "VALUE_EUR":
            partners[(q, r, c, f, y)].append(v)
    counts["unique_dataset_coordinates"] = len(unique_cells)
    del unique_cells
    del store
    result = Fingerprints()
    gates = {}
    def published(q, r, c, y, f="exports", p="WORLD", u="VALUE_EUR"):
        return observations.get((q, r, p, c, f, u, str(y)))

    for r in ATLAS:
        q = "hs2_bilateral_" + r
        for year in range(2002, 2026):
            for f in ("exports", "imports"):
                total = published(q, r, "TOTAL", year, f)
                chapters = [published(q, r, c, year, f) for c in CHAPTERS]
                unallocated = published(q, r, "99", year, f)
                named = [v for v in chapters if v is not None]
                published_sum = sum(named) + (0 if unallocated is None else unallocated)
                ok = bool(total and abs(published_sum - total) <= .005 * total
                          and (unallocated is None or unallocated <= .05 * total)
                          and (r != "XS" or year >= 2010))
                gates[(r, year, f)] = ok
                counts["published_reporter_year_flows"] += total is not None
                counts["eligible_reporter_year_flows"] += ok
                result.add("gates", r, year, f, int(total is not None), int(ok))
                # Even a small published closure excess makes this partition impossible
                # as an HHI bound. The separate 0.5% reporter-flow screen still applies.
                excess = total is not None and published_sum > total
                stats = None if excess else interval(named, total)
                counts["published_chapters_exceed_total"] += excess
                counts["chapter_sum_exceeds_total"] += total is not None and sum(named) > total
                fields = [scaled(v) for v in stats] if stats else [""] * 4
                result.add("product_hhi", r, year, f, *fields)

    # All historical year pairs for the Atlas reporters. An omitted chapter in
    # either endpoint never contributes a zero to the dissimilarity measure.
    for r in ATLAS:
        q = "hs2_bilateral_" + r
        for flow in ("exports", "imports"):
            for start in range(2002, 2025):
                for end in range(start + 1, 2026):
                    fields = ["", "", "", ""]
                    breaks = [2007, 2012, 2017, 2022] + ([2010] if r == "XS" else [])
                    if not any(start < boundary <= end for boundary in breaks):
                        d0 = published(q, r, "TOTAL", start, flow)
                        d1 = published(q, r, "TOTAL", end, flow)
                        if d0 and d1:
                            direct = [(c, published(q, r, c, start, flow), published(q, r, c, end, flow))
                                      for c in CHAPTERS]
                            common = [(c, a, b) for c, a, b in direct if a is not None and b is not None]
                            v0, v1 = sum(a for _, a, _ in common), sum(b for _, _, b in common)
                            if v0 > d0 or v1 > d1:
                                counts["structural_change_inconsistent_coverage"] += 1
                            elif common:
                                change = sum(abs(a / d0 - b / d1) for _, a, b in common) / 2
                                fields = [scaled(change), scaled(100 * v0 / d0), scaled(100 * v1 / d1),
                                          ",".join(c for c, _, _ in common)]
                                counts["structural_change_calculable"] += 1
                    result.add("structural_change", r, flow, start, end, *fields)

    # Stable archive row order. Audit every national product share and all
    # partner intervals for published WORLD products, including unavailable results.
    for (q, r, p, c, f, u, y), v in observations.items():
        if q == "hs2_eu27_reference" or u != "VALUE_EUR":
            continue
        cls = family(q)
        if p != "WORLD":
            world = published(q, r, c, y, f)
            share = ratio(v, world) if world is not None and v <= world else None
            result.add("partner_shares/" + cls, r, y, f, c, p, scaled(None if share is None else 100 * share))
            continue
        if f == "exports":
            opposite = q.replace("strategic_exports_", "strategic_imports_")
            imports = published(opposite, r, c, y, "imports")
            result.add("balances/" + cls, r, y, c, "" if imports is None else v - imports)
        total = published(q, r, "TOTAL", y, f)
        share = ratio(v, total) if total is not None and v <= total else None
        result.add("shares/" + cls, r, y, f, c, scaled(None if share is None else 100 * share))
        selected = partners.get((q, r, c, f, y), [])
        stats = interval(selected, v)
        counts["partner_sum_exceeds_world"] += bool(selected) and sum(selected) > v
        fields = [scaled(n) for n in stats] if stats else [""] * 4
        result.add("partner_hhi/" + cls, r, y, f, c, *fields)
        if cls == "hs46":
            kg = published(q, r, c, y, f, u="QUANTITY_KG")
            result.add("unit_values", r, y, f, c, scaled(ratio(v, kg)))

    # No weights or substitute product values for missing members. Compute the
    # reference only if every required member's exact cells are available.
    for y in range(2002, 2026):
        for c in CHAPTERS:
            for ref, members in (("eu27_rca", EU27), ("atlas10_rca", ATLAS)):
                sums = []
                for member in members:
                    q = "hs2_eu27_reference" if ref == "eu27_rca" else "hs2_bilateral_" + member
                    total = published(q, member, "TOTAL", y)
                    part = published(q, member, c, y)
                    if total is None or total <= 0 or part is None:
                        break
                    if ref == "atlas10_rca" and not gates[(member, y, "exports")]:
                        break
                    sums.append((total, part))
                complete = len(sums) == len(members)
                ref_total = sum(v[0] for v in sums) if complete else None
                ref_share = ratio(sum(v[1] for v in sums), ref_total)
                for r in ATLAS:
                    q = "hs2_bilateral_" + r
                    national = ratio(published(q, r, c, y), published(q, r, "TOTAL", y))
                    specialisation = ratio(national, ref_share)
                    counts["calculable_" + ref] += specialisation is not None
                    result.add(ref, y, c, r, scaled(specialisation))
                    weight = None
                    if specialisation is not None and r in members:
                        weight = 100 * published(q, r, "TOTAL", y) / ref_total
                    result.add(ref + "_reporter_weight", y, c, r, scaled(weight))
    bridge_reference(result, counts)
    return {"source_sha256": digest, "counts": dict(sorted(counts.items())), "checks": result.summary()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--write", action="store_true")
    arguments = parser.parse_args()
    text = json.dumps(reference(), indent=2) + "\n"
    if arguments.write:
        REFERENCE.write_text(text)
    elif REFERENCE.read_text() != text:
        raise SystemExit("The admitted-data reference differs from its reviewed result.")
    print(text)
