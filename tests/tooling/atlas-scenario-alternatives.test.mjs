import assert from "node:assert/strict";
import test from "node:test";
import { loadAtlasModule as load } from "../../scripts/atlas-models/load.mjs";

const { runSerbiaHicp, runGermanExportExposure, serbiaHicpPeriods, germanExportYears, germanExportPartners } =
  load("src/lib/atlasModels/scenarioAlternatives.ts");
const hicp = load("public/research-data/high_frequency_runtime.json").records;
const trade = load("public/research-data/network_ui_pack.json").records;

function close(actual, expected) {
  const tolerance = 1e-12 * Math.max(1, Math.abs(expected));
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected}`);
}

test("all Serbian month pairs and eleven increments reproduce the level implied by the shocked index ratio", () => {
  const observations = load("src/data/high-frequency/high_frequency_observations.json").records;
  const prices = new Map(observations.filter(r => r.country === "serbia" && r.indicator === "hicp_monthly_index" &&
    r.frequency === "monthly" && r.classification_version === "ECOICOP-2" && r.index_reference === "2015=100" &&
    r.data_status === "official").map(r => [r.period, r.value]));
  const periods = serbiaHicpPeriods(hicp);
  assert.equal(periods.length, 129);
  assert.deepEqual([periods[0], periods.at(-1)], ["2016-01", "2026-09"]);
  for (const month of periods) {
    const [year, mm] = month.split("-");
    const prior = prices.get(`${Number(year) - 1}-${mm}`);
    const price = prices.get(month);
    for (let shock = 0; shock <= 5; shock += 0.5) {
      const rate = (price - prior) / prior * 100;
      const expected = prior * (100 + rate + shock) / 100;
      const result = runSerbiaHicp(hicp, month, shock);
      assert.equal(result.baseline, price);
      assert.equal(result.priorIndex, prior);
      close(result.scenario, expected);
      close(result.change, expected - price);
      close(result.baselineYoyPercent, rate);
      close(result.scenarioYoyPercent, rate + shock);
      if (shock === 0) assert.equal(result.scenario, result.baseline);
    }
  }
});

test("Serbian HICP requires two unique, positive official observations on the same definition", () => {
  const period = "2026-09";
  const pair = hicp.filter(row => row[0] === "hf:serbia:hicp_monthly_index:2025-09" ||
    row[0] === "hf:serbia:hicp_monthly_index:2026-09");
  for (const rows of [[pair[1]], [...pair, pair[0]], ...[
    [1, "germany"], [2, "2024-09"], [3, "hicp_annual_rate"], [4, null], [4, 0],
    [5, "yoy_rate"], [6, "I25"], [7, "yoy_rate"], [8, "SA"], [9, "other-definition"],
    [10, "Other source"], [11, "pending"],
  ].map(([field, value]) => [pair[0].with(field, value), pair[1]])]) {
    assert.ok(!serbiaHicpPeriods(rows).includes(period));
    assert.throws(() => runSerbiaHicp(rows, period, 2));
  }
  close(runSerbiaHicp(pair, period, 0.125).change, 157.22 * 0.00125);
  for (const shock of [-1, 5.1, NaN, Infinity]) assert.throws(() => runSerbiaHicp(pair, period, shock));
  for (const month of ["", "2025-13", "2015-09", "2025"]) assert.throws(() => runSerbiaHicp(hicp, month, 2));
});

test("every German destination choice reproduces the shocked world total from original UN Comtrade edges", () => {
  const edges = load("src/data/network/trade_edges.json").records.filter(r => r.reporter_country === "germany" &&
    r.flow === "exports" && r.currency === "current USD" && r.sector === "TOTAL" && r.data_status === "official");
  const years = germanExportYears(trade);
  assert.deepEqual(years, Array.from({ length: 11 }, (_, i) => 2015 + i));
  let count = 0;
  for (const year of years) {
    const byYear = edges.filter(r => r.year === year);
    const world = byYear.find(r => r.partner_country === "world").trade_value;
    const partners = germanExportPartners(trade, year);
    assert.deepEqual(partners.map(p => p.partner), byYear.filter(r => r.network_eligible)
      .sort((a, b) => b.trade_value - a.trade_value).slice(0, 15).map(r => r.partner_country));
    for (const { partner } of partners) {
      const value = byYear.find(r => r.partner_country === partner).trade_value;
      const other = world - value;
      for (let shock = -20; shock <= 0; shock++) {
        const expected = other + value * (1 + shock / 100);
        const result = runGermanExportExposure(trade, year, partner, shock);
        assert.equal(result.baseline, world);
        assert.equal(result.partnerExportsUsd, value);
        close(result.scenario, expected);
        close(result.exposurePercent, 100 * value / world);
        close(result.worldChangePercent, shock * value / world);
        if (shock === 0) {
          assert.equal(result.scenario, result.baseline);
          assert.equal(result.change, 0);
        } else {
          assert.ok(Math.abs(result.change - (expected - world)) < 0.001);
        }
        count++;
      }
    }
  }
  assert.equal(count, 3465);
});

test("German exposure rejects inadmissible coverage, absent destinations and denominator mismatches, and keeps a true zero", () => {
  const row = trade.find(r => r.reporter === "germany" && r.flow === "exports" && r.year === 2025);
  for (const rows of [[], [row, row], [{ ...row, flow: "imports" }], ...[
    { world_total: 0 }, { world_total: null }, { gate_passed: false }, { eligible_coverage_ratio: 0.94 },
    { reporter_country: "austria" }, { year: 2024 }, { flow: "imports" },
  ].map(overrides => [{ ...row, coverage: { ...row.coverage, ...overrides } }])]) {
    assert.equal(germanExportYears(rows).length, 0);
    assert.throws(() => runGermanExportExposure(rows, 2025, "usa", -5));
  }
  for (const partner of ["germany", "world", "absent"]) assert.throws(() => runGermanExportExposure([row], 2025, partner, -5));
  for (const shock of [-21, 0.1, NaN, Infinity]) assert.throws(() => runGermanExportExposure([row], 2025, "usa", shock));
  const usa = row.top_partners.find(p => p.partner === "usa");
  close(runGermanExportExposure([row], 2025, "usa", -0.25).change, usa.value * -0.0025);
  for (const partners of [[usa, usa], [{ ...usa, value: null }], [{ ...usa, value: -1 }],
    [{ ...usa, value: row.coverage.world_total + 1 }], [{ ...usa, iso3: "DEU" }]]) {
    assert.throws(() => runGermanExportExposure([{ ...row, top_partners: partners }], 2025, "usa", -5));
  }
  const zero = runGermanExportExposure([{ ...row, top_partners: [{ ...usa, value: 0 }] }], 2025, "usa", -5);
  assert.equal(zero.exposurePercent, 0);
  assert.equal(zero.change, 0);
  assert.equal(zero.scenario, row.coverage.world_total);
});

test("German direct electricity and the Serbian IPA II plan have separate observable units", () => {
  const records = load("src/data/observations/observations.json").records;
  const { runElectricity } = load("src/lib/atlasModels/electricity.ts");
  const cost = runElectricity(records, { country: "germany", year: 2024, sector: "non_household",
    shockPercent: 20, annualKwh: 1_000_000 }).annualCostEur;
  close(cost.baseline, 281600);
  close(cost.scenario, 337920);
  close(cost.change, 56320);
  const { decodeFunding, fundingHistory, fundingLines } = load("src/lib/fundingResearch.ts");
  const store = decodeFunding(load("public/research-data/eu_funding_observations.json"));
  const lines = fundingLines(store, "RS");
  const line = lines.find(l => l.series === "ipa2_serbia_indicative" && l.fund === "IPA II");
  assert.ok(line.rows.every(r => r.unit === "MIO_EUR" && r.stage === "indicative_allocation"));
  assert.equal(fundingHistory(store, line).find(p => p.period === "2020").value, 236.9);
  assert.ok(lines.every(l => ["ipa2_serbia_indicative", "ipa2_serbia_total", "interreg_shared"].includes(l.series)));
});
