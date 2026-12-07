import assert from "node:assert/strict";
import test from "node:test";
import { loadAtlasModule } from "../../scripts/atlas-models/load.mjs";

const { runElectricity } = loadAtlasModule("src/lib/atlasModels/electricity.ts");
const { runGrowthEmployment } = loadAtlasModule("src/lib/atlasModels/growthEmployment.ts");
const countries = loadAtlasModule("src/data/countries/countries.json").records.map(row => row.slug);
const electricity = loadAtlasModule("src/data/observations/observations.json").records;
const panel = loadAtlasModule("src/data/panel/panel_observations.json").records;
const approx = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8);

test("every country, observed electricity year and tariff supports increases, a flat price and cuts", () => {
  for (const country of countries) for (const year of [2023, 2024]) {
    for (const sector of ["household", "non_household"]) {
      const annualKwh = sector === "household" ? 3000 : 1_000_000;
      for (const shockPercent of [-20, 0, 20]) {
        const result = runElectricity(electricity, { country, year, sector, annualKwh, shockPercent });
        assert.equal(result.country, country);
        approx(result.annualCostEur.change, result.unitPriceEurPerKwh.baseline * annualKwh * shockPercent / 100);
        approx(result.annualCostEur.scenario, result.annualCostEur.baseline + result.annualCostEur.change);
      }
    }
  }
});

test("growth regression returns a traceable estimate for each admitted country subset and year interval", () => {
  let specifications = 0;
  for (let mask = 0; mask < 2 ** countries.length; mask++) {
    const selected = countries.filter((_, index) => (mask & (1 << index)) !== 0);
    if (selected.length < 8) continue;
    for (let startYear = 2016; startYear <= 2018; startYear++) {
      for (let endYear = startYear + 7; endYear <= 2025; endYear++) {
        const result = runGrowthEmployment(panel, { countries: selected, startYear, endYear });
        assert.equal(result.sample.included, selected.length * (endYear - startYear + 1));
        assert.equal(result.points.length, result.sample.included);
        assert.ok(result.standardError > 0);
        assert.ok(result.confidenceInterval95.lower < result.coefficient && result.coefficient < result.confidenceInterval95.upper);
        specifications++;
      }
    }
  }
  assert.equal(specifications, 336);
});
