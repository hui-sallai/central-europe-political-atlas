#!/usr/bin/env node
// Official-data-refresh unit `eurostat-fdi` (owner approval 2026-11-28: "Proceed every step you listed", covering
// docs/research-fdi/admission_proposal.json). Builds the admitted descriptive FDI store src/data/fdi/ from Eurostat
// responses archived under src/data/fdi/raw/. Descriptive only: never a model input, never merged into
// observations.json, the annual history or the single-vintage layer. BPM6/BD4 (2013+) and BPM5/BD3 (2008–2012) records
// carry separate layers and are never spliced. Missing cells stay absent; withheld cells keep value null and their flag.
//   node scripts/fdi-research/build-fdi-store.mjs            fetch from ec.europa.eu (one request per query) + build
//   node scripts/fdi-research/build-fdi-store.mjs --offline  rebuild from src/data/fdi/raw/; on first ingestion the raw
//                                                            responses are seeded from the hash-checked staged archive
//                                                            docs/research-fdi/raw/ (the approved bytes)
//   node scripts/fdi-research/build-fdi-store.mjs --check    validate the admitted store (passes when not yet admitted)
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildRecords, fetchRaw, GEOS, QUERIES, write } from "./acquire-eurostat-fdi.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const rel = (p) => path.join(root, p);
const DIR = "src/data/fdi";
export const STORE = `${DIR}/fdi_observations.json`;
export const MANIFEST = `${DIR}/fdi_manifest.json`;
const RAW = `${DIR}/raw`;
const SEED = "docs/research-fdi/raw/manifest.json";
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const offline = process.argv.includes("--offline");
const check = process.argv.includes("--check");

const QUERY_INFO = Object.fromEntries(QUERIES.map((q) => [q.id, { table: q.table, framework: q.framework === "bpm6" ? "BPM6/BD4" : "BPM5/BD3",
  layer: q.framework === "bpm6" ? (q.measure === "ratio" ? "bpm6_fdi_indicator" : "bpm6_fdi") : "bmd3_fdi_reference", measure: q.measure }]));
// Code semantics recorded once (from the dataflow code lists and the bop_fdi6 ESMS); records carry the codes only.
export const CODE_SEMANTICS = {
  stk_flow: { ASS: { presentation: "asset_liability", side: "assets" }, LIAB: { presentation: "asset_liability", side: "liabilities" }, NI: { presentation: "directional", side: "net_inward" }, NO: { presentation: "directional", side: "net_outward" }, NET: { presentation: "directional", side: "net" } },
  fdi_item: {
    DI__D__F: { direction: "inward", instrument: "total" }, DI__D__F5: { direction: "inward", instrument: "equity" }, DI__D__F5A: { direction: "inward", instrument: "equity_excluding_reinvested_earnings" },
    DI__D__F5B: { direction: "inward", instrument: "reinvested_earnings" }, DI__D__FL: { direction: "inward", instrument: "debt_instruments" },
    DO__D__F: { direction: "outward", instrument: "total" }, DO__D__F5: { direction: "outward", instrument: "equity" }, DO__D__F5A: { direction: "outward", instrument: "equity_excluding_reinvested_earnings" },
    DO__D__F5B: { direction: "outward", instrument: "reinvested_earnings" }, DO__D__FL: { direction: "outward", instrument: "debt_instruments" }, NAP: { direction: null, instrument: null },
  },
  post: { 505: { direction: "outward", instrument: "total" }, 506: { direction: "outward", instrument: "equity_and_reinvested_earnings" }, 510: { direction: "outward", instrument: "equity" }, 525: { direction: "outward", instrument: "reinvested_earnings" }, 530: { direction: "outward", instrument: "other_capital" },
    555: { direction: "inward", instrument: "total" }, 556: { direction: "inward", instrument: "equity_and_reinvested_earnings" }, 560: { direction: "inward", instrument: "equity" }, 575: { direction: "inward", instrument: "reinvested_earnings" }, 580: { direction: "inward", instrument: "other_capital" } },
  indic_bp: { FGDP: "flows_pct_gdp", SGDP: "positions_pct_gdp", IPOS: "rate_of_return_income_over_positions_pct", TIFDI: "fdi_intensity_mean_in_out_flows_pct_gdp" },
  counterp: { IMM: "immediate", ULT: "ultimate" },
  entity: { TOTAL: "all resident entities", SPE: "special-purpose entities only", NSPE: "excluding special-purpose entities" },
};

