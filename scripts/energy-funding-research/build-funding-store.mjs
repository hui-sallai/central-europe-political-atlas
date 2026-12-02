#!/usr/bin/env node
// Builds the candidate EU-funding store from three archived sources, never mixing funding stages:
//   1. Cohesion Open Data Platform extracts (docs/research-energy-funding/raw/cohesion/)
//   2. Eurostat RRF national-accounts tables gov_rrf_fa / gov_rrf_use (built by acquire-eurostat.mjs)
//   3. Serbia IPA II indicative allocations read manually from the Commission strategy paper (ipa_serbia_records.json)
//
// Every series carries `stage` (allocation, project_selection, declared_expenditure, payment, rrf_receipt, rrf_use)
// and `basis` (annual_flow, cumulative_at_year_end, position_at_reporting_cycle, stock_at_year_end, ratio). The accessor
// may compare series of one stage and basis only; it never sums across stages, bases, programme periods or sources.
//
//   node scripts/energy-funding-research/build-funding-store.mjs           build + write summary
//   node scripts/energy-funding-research/build-funding-store.mjs --check  rebuild; fail on any hash difference
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sha } from "../gvc-research/acquire-figaro-gvc.mjs";
import { loadCohesion } from "./acquire-cohesion.mjs";
import { buildStore as buildEurostat, RAW as EUROSTAT_RAW } from "./acquire-eurostat.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const rel = (p) => path.join(root, p);
export const OUT = "docs/research-energy-funding";
export const FUNDING_PATH = ".tmp-energy/candidate/eu_funding_observations.json";
const check = process.argv.includes("--check");

const KEY = ["source", "geo", "programme_period", "fund", "stage", "measure", "basis", "unit"];

// Cohesion columns → stage and basis. Amounts are EUR as published.
const COHESION = {
  hist_payments: { period: (r) => r.year, geo: (r) => r.country, pp: (r) => r.programming_period,
    cols: { eu_payment_annual: ["payment", "annual_flow"] } },
  p2014_payments: { pp: () => "2014-2020", cols: { net_planned_eu_amount: ["allocation", "cumulative_at_year_end"], net_pre_financing: ["payment", "cumulative_at_year_end"],
    net_interim_payments: ["payment", "cumulative_at_year_end"], total_net_payments: ["payment", "cumulative_at_year_end"] } },
  p2014_implementation: { pp: () => "2014-2020", cols: { eu_amount: ["allocation", "position_at_reporting_cycle"], total_amount: ["allocation", "position_at_reporting_cycle"],
    total_eligible_cost: ["project_selection", "position_at_reporting_cycle"], total_eligible_expenditure: ["declared_expenditure", "position_at_reporting_cycle"] } },
  p2021_payments: { pp: () => "2021-2027", cols: { init_plan_eu_amt_1_adoption: ["allocation", "cumulative_at_year_end"], actual_plan_eu_amt_latest_adop: ["allocation", "cumulative_at_year_end"],
    net_pre_financing: ["payment", "cumulative_at_year_end"], net_interim_payments: ["payment", "cumulative_at_year_end"], total_net_payments: ["payment", "cumulative_at_year_end"] } },
  p2021_implementation: { pp: () => "2021-2027", period: (r) => `${r.tod_cycle.slice(0, 4)}-${r.tod_cycle.slice(4)}`,
    cols: { eu_amount: ["allocation", "position_at_reporting_cycle"], total_amount: ["allocation", "position_at_reporting_cycle"], decided_total: ["project_selection", "position_at_reporting_cycle"],
      decided_eu_notional: ["project_selection", "position_at_reporting_cycle"], spent_total: ["declared_expenditure", "position_at_reporting_cycle"], spent_eu_notional: ["declared_expenditure", "position_at_reporting_cycle"] } },
};

const SERBIA_INTERREG = /Serbia/;

