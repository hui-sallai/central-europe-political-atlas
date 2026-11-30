"""Check the saved same-year comparisons against the bounded bytes and the admitted FDI store."""
import csv
import hashlib
import json
import math
from collections import Counter
from pathlib import Path

from verify_fats_physical import CANDIDATE, decode_compact, oid, status_label

ROOT = Path(__file__).resolve().parents[2]
RESULTS = ROOT / "docs/research-fats/results"
FDI = ROOT / "src/data/fdi/fdi_observations.json"
FDI_SHA = "976a4b0b37b288500d056f088c23514d1ba2fc8037971d1a2135b47d0bb59f7c"
CANDIDATE_SHA = "3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a"


def share(n, d):
    if n and d and n["value"] is not None and d["value"] is not None and d["value"] > 0:
        return 100 * n["value"] / d["value"]
    return None


def lookup(records, keys):
    found = [records[k] for k in keys if k in records]
    if len(found) > 1:
        raise ValueError("ambiguous same-year source slice")
    return found[0] if found else None


def validate():
    candidate = CANDIDATE.read_bytes()
    raw_fdi = FDI.read_bytes()
    if hashlib.sha256(candidate).hexdigest() != CANDIDATE_SHA or hashlib.sha256(raw_fdi).hexdigest() != FDI_SHA:
        raise ValueError("unexpected input vintage")
    fats = {}
    for key, value, flag in decode_compact(json.loads(candidate)):
        fats[key] = {"id": oid(key), "value": value, "flag": flag, "status": status_label(value, flag)}
    fdi = {r["id"]: r for r in json.loads(raw_fdi)["records"]}
    digest = hashlib.sha256()
    counts = Counter()
    samples = {}
    priority = {"DE","AT","NL","LU","US","CN_X_HK","KR","JP","FR","IT","CH","UK"}
    for name in ("fdi_fats_side_by_side", "counterpart_vs_controlling_economy"):
        seen = set()
        with (RESULTS / (name + ".csv")).open() as source:
            for row in csv.DictReader(source):
                geo, year = row["geo"], row["period"]
                identity = (geo, year, row.get("economy"))
                if identity in seen or not 2013 <= int(year) <= 2024:
                    raise ValueError(f"duplicate or out-of-scope comparison: {identity}")
                seen.add(identity)
                modern = int(year) >= 2021
                layer = "ifats_ebs" if modern else "ifats_fats"
                total = "B-S_X_O_S94" if modern else "B-N_S95_X_K"
                foreign = "WRL_REST" if modern else "WRL_X_REP"
                emp = "EMP_NR" if modern else "V16110"
                va = "AV_MEUR" if modern else "V12150"
                if row["fats_layer"] != layer:
                    raise ValueError(f"framework mismatch: {identity}")

                def check(field, number, *refs, rounded=False):
                    text = row[field]
                    tolerance = 0.00500001 if rounded else 0.00000001
                    if ((number is None) != (text == "") or
                        (number is not None and not math.isclose(float(text), number, abs_tol=tolerance, rel_tol=0))):
                        raise ValueError(f"source mismatch: {identity} {field}")
                    counts["numeric" if number is not None else "unavailable"] += 1
                    digest.update(json.dumps([name, identity, field, text, [r["id"] if r else None for r in refs]],
                                             separators=(",", ":")).encode() + b"\n")

                def same_status(field, ref, missing):
                    if row[field] != (ref["status"] if ref else missing):
                        raise ValueError(f"status mismatch: {identity} {field}")

                if name == "fdi_fats_side_by_side":
                    if row["fats_total_code"] != total:
                        raise ValueError("incompatible business populations")
                    queries = ["activ_aggregate"] if modern else ["g1a08_totals_a", "g1a08_totals_b"]
                    for field, nace, var in [
                        ("fats_foreign_employment_share_pct", total, emp),
                        ("fats_foreign_value_added_share_pct", total, va),
                        ("fats_foreign_manufacturing_value_added_share_pct", "C", va),
                    ]:
                        n, d = [lookup(fats, [(q, geo, year, nace, var, c) for q in queries]) for c in (foreign,"WORLD")]
                        if n and d and n["id"].split(":")[0] != d["id"].split(":")[0]:
                            raise ValueError("unexpected split aggregate-table pair")
                        check(field, share(n, d), n, d, rounded=True)
                        if nace == "C":
                            check("fats_foreign_manufacturing_value_added_meur", n and n["value"], n)
                            if row["fats_foreign_manufacturing_value_added_flag"] != ((n and n["flag"]) or ""):
                                raise ValueError("manufacturing flag mismatch")
                    for field, code, unit, status_field in [
                        ("fdi_inward_position_pct_gdp", f"indicators:{geo}:{year}:TOTAL:SGDP:DI__D__F:WRL_REST", "PC_GDP", "fdi_inward_position_pct_gdp_status"),
                        ("fdi_inward_position_excl_spe_pct_gdp", f"indicators:{geo}:{year}:NSPE:SGDP:DI__D__F:WRL_REST", "PC_GDP", "fdi_inward_position_excl_spe_status"),
                        ("fdi_inward_position_manufacturing_meur", f"pos_activity:{geo}:{year}:IMM:C:NI:TOTAL:DI__D__F:WRL_REST", "MIO_EUR", "fdi_inward_position_manufacturing_status"),
                        ("fdi_inward_position_all_activities_meur", f"pos_activity:{geo}:{year}:IMM:FDI:NI:TOTAL:DI__D__F:WRL_REST", "MIO_EUR", None),
                    ]:
                        ref = fdi.get(code)
                        if ref and ref["unit"] != unit:
                            raise ValueError(f"FDI unit mismatch: {code}")
                        check(field, ref and ref["value"], ref)
                        if status_field:
                            same_status(status_field, ref, "not_in_store")
                    if geo == "HU" and year == "2024":
                        samples["HU_2024"] = {k:v for k,v in row.items() if k.startswith(("fats_foreign","fdi_inward"))}
                else:
                    economy = row["economy"]
                    if economy not in priority:
                        raise ValueError("unexpected comparison economy")
                    q = "ctrl_detail" if modern else "g1b08_detail"
                    n, d = [fats.get((q, geo, year, total, emp, c)) for c in (economy, foreign)]
                    check("fats_employment_share_of_foreign_controlled_pct", share(n, d), n, d, rounded=True)
                    same_status("fats_status", n, "no_cell")
                    same_status("fats_total_status", d, "no_cell")
                    for basis, label in [("IMM","immediate"), ("ULT","ultimate")]:
                        n, d = [fdi.get(f"pos_partner:{geo}:{year}:{basis}:FDI:NI:TOTAL:DI__D__F:{c}")
                                for c in (economy, "WRL_REST")]
                        if any(r and r["unit"] != "MIO_EUR" for r in (n,d)):
                            raise ValueError("incompatible position units")
                        check(f"fdi_{label}_share_of_inward_position_pct", share(n,d), n,d, rounded=True)
                        same_status(f"fdi_{label}_status", n, "no_cell")
                        same_status(f"fdi_{label}_total_status", d, "no_cell")
        counts[name] = len(seen)
    return {"input_sha256":{"fats":CANDIDATE_SHA,"fdi":FDI_SHA}, "verified":dict(counts),
            "paired_source_id_stream_sha256":digest.hexdigest(), "example":samples}


if __name__ == "__main__":
    print(json.dumps(validate(), indent=2))
