import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { createRequire, Module } from "node:module";

const require = createRequire(import.meta.url);
const resolve = Module._resolveFilename;
Module._resolveFilename = function (id, ...args) {
  return resolve.call(this, id.startsWith("@/") ? path.resolve("src", id.slice(2)) : id, ...args);
};
require.extensions[".ts"] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, file);

const { policyStages, policyWindow, policyIndicator } = require("../../src/lib/policyObservationWindow.ts");
const events = require("../../src/data/events/events.json").records;
const cz = events.find(event => event.event_id === "cz-2023-10-16-repowereu-plan");
const hu = events.find(event => event.event_id === "hu-2022-08-12-catl-debrecen");
const rows = require("../../public/research-data/high_frequency_runtime.json").records.filter(row => row[3] === "industrial_production_index").map(row => ({
  observation_id: row[0], country: row[1], period: row[2], indicator: row[3], value: row[4], transformation: row[5],
  unit: row[6], value_semantics: row[7], seasonal_adjustment: row[8], definition_version: row[9], data_status: row[11],
}));
const energy = require("../../public/research-data/macro_driver_runtime.json").records.filter(row => row[1] === "hicp_energy_annual_rate").map(row => ({
  observation_id: `${row[0]}:${row[2]}`, country: row[2], period: row[4], indicator: `${row[1]}:${row[7]}`, value: row[5],
  transformation: row[7], unit: row[6], value_semantics: "yoy_rate", definition_version: row[12], derivation_status: row[15],
  availability_reason: row[16], temporal_alignment_status: row[17], applicability_scope: row[19], shared_series: row[21],
}));
const huStage = policyIndicator(hu.event_id).defaultStage;
const czStage = policyIndicator(cz.event_id).defaultStage;

test("documentary periods use the original dated action, preserve month precision and exclude undated or disputed claims", () => {
  const hungary = policyStages(hu.event_id);
  assert.equal(hungary.find(row => row.id === "hu-e2-01-announcement").status, "announced");
  assert.equal(hungary.find(row => row.id === "hu-e2-05-permit-modified").event_date, "2023-08");
  assert.ok(!hungary.some(row => row.id === "hu-e2-04-environmental-permit" || row.id === "hu-e2-06-permits-litigated"));
  const admission = hungary.find(row => row.id === huStage);
  assert.equal(admission.event_date, "2025-11-17");
  assert.equal(admission.publication_date, "2025-12");
  assert.equal(admission.document_sha256.length, 64);
  assert.ok(hungary.every(row => row.url.startsWith("https://")));
  assert.ok(policyStages(cz.event_id).some(row => row.id === "cz-e2-03-council-adoption" && row.event_date === "2023-10-17"));
});

test("Czech pre-financing date separates the event month from Eurostat energy HICP averages", () => {
  const { reference, rows, comparable } = policyWindow(cz, czStage, energy, null, 12, 12);
  assert.equal(reference.gate, "full");
  assert.equal(comparable, true);
  assert.deepEqual([reference.pre_period_mean, reference.event_period_value, reference.post_period_mean], [25.5583, 31.2, 2.9667]);
  assert.equal(reference.change_semantics, "percentage_points");
  assert.equal(rows.find(row => row.offset === 0).referenceId, "md:hicp_energy_annual_rate:yoy_rate:czechia:2023-12");
  assert.equal(reference.event_date, "2023-12-21");
  assert.equal(cz.date, "2023-10-16");
});

test("Hungary uses the published national index; partial follow-up and uncovered months remain visible", () => {
  const { reference, rows: months } = policyWindow(hu, huStage, rows, null, 12, 12);
  assert.equal(reference.change_semantics, "index_points");
  assert.deepEqual([reference.pre_observations, reference.post_observations], [12, 9]);
  assert.deepEqual([reference.pre_period_mean, reference.event_period_value, reference.post_period_mean], [93.4583, 92.1, 95.9111]);
  assert.equal(months.at(-1).reference, null);
  const recent = policyWindow(hu, "hu-e21-15-occupancy-first-phase", rows, null, 12, 6);
  assert.equal(recent.comparable, false);
  assert.equal(recent.reference.post_observations, 0);
  assert.equal(recent.reference.post_period_mean, null);
  assert.equal(recent.reference.event_period_value, 99.1);
});

test("country comparisons use the same available calendar months while exposing individual observations", () => {
  const mixed = energy.filter(row => !(row.country === "austria" && row.period === "2024-01"));
  const result = policyWindow(cz, czStage, mixed, "austria", 6, 6);
  const january = result.rows.find(row => row.period === "2024-01");
  assert.deepEqual([january.reference, january.comparator], [2.6, null]);
  assert.deepEqual([result.reference.post_observations, result.comparator.post_observations], [5, 5]);
  assert.equal(result.reference.post_period_mean,
    Number((result.rows.filter(row => row.offset > 0 && row.comparator !== null).reduce((sum, row) => sum + row.reference, 0) / 5).toFixed(4)));
  assert.equal(result.reference.gate, "exploratory");
  assert.equal(result.comparable, true);
});

test("Poland industrial production flags a window crossing its 2021 statistical-unit transition", () => {
  const historical = policyWindow(hu, "hu-e2-01-announcement", rows, "poland", 24, 6);
  assert.match(historical.limitation.en, /2021/);
  assert.equal(policyWindow(hu, huStage, rows, "poland", 24, 6).limitation, null);
});

test("excluded definitions and nonofficial or unavailable observations cannot supply statistics", () => {
  const industrial = rows.filter(row => row.country === hu.country_slug && row.period === "2025-11");
  for (const change of [{ data_status: "pending" }, { unit: "RCH_A" }, { seasonal_adjustment: "NSA" }, { definition_version: "other" }]) {
    const result = policyWindow(hu, huStage, industrial.map(row => ({ ...row, ...change })), null, 12, 6);
    assert.equal(result.reference.event_period_value, null);
  }
  const bank = energy.map(row => row.period === "2023-12" ? { ...row, derivation_status: "gap_blocked" } : row);
  assert.equal(policyWindow(cz, czStage, bank, null, 12, 12).reference.event_period_value, null);
});

test("invalid windows, wrong case links and unverified events never create windows", () => {
  for (const [before, after] of [[0, 6], [12, 25], [2.5, 6]]) assert.equal(policyWindow(cz, czStage, energy, null, before, after), null);
  assert.equal(policyWindow(cz, huStage, energy, null, 12, 12), null);
  assert.equal(policyWindow(cz, czStage, energy, "czechia", 12, 12), null);
  assert.equal(policyWindow({ ...cz, data_status: "unverified" }, czStage, energy, null, 12, 12), null);
});