function seedManifest() {
  const seed = JSON.parse(fs.readFileSync(rel(SEED), "utf8"));
  const manifest = { ...seed, note: "Eurostat responses admitted to the descriptive FDI store (run eurostat-fdi-20261128), seeded byte-identically from the staged archive docs/research-fdi/raw/.", queries: {} };
  for (const [id, q] of Object.entries(seed.queries)) {
    const buf = fs.readFileSync(rel(q.raw_file));
    if (sha(buf) !== q.sha256) throw new Error(`seed hash mismatch: ${q.raw_file}`);
    const target = `${RAW}/${id}.json`;
    write(target, buf);
    manifest.queries[id] = { ...q, raw_file: target };
  }
  return manifest;
}

export function buildStore(manifest) {
  const records = buildRecords(manifest).map((r) => {
    const o = { id: r.id, query_id: r.query_id, country_slug: r.country_slug, period: r.period };
    for (const k of ["stk_flow", "fdi_item", "post", "indic_bp", "counterp"]) if (r.codes[k] !== null) o[k] = r.codes[k];
    if (r.entity !== null) o.entity = r.entity;
    if (r.nace_r2 !== null) o.nace_r2 = r.nace_r2;
    o.partner = r.partner;
    o.unit = r.unit;
    o.value = r.value;
    if (r.obs_flag) o.obs_flag = r.obs_flag;
    o.status = r.status;
    return o;
  });
  const head = {
    schema_version: "atlas-fdi-store-v1", data_type: "fdi_descriptive", descriptive_only: true,
    model_boundary: "Descriptive FDI layer. Not a model input; not merged into observations.json, the annual descriptive history or the single-vintage reference layer. Comparisons use only periods published for every compared country under the same series selection.",
    layer_policy: "bpm6_fdi and bpm6_fdi_indicator: IMF BPM6 / OECD BD4, reference years 2013 onward. bmd3_fdi_reference: BPM5 / BD3, 2008–2012. Eurostat states that the two are not comparable; they are never joined into one series.",
    presentation_policy: "stk_flow ASS/LIAB = asset/liability principle; NI/NO = directional principle (net inward = LIAB − ASS for DI items, net outward = ASS − LIAB for DO items). The admitted observations.json fdi_inflow equals query flow_aggregate, stk_flow LIAB, fdi_item DI__D__F, entity TOTAL.",
    missing_value_policy: "Empty cells are absent. Confidential (|C), not-for-publication (|N) and 'm' cells keep value null and their flag. Nothing is zero-filled, interpolated or derived from other cells.",
    attribution: "Source: Eurostat (bop_fdi6_pos, bop_fdi6_flow, bop_fdi6_ind, bop_fdi_pos_r2, bop_fdi_flow_r2). Arrangement and Chinese labels are the Atlas's; Eurostat bears no responsibility for them.",
    countries: GEOS, queries: Object.fromEntries(Object.entries(QUERY_INFO).map(([id, q]) => [id, { ...q, url: manifest.queries[id].url, raw_file: manifest.queries[id].raw_file, raw_sha256: manifest.queries[id].sha256, retrieved_at: manifest.queries[id].retrieved_at }])),
    tables: manifest.tables, code_semantics: CODE_SEMANTICS, record_count: records.length,
  };
  // One record per line keeps diffs reviewable.
  return `${JSON.stringify(head, null, 1).replace(/\n}$/, "")},\n "records": [\n${records.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n ]\n}\n`;
}

