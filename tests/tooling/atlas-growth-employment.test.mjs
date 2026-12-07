import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadAtlasModule } from "../../scripts/atlas-models/load.mjs";

const { runGrowthEmployment } = loadAtlasModule("src/lib/atlasModels/growthEmployment.ts");
const { records } = JSON.parse(readFileSync(new URL("../../src/data/panel/panel_observations.json", import.meta.url), "utf8"));
const countries = [...new Set(records.map(row => row.country))];
const input = { countries, startYear: 2016, endYear: 2025 };
const isSerbian2019 = row => row.country === "serbia" && row.year === 2019 && row.indicator === "unemployment_rate";
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} differs from ${expected}`);

test("frozen World Bank panel agrees with independent NumPy least-squares and country-cluster CR1 / SciPy t(9)", () => {
  const result = runGrowthEmployment(records, input);
  assert.equal(result.sample.included, 100);
  assert.equal(result.points.length, 100);
  assert.equal(result.diagnostics.clusters, 10);
  assert.equal(result.diagnostics.degrees_of_freedom, 9);
  assert.equal(result.diagnostics.inference_method, "cluster_country_student_t");
  assert.match(result.diagnostics.cluster_warning, /small/i);
  close(result.coefficient, -0.009563064103326191);
  close(result.standardError, 0.029109524812126024);
  close(result.confidenceInterval95.lower, -0.07541338416272915);
  close(result.confidenceInterval95.upper, 0.05628725595607677);
  close(result.diagnostics.within_r_squared, 0.0008761575029305746);
  assert.deepEqual(result.sources.length, 2);
  const point = result.points.find(row => row.country === "serbia" && row.year === 2016);
  assert.equal(point.observationIds.previousUnemployment, "panel:serbia:unemployment_rate:2015");
  const byId = new Map(records.map(row => [row.observation_id, row]));
  close(point.unemploymentChangePp, byId.get(point.observationIds.unemployment).value
    - byId.get(point.observationIds.previousUnemployment).value);
});

test("a missing, pending, incomparable, mismatched or non-finite unemployment level interrupts both adjacent differences", () => {
  const cases = [
    records.filter(row => !isSerbian2019(row)),
    ...[{ value: null }, { value: Infinity }, { comparability_status: "definition_mismatch" }, { data_status: "pending" },
      { definition_version: "new-definition" }, { updated_at: "different-vintage" }, { unit: "persons" },
      { source_indicator: "national-definition" }].map(change => records.map(row => isSerbian2019(row) ? { ...row, ...change } : row)),
  ];
  for (const observations of cases) {
    const result = runGrowthEmployment(observations, input);
    assert.equal(result.sample.included, 98);
    assert.deepEqual(result.sample.byCountry.find(row => row.country === "serbia").missingYears, [2019, 2020]);
  }
});

test("missing GDP removes only its own year; a measured zero remains in the sample", () => {
  const growthCell = row => row.country === "serbia" && row.year === 2018 && row.indicator === "real_gdp_growth";
  const missing = runGrowthEmployment(records.filter(row => !growthCell(row)), input);
  assert.equal(missing.sample.included, 99);
  assert.deepEqual(missing.sample.byCountry.find(row => row.country === "serbia").missingYears, [2018]);
  const zero = runGrowthEmployment(records.map(row => growthCell(row) ? { ...row, value: 0 } : row), input);
  assert.equal(zero.sample.included, 100);
  assert.equal(zero.points.find(row => row.country === "serbia" && row.year === 2018).growthPercent, 0);
});

test("validate country selection, sample coverage, duplicate cells, order, collinearity and the first year", () => {
  assert.throws(() => runGrowthEmployment(records, { ...input, startYear: 2020 }), /coverage/);
  assert.throws(() => runGrowthEmployment(records, { ...input, countries: countries.slice(2, 9) }), /coverage/);
  assert.throws(() => runGrowthEmployment(records, { ...input, countries: [...countries, "atlantis"] }), /Unknown country/);
  assert.throws(() => runGrowthEmployment(records, { ...input, countries: [...countries, countries[0]] }), /distinct/);
  assert.throws(() => runGrowthEmployment([...records, records.find(isSerbian2019)], input), /Duplicate/);
  const singular = records.map(row => row.indicator === "real_gdp_growth" ? { ...row, value: 1 } : row);
  assert.throws(() => runGrowthEmployment(singular, input), /rank/);
  const original = runGrowthEmployment(records, input);
  assert.deepEqual(runGrowthEmployment(records.toReversed(), { ...input, countries: countries.toReversed() }), original);
  const early = runGrowthEmployment(records, { ...input, startYear: 2015 });
  assert.equal(early.sample.included, original.sample.included);
  assert.equal(early.sample.expected, 110);
  assert.equal(early.sample.byCountry.every(row => row.missingYears.includes(2015)), true);
});