export function buildFundingStore() {
  const { manifest, data } = loadCohesion();
  const series = new Map();
  const add = (key, period, value) => {
    const k = key.join("|");
    if (!series.has(k)) series.set(k, { key, values: {} });
    const s = series.get(k);
    if (s.values[period] !== undefined) throw new Error(`duplicate funding cell ${k} ${period}`);
    s.values[period] = value;
  };
  const num = (v) => { const n = Number(v); if (!Number.isFinite(n)) throw new Error(`non-numeric ${v}`); return n; };

  for (const [id, spec] of Object.entries(COHESION)) {
    const dataset = manifest.responses.find((m) => m.id === id).dataset;
    if (id === "p2021_implementation" && new Set(data[id].map((r) => r.dimension_type)).size !== 1)
      throw new Error("2021-2027 implementation: more than one categorisation dimension; sums would double count");
    for (const r of data[id]) for (const [col, [stage, basis]] of Object.entries(spec.cols)) {
      if (r[col] === undefined) continue;
      add([`cohesion:${dataset}`, (spec.geo ?? ((x) => x.ms))(r), spec.pp(r), r.fund, stage, col, basis, "EUR"], (spec.period ?? ((x) => x.year))(r), num(r[col]));
    }
  }
  // Interreg 2021-2027 programmes with Serbia: programme allocations shared with the partner Member State, not Serbia's share.
  const interregId = manifest.responses.find((m) => m.id === "interreg_2021_allocations").dataset;
  for (const r of data.interreg_2021_allocations.filter((x) => SERBIA_INTERREG.test(x.programme_short_name))) {
    add([`cohesion:${interregId}`, "RS", "2021-2027", r.fund, "allocation", `interreg:${r.cci}`, "annual_flow", "EUR"], r.year, num(r.eu_allocation));
  }
  // Eurostat RRF (government finance statistics).
  const eurostatManifest = JSON.parse(fs.readFileSync(rel(`${EUROSTAT_RAW}/manifest.json`), "utf8"));
  const rrf = buildEurostat(eurostatManifest, "rrf");
  const rrfLabels = rrf.labels;
  rrf.rows.forEach((row) => {
    const [table, geo, measure, product, , unit] = row.slice(0, 6).map((v, i) => rrf.dictionaries[rrf.columns[i]][v]);
    const stkFlow = measure.split(":").at(-1);
    const stage = table === "gov_rrf_use" ? "rrf_use" : "rrf_receipt";
    const basis = unit === "PC_ALLOC" || unit === "PC_GDP" ? "ratio" : table === "gov_rrf_fa" && stkFlow === "STK" ? "stock_at_year_end" : "annual_flow";
    row[6].forEach((v, j) => { if (v !== null) add([`eurostat:${table}`, geo, "2021-2026", product, stage, measure, basis, unit], String(rrf.periods[j]), v); });
  });
  if (Object.keys(rrf.flags).length) throw new Error("RRF cells carry flags; extend the funding store before admitting them");
  // Serbia IPA II indicative allocations (manual reading).
  const ipa = JSON.parse(fs.readFileSync(rel(`${OUT}/ipa_serbia_records.json`), "utf8"));
  for (const r of ipa.records) add(["commission:ipa2-isp-serbia", "RS", r.programme_period, r.instrument, r.stage, r.area, r.year === null ? "period_total" : "annual_flow", "MIO_EUR"], r.year === null ? "2014-2020" : String(r.year), r.value_mio_eur);

  const dicts = Object.fromEntries(KEY.map((c) => [c, []]));
  const lookup = Object.fromEntries(KEY.map((c) => [c, new Map()]));
  const code = (c, v) => { if (!lookup[c].has(v)) { lookup[c].set(v, dicts[c].length); dicts[c].push(v); } return lookup[c].get(v); };
  const periods = [...new Set([...series.values()].flatMap((s) => Object.keys(s.values)))].sort();
  const ordered = [...series.values()].sort((a, b) => a.key.join("|").localeCompare(b.key.join("|")));
  let cells = 0;
  const rows = ordered.map(({ key, values }) => [...key.map((v, i) => code(KEY[i], v)), periods.map((p) => { if (values[p] === undefined) return null; cells++; return values[p]; })]);
  return {
    schema_version: "atlas-eu-funding-store-v1",
    status: "candidate_not_admitted",
    descriptive_only: true,
    stage_boundary: "Allocation (planned EU amounts), project selection (eligible cost of selected operations), declared expenditure, EU payments, RRF receipts recorded by general government and RRF uses are separate stages. They are never summed or netted against each other; cumulative and annual series are never mixed; programme periods are never summed.",
    serbia_boundary: "Serbia is not a Member State: it has no cohesion or RRF series. Its IPA II indicative allocations and its Interreg IPA programme allocations are separate instruments; Interreg amounts belong to programmes shared with a Member State and are not Serbia's share.",
    layout: "rows[i] = [source, geo, programme_period, fund, stage, measure, basis, unit, values]; the first eight are indexes into dictionaries[column]; values[j] is the published value for periods[j] or null",
    cell_count: cells,
    series_count: rows.length,
    periods,
    columns: [...KEY, "values"],
    dictionaries: dicts,
    labels: { rrf_measure: rrfLabels.measure, rrf_product: rrfLabels.product, rrf_unit: rrfLabels.unit,
      interreg: Object.fromEntries(data.interreg_2021_allocations.filter((x) => SERBIA_INTERREG.test(x.programme_short_name)).map((x) => [`interreg:${x.cci}`, x.programme_short_name])) },
    sources: {
      cohesion: manifest.responses.map(({ id, dataset, title, url, retrieved_at, last_modified, raw_sha256, rows: n }) => ({ id, dataset, title, url, retrieved_at, last_modified, raw_sha256, rows: n })),
      eurostat_rrf: rrf.queries,
      ipa_serbia: ipa.source,
    },
    rows,
  };
}

function main() {
  const store = buildFundingStore();
  const bytes = Buffer.from(JSON.stringify(store) + "\n");
  const energy = fs.readFileSync(rel(".tmp-energy/candidate/energy_observations.json"));
  const summary = {
    energy: JSON.parse(fs.readFileSync(rel(`${OUT}/eurostat_store_summary.json`), "utf8")).energy,
    eu_funding: { store_path: FUNDING_PATH, cell_count: store.cell_count, series_count: store.series_count, bytes: bytes.length, sha256: sha(bytes) },
    raw_manifests: { eurostat: sha(fs.readFileSync(rel(`${EUROSTAT_RAW}/manifest.json`))), cohesion: sha(fs.readFileSync(rel(`${OUT}/raw/cohesion/manifest.json`))),
      ipa_serbia_records: sha(fs.readFileSync(rel(`${OUT}/ipa_serbia_records.json`))) },
  };
  if (summary.energy.sha256 !== sha(energy)) throw new Error("energy store differs from eurostat_store_summary.json; rerun acquire-eurostat.mjs --offline");
  const p = rel(`${OUT}/store_summary.json`);
  if (check) {
    if (fs.readFileSync(p, "utf8") !== JSON.stringify(summary, null, 1) + "\n") throw new Error("--check: store summary differs");
    console.log("check ok");
  } else fs.writeFileSync(p, JSON.stringify(summary, null, 1) + "\n");
  fs.writeFileSync(rel(FUNDING_PATH), bytes);
  console.log(summary);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