// Integrity rules of the admitted layer (reported, never corrected).
export function integrity(doc) {
  const problems = [];
  const known = [];
  const idx = new Map(doc.records.map((r) => [r.id, r]));
  for (const r of doc.records) {
    const q = doc.queries[r.query_id];
    if (!q) { problems.push(`${r.id}: unknown query`); continue; }
    const y = Number(r.period);
    if (q.framework === "BPM6/BD4" && y < 2013) problems.push(`${r.id}: BPM6 record before 2013`);
    if (q.framework === "BPM5/BD3" && y > 2012) problems.push(`${r.id}: BPM5 record after 2012`);
    if (r.value === 0 && r.status !== "official" && r.status !== "official_flagged" && r.status !== "provisional") problems.push(`${r.id}: zero with status ${r.status}`);
    if (r.value !== null && ["confidential", "not_for_publication"].includes(r.status)) problems.push(`${r.id}: withheld cell carries a value`);
    if (!Object.values(GEOS).includes(r.country_slug)) problems.push(`${r.id}: country outside scope`);
    // directional identity, aggregates only
    if (["pos_aggregate", "flow_aggregate"].includes(r.query_id) && (r.stk_flow === "NI" || r.stk_flow === "NO") && r.value !== null) {
      const key = (stk) => r.id.replace(`:${r.stk_flow}:`, `:${stk}:`);
      const L = idx.get(key("LIAB"))?.value ?? null, A = idx.get(key("ASS"))?.value ?? null;
      if (L !== null && A !== null) {
        const expected = r.stk_flow === "NI" ? L - A : A - L;
        if (Math.abs(expected - r.value) > 1) known.push(`${r.id}: net ${r.value} vs ${expected}`);
      }
    }
  }
  return { problems, published_identity_exceptions: known };
}

async function main() {
  if (check) {
    if (!fs.existsSync(rel(STORE))) { console.log("eurostat-fdi: store not admitted yet; nothing to check"); return; }
    const manifest = JSON.parse(fs.readFileSync(rel(MANIFEST), "utf8"));
    for (const q of Object.values(manifest.queries)) if (sha(fs.readFileSync(rel(q.raw_file))) !== q.sha256) throw new Error(`raw hash mismatch: ${q.raw_file}`);
    const text = buildStore(manifest);
    if (fs.readFileSync(rel(STORE), "utf8") !== text) { console.error(`${STORE} differs from the offline rebuild`); process.exit(1); }
    const { problems, published_identity_exceptions } = integrity(JSON.parse(text));
    // The two published Serbia 2015 outward-flow inconsistencies are recorded in the admission proposal; any other is new.
    const allowed = published_identity_exceptions.filter((e) => /^flow_aggregate:RS:2015:/.test(e));
    if (problems.length || allowed.length !== published_identity_exceptions.length) { console.error([...problems, ...published_identity_exceptions.filter((e) => !allowed.includes(e))].slice(0, 20).join("\n")); process.exit(1); }
    console.log(JSON.stringify({ status: "pass", records: JSON.parse(text).record_count, raw_files: Object.keys(manifest.queries).length, published_identity_exceptions: allowed.length }));
    return;
  }
  let manifest;
  if (!offline) manifest = await fetchRaw(RAW, "Eurostat responses for the admitted descriptive FDI store; one request per query.");
  else if (fs.existsSync(rel(MANIFEST))) manifest = JSON.parse(fs.readFileSync(rel(MANIFEST), "utf8"));
  else manifest = seedManifest();
  // Provenance list in the shape the refresh plan reads (one entry per archived response).
  manifest.sources = Object.entries(manifest.queries).map(([id, q]) => ({ dataset: `${q.table}:${id}`, url: q.url, retrieved_at: q.retrieved_at,
    dataset_updated_at: manifest.tables[q.table]?.update_data ?? null, sha256: q.sha256, raw_file: q.raw_file }));
  write(MANIFEST, JSON.stringify(manifest, null, 1) + "\n");
  const text = buildStore(manifest);
  write(STORE, text);
  console.log(`eurostat-fdi: ${JSON.parse(text).record_count} records`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
