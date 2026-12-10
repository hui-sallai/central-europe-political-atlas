"""Reproduce the default Atlas growth–unemployment estimate from the WDI snapshot."""

import argparse
import hashlib
import json
import math
from pathlib import Path

import numpy as np
from scipy import linalg, stats


SNAPSHOT = Path(__file__).resolve().parents[2] / "src/data/panel/panel_observations.json"
COUNTRIES = (
    "austria", "croatia", "czechia", "germany", "hungary", "poland",
    "romania", "serbia", "slovakia", "slovenia",
)
YEARS = range(2016, 2026)
SERIES = {
    "real_gdp_growth": ("NY.GDP.MKTP.KD.ZG", "%"),
    "unemployment_rate": ("SL.UEM.TOTL.ZS", "% labour force"),
}


def read_snapshot():
    cells = {}
    for row in json.loads(SNAPSHOT.read_text(encoding="utf-8"))["records"]:
        country, year, indicator = row["country"], row["year"], row["indicator"]
        if country not in COUNTRIES or not 2015 <= year <= 2025 or indicator not in SERIES:
            continue
        key = (country, year, indicator)
        code, unit = SERIES[indicator]
        if (key in cells or row["source_indicator"] != code or row["unit"] != unit
                or row["definition_version"] != f"world-bank-{code}-v1"
                or row["source"] != "World Bank Data API"
                or row["data_status"] not in ("official", "verified")
                or row["comparability_status"] != "comparable"
                or not row["source_url"] or not row["observation_id"] or not row["updated_at"]
                or row["value"] is None or not math.isfinite(row["value"])):
            raise ValueError(f"Unexpected input in the default panel: {key}")
        cells[key] = row

    observations = []
    for country in COUNTRIES:
        for year in YEARS:
            growth = cells[country, year, "real_gdp_growth"]["value"]
            current = cells[country, year, "unemployment_rate"]
            previous = cells[country, year - 1, "unemployment_rate"]
            if current["updated_at"] != previous["updated_at"]:
                raise ValueError(f"Unmatched unemployment vintage for {country} in {year}")
            observations.append((country, year, growth, current["value"] - previous["value"]))
    return observations


def fit(rows):
    countries = sorted({row[0] for row in rows})
    years = sorted({row[1] for row in rows})
    # Put growth first and omit one dummy per fixed effect. X'X is never inverted.
    design = np.array([
        [growth, 1, *(c == country for c in countries[1:]), *(y == year for y in years[1:])]
        for country, year, growth, _ in rows
    ])
    outcome = np.array([row[3] for row in rows])
    groups = np.array([row[0] for row in rows])
    n, k = design.shape
    g = len(countries)
    if np.linalg.matrix_rank(design) != k:
        raise ValueError("The reference design is rank deficient")
    q, r = linalg.qr(design, mode="economic")
    inverse = linalg.solve_triangular(r, q.T)
    coefficients = inverse @ outcome
    residuals = outcome - design @ coefficients
    scores = [np.sum((inverse[0] * residuals)[groups == c]) for c in countries]
    correction = g / (g - 1) * (n - 1) / (n - k)
    se = float(np.sqrt(correction * np.dot(scores, scores)))
    beta = float(coefficients[0])
    margin = stats.t.ppf(0.975, g - 1) * se
    reduced = design[:, 1:]
    reduced_residuals = outcome - reduced @ linalg.lstsq(reduced, outcome)[0]
    rss = residuals @ residuals
    return {
        "coefficient": beta, "standardError": se,
        "confidenceInterval95": {"lower": beta - margin, "upper": beta + margin},
        "diagnostics": {
            "observations": n, "countries": g, "clusters": g, "years": len(years),
            "degrees_of_freedom": g - 1,
            "r_squared": 1 - rss / np.sum((outcome - outcome.mean()) ** 2),
            "within_r_squared": 1 - rss / (reduced_residuals @ reduced_residuals),
        },
    }


def compare(expected, actual, path="result"):
    for key, reference in expected.items():
        field = f"{path}.{key}"
        if not isinstance(actual, dict) or key not in actual:
            raise ValueError(f"{field} missing from CLI result")
        value = actual[key]
        if isinstance(reference, dict):
            compare(reference, value, field)
        elif (type(value) not in (float, int)
              or not math.isclose(value, reference, rel_tol=1e-8, abs_tol=1e-10)):
            raise ValueError(f"{field}: expected {reference}, got {value}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--compare", type=Path, help="Compare with a default Atlas CLI run in JSON")
    args = parser.parse_args()
    rows = read_snapshot()
    estimate = fit(rows)
    omitted = {c: fit([row for row in rows if row[0] != c])["coefficient"] for c in COUNTRIES}
    lowest = min(omitted, key=omitted.get)
    highest = max(omitted, key=omitted.get)
    if args.compare:
        document = json.loads(args.compare.read_text(encoding="utf-8"))
        expected_input = {"countries": sorted(COUNTRIES), "startYear": 2016, "endYear": 2025}
        parameters = document.get("parameters", {})
        supplied = {**parameters, "countries": sorted(parameters.get("countries", []))}
        if document.get("id") != "growth-unemployment" or supplied != expected_input:
            raise ValueError("This reference checks the default ten-country 2016–2025 regression")
        if document.get("sourceSha256") != hashlib.sha256(SNAPSHOT.read_bytes()).hexdigest():
            raise ValueError("The CLI run and reference use different input snapshots")
        compare(estimate, document.get("result"))
    print(json.dumps({
        "result": estimate,
        "leaveOneCountryOut": {
            "minimum": {"omitted": lowest, "coefficient": omitted[lowest]},
            "maximum": {"omitted": highest, "coefficient": omitted[highest]},
        },
    }, indent=2, allow_nan=False))


if __name__ == "__main__":
    try:
        main()
    except (KeyError, OSError, ValueError) as error:
        raise SystemExit(str(error)) from error
