#!/usr/bin/env node
// Energy dependency and EU funding core research (owner brief 2026-12-02): bounded acquisition of Eurostat energy
// statistics and the Eurostat RRF national-accounts tables. STAGED, NOT ADMITTED: writes only
// docs/research-energy-funding/raw/eurostat/ (gzip-archived responses + manifest) and the gitignored .tmp-energy/.
//
//   nrg_bal_c    complete energy balances: production, trade, gross inland and final consumption by fuel and sector
//   nrg_bal_peh  gross electricity production by fuel
//   nrg_ind_ren  renewable energy shares (overall, electricity, heating and cooling, transport; RED definitions)
//   nrg_ind_id   import dependency by fuel
//   nrg_ti_gas   natural gas imports by partner (supplier composition)
//   nrg_ind_ei   energy intensity of GDP
//   gov_rrf_fa   RRF funds received by general government (grants and loans; transactions and stocks)
//   gov_rrf_use  RRF uses by general government (current, capital, investment)
//
//   node scripts/energy-funding-research/acquire-eurostat.mjs            fetch (ec.europa.eu, registered host) + build
//   node scripts/energy-funding-research/acquire-eurostat.mjs --offline  rebuild from the archived raw responses
//   node scripts/energy-funding-research/acquire-eurostat.mjs --check    rebuild offline; fail on any hash difference
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { decodeJsonStat, sha } from "../gvc-research/acquire-figaro-gvc.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const OUT = "docs/research-energy-funding";
export const RAW = `${OUT}/raw/eurostat`;
export const STORE_PATH = ".tmp-energy/candidate/energy_observations.json";
export const RRF_PATH = ".tmp-energy/candidate/rrf_observations.json";
const API = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data";
const UA = "central-europe-atlas-research (registered official query)";
const offline = process.argv.includes("--offline") || process.argv.includes("--check");
const check = process.argv.includes("--check");

export const EU_ATLAS = ["DE", "AT", "PL", "CZ", "SK", "HU", "SI", "HR", "RO"];
export const ATLAS = [...EU_ATLAS, "RS"];
const FUELS = ["TOTAL", "C0000X0350-0370", "C0220", "P1000", "G3000", "O4000XBIO", "N900H", "RA000", "RA100", "RA300", "RA420",
  "R5110-5150_W6000RI", "BIOE", "FE", "E7000", "H8000", "W6100_6220"];
const BALANCE = ["PPRD", "IMP", "EXP", "GIC", "NRG_E", "FC_E", "FC_NE", "FC_IND_E", "FC_TRA_E", "FC_OTH_HH_E", "FC_OTH_CP_E",
  "FC_IND_IS_E", "FC_IND_CPC_E", "FC_IND_NFM_E", "FC_IND_NMM_E", "FC_IND_PPP_E", "FC_IND_FBT_E", "FC_IND_MAC_E", "FC_IND_TE_E", "FC_IND_NE"];
const POWER = ["TOTAL", "C0000X0350-0370", "G3000", "O4000XBIO", "N900H", "RA000", "RA100", "RA300", "RA420", "R5110-5150_W6000RI", "R5300", "W6100_6220"];

// `measure` / `product` / `partner` name the dimensions that fill the store's key columns.
export const TABLES = [
  { id: "nrg_bal_c", layer: "energy", geos: ATLAS, measure: ["nrg_bal"], product: "siec", filters: { nrg_bal: BALANCE, siec: FUELS, unit: ["KTOE"] } },
  { id: "nrg_bal_peh", layer: "energy", geos: ATLAS, measure: ["nrg_bal"], product: "siec", filters: { nrg_bal: ["GEP"], siec: POWER, unit: ["GWH"] } },
  { id: "nrg_ind_ren", layer: "energy", geos: ATLAS, measure: ["nrg_bal"], product: null, filters: {} },
  { id: "nrg_ind_id", layer: "energy", geos: ATLAS, measure: [], product: "siec", filters: { siec: ["TOTAL", "C0000X0350-0370", "G3000", "O4000XBIO", "O4100_TOT"] } },
  { id: "nrg_ti_gas", layer: "energy", geos: ATLAS, measure: [], product: "siec", partner: "partner", filters: { siec: ["G3000", "G3200"], unit: ["TJ_GCV"] } },
  { id: "nrg_ind_ei", layer: "energy", geos: ATLAS, measure: ["nrg_bal"], product: null, filters: {} },
  { id: "gov_rrf_fa", layer: "rrf", geos: EU_ATLAS, measure: ["finpos", "na_item", "stk_flow"], product: "fin_typ", filters: {} },
  { id: "gov_rrf_use", layer: "rrf", geos: EU_ATLAS, measure: ["na_item"], product: "fin_typ", filters: {} },
];

