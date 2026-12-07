import assert from "node:assert/strict";
import test from "node:test";
import canonical from "../../src/data/observations/observations.json" with { type: "json" };
import { runElectricity } from "../../src/lib/atlasModels/electricity.ts";

const rows = canonical.records;
const enterprise = { country: "serbia", year: 2024, sector: "non_household", shockPercent: 20 };
const household = { ...enterprise, sector: "household" };
const businessRow = rows.find(r => r.id === "transmission:serbia:industrial_electricity_price:2024");

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} does not match ${expected}`);
}

test("Serbian non-household case reproduces the observed semester mean and fixed-use cost", () => {
  const r = runElectricity(rows, { ...enterprise, annualKwh: 1_000_000 });
  close(r.unitPriceEurPerKwh.baseline, 0.1714);
  close(r.unitPriceEurPerMwh.scenario, 205.68);
  close(r.unitPriceEurPerMwh.change, 34.28);
  close(r.annualCostEur.baseline, 171_400);
  close(r.annualCostEur.scenario, 205_680);
  close(r.annualCostEur.change, 34_280);
  assert.equal(r.trace.observationId, businessRow.id);
  assert.deepEqual(r.trace.semesters.map(s => s.priceEurPerKwh), [0.1835, 0.1593]);
  assert.equal(r.assumptions.firstHalfShareSource, "equal_half_year_use");
});

test("Serbian household result follows the specified consumption split and household tax band", () => {
  const r = runElectricity(rows, { ...household, annualKwh: 3_000, firstHalfShare: 0.25 });
  const expected = 750 * 0.1082 + 2250 * 0.1108;
  close(r.annualCostEur.baseline, expected);
  close(r.annualCostEur.change, expected * 0.2);
  close(r.trace.sourceAnnualMeanEurPerKwh, 0.1095);
  assert.equal(r.trace.band, "KWH2500-4999");
  assert.equal(r.assumptions.firstHalfShareSource, "user_supplied");
});

test("every admitted price produces a unit result without invented consumption", () => {
  const priceRows = rows.filter(r => ["household_electricity_price", "industrial_electricity_price"].includes(r.indicator));
  assert.ok(priceRows.length > 0);
  for (const row of priceRows) {
    const sector = row.indicator === "household_electricity_price" ? "household" : "non_household";
    const r = runElectricity(rows, { country: row.country_slug, year: row.year, sector, shockPercent: 0 });
    close(r.unitPriceEurPerKwh.scenario, row.value);
    assert.equal(r.unitPriceEurPerKwh.change, 0);
    assert.equal(r.annualCostEur, null);
    assert.equal(r.trace.semesters.length, 2);
  }
});

test("a negative shock can reduce the price to zero and the consumption band is half-open", () => {
  const r = runElectricity(rows, { ...household, firstHalfShare: 1, shockPercent: -100, annualKwh: 2500 });
  close(r.unitPriceEurPerKwh.baseline, 0.1082);
  assert.equal(r.annualCostEur.scenario, 0);
  close(runElectricity(rows, { ...household, firstHalfShare: 0 }).unitPriceEurPerKwh.baseline, 0.1108);
  for (const [input, invalid] of [[enterprise, [499_999, 2_000_000]], [household, [2499, 5000]]]) {
    for (const annualKwh of invalid) assert.throws(() => runElectricity(rows, { ...input, annualKwh }), /consumption/);
  }
});

test("missing, duplicated, noncomparable, or conflicting evidence cannot yield a result", () => {
  assert.throws(() => runElectricity([], enterprise), /one canonical/);
  assert.throws(() => runElectricity([businessRow, businessRow], enterprise), /one canonical/);
  const source = businessRow.denominator_source_url;
  const changes = [
    { numerator: null }, { denominator: null }, { value: null }, { value: 0.19 },
    { status: "pending" }, { review_required: true }, { comparability_status: "definition_mismatch" }, { unit: "EUR/MWh" },
    { country: "POL" }, { calculation_year: 2023 }, { denominator_source_url: businessRow.numerator_source_url },
    { denominator_source_url: source.replace("geo=RS", "geo=PL") },
    { denominator_source_url: source.replace("I_TAX", "X_TAX") },
    { denominator_source_url: source.replace("MWH500-1999", "MWH2000-19999") },
    { denominator_source_url: source.replace("nrg_pc_205", "nrg_pc_204") },
    { denominator_source_url: source.replace("ec.europa.eu", "example.com") },
    { denominator_source_url: source + "&geo=DE" },
    { denominator_source_url: source + "&siec=G3000" },
  ];
  for (const change of changes) {
    assert.throws(() => runElectricity([{ ...businessRow, ...change }], enterprise), undefined, JSON.stringify(change));
  }
});

test("invalid parameters fail before producing a scenario", () => {
  for (const change of [{ shockPercent: NaN }, { shockPercent: Infinity }, { shockPercent: -101 },
    { shockPercent: Number.MAX_VALUE, annualKwh: 1_000_000 }, { firstHalfShare: NaN }, { firstHalfShare: null },
    { firstHalfShare: 1.1 }, { firstHalfShare: -0.1 }, { annualKwh: NaN }, { country: "unknown" },
    { year: 2024.5 }, { year: 2001 }, { sector: "industrial" }]) {
    assert.throws(() => runElectricity(rows, { ...enterprise, ...change }), undefined, JSON.stringify(change));
  }
});
