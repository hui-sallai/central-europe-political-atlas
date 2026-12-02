#!/usr/bin/env node
// EU funding core research (owner brief 2026-12-02): bounded acquisition from the Commission's Cohesion Open Data
// Platform (cohesiondata.ec.europa.eu, registered 2026-12-02: documented /resource/ endpoint, named datasets only,
// >= 2 s between requests). Each query aggregates one named dataset server-side (SoQL $select/$group) to Member State,
// fund and reporting year; the query text and the response bytes are archived. STAGED, NOT ADMITTED.
//
// Stages are never mixed: planned EU amounts (allocation), eligible cost of selected operations (decided / project
// selection, total and EU notional), eligible expenditure declared (spent), and EU payments (cumulative or annual).
//
//   node scripts/energy-funding-research/acquire-cohesion.mjs            fetch + archive
//   node scripts/energy-funding-research/acquire-cohesion.mjs --offline  verify the archive only
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { sha } from "../gvc-research/acquire-figaro-gvc.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const RAW = "docs/research-energy-funding/raw/cohesion";
const BASE = "https://cohesiondata.ec.europa.eu/resource";
const UA = "central-europe-atlas-research (registered official query)";
const rel = (p) => path.join(root, p);
const MS = ["DE", "AT", "PL", "CZ", "SK", "HU", "SI", "HR", "RO"];
const inMs = (col) => `${col} in(${MS.map((m) => `'${m}'`).join(",")})`;

export const QUERIES = [
  { id: "hist_payments", dataset: "tc55-7ysv", title: "Historic EU payments annual timeseries - regionalised and modelled",
    params: { $select: "country,fund,programming_period,year,sum(eu_payment_annual) as eu_payment_annual", $where: inMs("country"), $group: "country,fund,programming_period,year" } },
  { id: "p2014_payments", dataset: "gayr-92qh", title: "ESIF 2014-2020 EU payments (daily update) timeseries",
    params: { $select: "ms,fund,year,sum(net_planned_eu_amount) as net_planned_eu_amount,sum(net_pre_financing) as net_pre_financing,sum(net_interim_payments) as net_interim_payments,sum(total_net_payments) as total_net_payments", $where: inMs("ms"), $group: "ms,fund,year" } },
  { id: "p2014_implementation", dataset: "99js-gm52", title: "ESIF 2014-2020 Finance Implementation Details",
    params: { $select: "ms,fund,year,sum(eu_amount) as eu_amount,sum(total_amount) as total_amount,sum(total_eligible_cost) as total_eligible_cost,sum(total_eligible_expenditure) as total_eligible_expenditure", $where: inMs("ms"), $group: "ms,fund,year" } },
  { id: "p2021_payments", dataset: "pbbz-hmfu", title: "2021-2027 EU payment details (timeseries)",
    params: { $select: "ms,fund,year,sum(init_plan_eu_amt_1_adoption) as init_plan_eu_amt_1_adoption,sum(actual_plan_eu_amt_latest_adop) as actual_plan_eu_amt_latest_adop,sum(net_pre_financing) as net_pre_financing,sum(net_interim_payments) as net_interim_payments,sum(total_net_payments) as total_net_payments", $where: inMs("ms"), $group: "ms,fund,year" } },
  { id: "p2021_implementation", dataset: "3git-md5z", title: "2021-2027 Finances Detailed Planned vs Implemented (timeseries)",
    params: { $select: "ms,fund,dimension_type,tod_cycle,sum(eu_amount) as eu_amount,sum(total_amount) as total_amount,sum(total_eligiblecost_of_selectedoperations) as decided_total,sum(eueligible_costs_decided_selectednotional) as decided_eu_notional,sum(totalspendeligibleexpenditure_declared) as spent_total,sum(euspendshare_eligexpendituredeclarednotional) as spent_eu_notional", $where: `${inMs("ms")} and fund_family='Cohesion'`, $group: "ms,fund,dimension_type,tod_cycle" } },
  { id: "interreg_2021_allocations", dataset: "njgb-mwca", title: "2021-2027 Interreg Funds (ERDF-IPA-NDICI) allocation by programme",
    params: { $select: "cci,programme_short_name,programme_name,fund,strand,year,eu_allocation" } },
];

export function queryUrl(q) {
  const params = new URLSearchParams({ ...q.params, $limit: "50000" });
  return `${BASE}/${q.dataset}.json?${params}`;
}

async function acquire() {
  fs.mkdirSync(rel(RAW), { recursive: true });
  const manifest = { schema_version: "atlas-cohesion-raw-manifest-v1", acquired_by: "scripts/energy-funding-research/acquire-cohesion.mjs", host: "cohesiondata.ec.europa.eu", responses: [] };
  for (const q of QUERIES) {
    const url = queryUrl(q);
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(300000) });
    const buf = Buffer.from(await res.arrayBuffer());
    if (!res.ok || buf[0] !== 0x5b) throw new Error(`fetch failed (${res.status}) ${url}: ${buf.subarray(0, 300)}`);
    const rows = JSON.parse(buf);
    if (rows.length >= 50000) throw new Error(`${q.id}: row limit reached`);
    const archive = zlib.gzipSync(buf, { level: 9 });
    const file = `${RAW}/${q.id}.json.gz`;
    fs.writeFileSync(rel(file), archive);
    manifest.responses.push({ id: q.id, dataset: q.dataset, title: q.title, url, retrieved_at: new Date().toISOString(),
      last_modified: res.headers.get("x-soda2-truth-last-modified") ?? res.headers.get("last-modified"), raw_file: file, raw_sha256: sha(buf), archive_sha256: sha(archive), rows: rows.length });
    console.log(`${q.id}: ${rows.length} rows`);
    await new Promise((r) => setTimeout(r, 2000));
  }
  fs.writeFileSync(rel(`${RAW}/manifest.json`), JSON.stringify(manifest, null, 1) + "\n");
  return manifest;
}

export function loadCohesion() {
  const manifest = JSON.parse(fs.readFileSync(rel(`${RAW}/manifest.json`), "utf8"));
  const out = {};
  for (const m of manifest.responses) {
    const buf = zlib.gunzipSync(fs.readFileSync(rel(m.raw_file)));
    if (sha(buf) !== m.raw_sha256) throw new Error(`raw hash mismatch ${m.raw_file}`);
    out[m.id] = JSON.parse(buf);
  }
  return { manifest, data: out };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--offline")) { const { manifest } = loadCohesion(); console.log(`archive ok: ${manifest.responses.length} responses`); }
  else await acquire();
}