const rel = (p) => path.join(root, p);

function queryUrl(t, geo) {
  const q = [["lang", "EN"], ["geo", geo]];
  for (const [k, vs] of Object.entries(t.filters)) for (const v of vs) q.push([k, v]);
  return `${API}/${t.id}?${q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;
}

async function fetchJson(url) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(300000) });
    const buf = Buffer.from(await res.arrayBuffer());
    if (res.ok && buf[0] === 0x7b && JSON.parse(buf).class === "dataset") return buf;
    if (attempt === 4) throw new Error(`fetch failed (${res.status}) ${url}: ${buf.subarray(0, 200)}`);
    await new Promise((r) => setTimeout(r, 4000 * attempt));
  }
}

async function acquire() {
  const manifest = { schema_version: "atlas-energy-funding-eurostat-raw-manifest-v1", acquired_by: "scripts/energy-funding-research/acquire-eurostat.mjs", host: "ec.europa.eu", responses: [] };
  fs.mkdirSync(rel(RAW), { recursive: true });
  for (const t of TABLES) for (const geo of t.geos) {
    const url = queryUrl(t, geo);
    const buf = await fetchJson(url);
    const retrieved_at = new Date().toISOString();
    const file = `${RAW}/${t.id}_${geo}.json.gz`;
    const archive = zlib.gzipSync(buf, { level: 9 });
    fs.writeFileSync(rel(file), archive);
    const { doc, rows } = decodeJsonStat(buf);
    manifest.responses.push({ table: t.id, geo, url, retrieved_at, dataset_updated_at: doc.updated, raw_file: file, raw_sha256: sha(buf), archive_sha256: sha(archive), cells: rows.length });
    console.log(`${t.id} ${geo}: ${rows.length} cells`);
    await new Promise((r) => setTimeout(r, 1500));
  }
  fs.writeFileSync(rel(`${RAW}/manifest.json`), JSON.stringify(manifest, null, 1) + "\n");
  return manifest;
}

const KEY = ["table", "geo", "measure", "product", "partner", "unit"];

// Series layout as in the FIGARO store: one row per key with one value per year (null = not published). Eurostat
// observation flags are kept per cell in `flags` ("row:periodIndex" → flag) because energy and RRF cells carry them.
export function buildStore(manifest, layer) {
  const dicts = Object.fromEntries(KEY.map((c) => [c, []]));
  const lookup = Object.fromEntries(KEY.map((c) => [c, new Map()]));
  const code = (c, v) => { if (!lookup[c].has(v)) { lookup[c].set(v, dicts[c].length); dicts[c].push(v); } return lookup[c].get(v); };
  const series = new Map();
  const periods = new Set();
  const labels = { measure: {}, product: {}, partner: { "-": "not applicable" }, unit: {} };
  const tables = {};
  let cellCount = 0;
  for (const m of manifest.responses) {
    const t = TABLES.find((x) => x.id === m.table);
    if (t.layer !== layer) continue;
    const buf = zlib.gunzipSync(fs.readFileSync(rel(m.raw_file)));
    if (sha(buf) !== m.raw_sha256) throw new Error(`raw hash mismatch: ${m.raw_file}`);
    const { doc, rows: cells } = decodeJsonStat(buf);
    const paragraphs = String(doc.extension?.description ?? "").split(/<\/?p>/);
    if (paragraphs.some((text) => /[<>]/.test(text))) throw new Error(`Unexpected definition markup in ${t.id}`);
    tables[t.id] ??= { label: doc.label, dataset_updated_at: doc.updated, measure_dimensions: t.measure, product_dimension: t.product, partner_dimension: t.partner ?? null,
      definition: paragraphs.join("").trim() };
    const lab = (dim, c) => doc.dimension[dim]?.category.label[c] ?? c;
    for (const { coords, value, flag } of cells) {
      const measure = t.measure.length ? t.measure.map((d) => coords[d]).join(":") : "VALUE";
      const product = t.product ? coords[t.product] : "-";
      const partner = t.partner ? coords[t.partner] : "-";
      labels.measure[measure] ??= t.measure.length ? t.measure.map((d) => lab(d, coords[d])).join(" · ") : doc.label;
      if (t.product) labels.product[product] ??= lab(t.product, product);
      if (t.partner) labels.partner[partner] ??= lab(t.partner, partner);
      labels.unit[coords.unit] ??= lab("unit", coords.unit);
      const key = [t.id, coords.geo, measure, product, partner, coords.unit];
      const k = key.join("|");
      if (!series.has(k)) series.set(k, { key, values: {}, flags: {} });
      const year = Number(coords.time);
      const s = series.get(k);
      if (s.values[year] !== undefined) throw new Error(`duplicate cell ${k} ${year}`);
      s.values[year] = value;
      if (flag !== null) s.flags[year] = flag;
      periods.add(year);
      cellCount++;
    }
  }
  const years = [...periods].sort((a, b) => a - b);
  const ordered = [...series.values()].sort((a, b) => { for (let i = 0; i < KEY.length; i++) { if (a.key[i] < b.key[i]) return -1; if (a.key[i] > b.key[i]) return 1; } return 0; });
  const flags = {};
  const rows = ordered.map(({ key, values, flags: f }, i) => {
    for (const [y, fl] of Object.entries(f)) flags[`${i}:${years.indexOf(Number(y))}`] = fl;
    return [...key.map((v, j) => code(KEY[j], v)), years.map((y) => values[y] ?? null)];
  });
  return {
    schema_version: layer === "energy" ? "atlas-energy-eurostat-store-v1" : "atlas-rrf-eurostat-store-v1",
    status: "candidate_not_admitted",
    descriptive_only: true,
    source: "Eurostat energy statistics (energy balances, electricity production, SHARES, import dependency, gas imports) and government finance statistics (RRF supplementary tables)",
    model_boundary: "Every value is published by Eurostat. Shares beyond the published percentages are computed at display time from published cells and labelled as Atlas calculations.",
    layout: "rows[i] = [table, geo, measure, product, partner, unit, values]; the first six are indexes into dictionaries[column]; values[j] is the published value for periods[j] or null; flags['i:j'] is the Eurostat flag of that cell",
    cell_count: cellCount,
    series_count: rows.length,
    periods: years,
    columns: [...KEY, "values"],
    dictionaries: dicts,
    tables,
    labels,
    flags,
    queries: manifest.responses.filter((m) => TABLES.find((x) => x.id === m.table).layer === layer)
      .map((m) => ({ table: m.table, geo: m.geo, url: m.url, retrieved_at: m.retrieved_at, dataset_updated_at: m.dataset_updated_at, raw_sha256: m.raw_sha256, cells: m.cells })),
    rows,
  };
}

async function main() {
  const manifest = offline ? JSON.parse(fs.readFileSync(rel(`${RAW}/manifest.json`), "utf8")) : await acquire();
  const summary = { raw_manifest_sha256: sha(fs.readFileSync(rel(`${RAW}/manifest.json`))) };
  for (const [layer, p] of [["energy", STORE_PATH], ["rrf", RRF_PATH]]) {
    const store = buildStore(manifest, layer);
    const bytes = Buffer.from(JSON.stringify(store) + "\n");
    summary[layer] = { store_path: p, cell_count: store.cell_count, series_count: store.series_count, bytes: bytes.length, sha256: sha(bytes) };
    fs.mkdirSync(path.dirname(rel(p)), { recursive: true });
    fs.writeFileSync(rel(p), bytes);
  }
  const summaryPath = rel(`${OUT}/eurostat_store_summary.json`);
  if (check) {
    const expected = fs.readFileSync(summaryPath, "utf8");
    if (expected !== JSON.stringify(summary, null, 1) + "\n") throw new Error("--check: store summary differs");
    console.log("check ok");
  } else fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 1) + "\n");
  console.log(summary);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
