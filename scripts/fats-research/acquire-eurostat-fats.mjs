#!/usr/bin/env node
// Inward FATS research layer (owner brief 2026-11-30, backlog FDI-5): staged acquisition of official Eurostat statistics
// on foreign-controlled enterprises and the matching enterprise totals, for the ten Atlas countries.
// STAGED, NOT ADMITTED: writes only under docs/research-fats/ (raw responses + manifest) and the gitignored .tmp-fats/.
// Nothing under src/data/** or public/research-data/** is written.
//
// Statistical frameworks are separate layers and are never spliced (Eurostat metadata fats_sims, items 3.8 and 15.2):
//   ifats_ebs     fats_activ, fats_ctrl     EBS Regulation (EU) 2019/2152 + Implementing Regulation (EU) 2020/1197, Table 14;
//                                           reference years 2021+; market producers of NACE Rev. 2 B–N, P–R, S95, S96
//   ifats_fats    fats_g1a_08, fats_g1b_08  FATS Regulation (EC) No 716/2007; 2008–2020; NACE Rev. 2; business economy
//                                           total B-N_S95_X_K (financial activities outside the total)
//   ifats_pre2008 fats_g1a_03               2003–2007, NACE Rev. 1.1 (reference layer only)
//   egi_ratio     egi_em1, egi_va1          Eurostat-published shares of foreign-controlled enterprises (B-N_S95_X_K)
//   sbs_ebs       sbs_ovw_act               SBS under EBS, 2021+ (cross-check of the FATS 'WORLD' totals only)
//   sbs_hist      sbs_na_sca_r2             SBS 2005–2020 (cross-check of the FATS 'WORLD' totals only)
// Control is ultimate control (UCI, > 50 % of voting power), not FDI ownership and not the immediate investor.
// Missing cells stay absent; flagged cells (confidential 'c', etc.) are kept with value null and their flag.
//
//   node scripts/fats-research/acquire-eurostat-fats.mjs            fetch (one request per query, ec.europa.eu only) + build
//   node scripts/fats-research/acquire-eurostat-fats.mjs --offline  rebuild from the archived raw responses
//   node scripts/fats-research/acquire-eurostat-fats.mjs --check    rebuild offline; fail if hashes or versioned outputs differ
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = "docs/research-fats";
export const RAW = `${OUT}/raw`;
export const STORE_PATH = ".tmp-fats/fats_staged_observations.json";
const API = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data";
const SDMX = "https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/dataflow/ESTAT";
const CONSTRAINT = "https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/contentconstraint/ESTAT";
const UA = "central-europe-atlas-research (registered official query)";
const offline = process.argv.includes("--offline") || process.argv.includes("--check");
const check = process.argv.includes("--check");

export const GEOS = { DE: "germany", AT: "austria", PL: "poland", CZ: "czechia", SK: "slovakia", HU: "hungary", SI: "slovenia", HR: "croatia", RO: "romania", RS: "serbia" };

// Controlling economies requested by country (fats_activ / fats_g1a_08 carry about 40 single economies; fats_ctrl and
// fats_g1b_08 carry the full partner list for the business-economy total only).
const CTRL_COUNTRIES = ["DE", "AT", "NL", "LU", "BE", "FR", "IT", "ES", "IE", "SE", "DK", "FI", "CY", "MT", "CZ", "HU", "PL", "SK", "SI", "HR", "RO", "BG",
  "CH", "NO", "UK", "TR", "RU", "US", "CA", "CN_X_HK", "HK", "JP", "IL", "AU"];
const EBS_CTRL_AGG = ["WORLD", "DOM", "WRL_REST", "INT_EU27_2020", "EXT_EU27_2020", "EXT_EU_NAL", "ESC_UCI", "OFFSHO"];
const FATS_CTRL_AGG = ["WORLD", "CONTROL", "WRL_X_REP", "INT_EU27_2020", "INT_EU28", "INT_EU27_2007", "EXT_EU27_2020", "EXT_EU28", "EXT_EU27_2007", "EXT_EU_NAL", "EXT_EU27_2007_NAL", "ESC_UCI", "OFFSHO"];
const EBS_NACE = ["B-S_X_O_S94", "B", "C", "C10-C12", "C13-C15", "C16-C18", "C19", "C20", "C21", "C22_C23", "C24_C25", "C26", "C27", "C28", "C29_C30", "C31_C32", "C33",
  "D", "E", "F", "G-S_X_O_S94", "G", "H", "H49", "H50", "H51", "H52_H53", "I", "J", "J58", "J59_J60", "J61", "J62_J63", "K", "L", "M", "M69-M71", "M72", "M73-M75",
  "N", "N77", "N78-N82", "P", "Q", "Q86", "Q87_Q88", "R", "S95_S96"];
const FATS_NACE = ["B-N_S95_X_K", "B", "C", "C10", "C11", "C12", "C13", "C14", "C15", "C16", "C17", "C18", "C19", "C20", "C21", "C22", "C23", "C24", "C25", "C26", "C27",
  "C28", "C29", "C30", "C31", "C32", "C33", "D", "E", "F", "G", "G45", "G46", "G47", "H", "I", "J", "J62", "K", "K64", "L", "M", "M70", "M72", "N", "S95"];
const EBS_NACE_CTRL = ["B-S_X_O_S94", "C", "C20", "C26", "C27", "C28", "C29_C30", "G-S_X_O_S94", "J", "K"];
const FATS_NACE_CTRL = ["B-N_S95_X_K", "C", "C20", "C26", "C27", "C28", "C29", "C30", "G", "J", "K"];
const EBS_VARS = ["ENT_NR", "EMP_NR", "AV_MEUR", "NETTUR_MEUR", "VAL_OUT_MEUR", "EXPN_SAL_BEN_MEUR", "GRSINV_TNCA_MEUR", "PUR_MEUR", "LABPRY_TEUR"];
const FATS_VARS = ["V11110", "V16110", "V16130", "V12150", "V12110", "V12120", "V13310", "V15110", "V91110"];
// fats_activ groupings that sbs_ovw_act does not publish (content constraint 2026-11-30); never rebuilt by summation.
const SBS_EBS_ABSENT = ["C10-C12", "C13-C15", "C16-C18", "C22_C23", "C24_C25", "C29_C30", "C31_C32", "H52_H53", "J59_J60", "J62_J63", "M69-M71", "M73-M75", "N78-N82", "Q87_Q88", "S95_S96"];
const CORE_EBS = ["ENT_NR", "EMP_NR", "AV_MEUR", "NETTUR_MEUR"];
const CORE_FATS = ["V11110", "V16110", "V12150", "V12110"];

// One Eurostat request per query. `layer` decides the framework; nothing is merged across layers.
export const QUERIES = [
  { id: "activ_aggregate", table: "fats_activ", layer: "ifats_ebs", params: { nace_r2: EBS_NACE, indic_sbs: EBS_VARS, c_ctrl: EBS_CTRL_AGG } },
  { id: "activ_controlling", table: "fats_activ", layer: "ifats_ebs", params: { nace_r2: EBS_NACE_CTRL, indic_sbs: CORE_EBS, c_ctrl: CTRL_COUNTRIES } },
  { id: "ctrl_detail", table: "fats_ctrl", layer: "ifats_ebs", params: { nace_r2: ["B-S_X_O_S94"], indic_sbs: CORE_EBS } },
  // fats_g1a_08 is split because the API refuses larger selections (HTTP 413).
  { id: "g1a08_totals_a", table: "fats_g1a_08", layer: "ifats_fats", params: { nace_r2: FATS_NACE.slice(0, 23), indic_sb: FATS_VARS, c_ctrl: ["WORLD", "CONTROL", "WRL_X_REP"] } },
  { id: "g1a08_totals_b", table: "fats_g1a_08", layer: "ifats_fats", params: { nace_r2: FATS_NACE.slice(23), indic_sb: FATS_VARS, c_ctrl: ["WORLD", "CONTROL", "WRL_X_REP"] } },
  { id: "g1a08_groups", table: "fats_g1a_08", layer: "ifats_fats", params: { nace_r2: ["B-N_S95_X_K", "C", "K"], indic_sb: CORE_FATS, c_ctrl: FATS_CTRL_AGG.slice(3) } },
  { id: "g1a08_controlling_a", table: "fats_g1a_08", layer: "ifats_fats", params: { nace_r2: FATS_NACE_CTRL.slice(0, 6), indic_sb: CORE_FATS, c_ctrl: CTRL_COUNTRIES } },
  { id: "g1a08_controlling_b", table: "fats_g1a_08", layer: "ifats_fats", params: { nace_r2: FATS_NACE_CTRL.slice(6), indic_sb: CORE_FATS, c_ctrl: CTRL_COUNTRIES } },
  { id: "g1b08_detail", table: "fats_g1b_08", layer: "ifats_fats", params: { nace_r2: ["B-N_S95_X_K"], indic_sb: CORE_FATS } },
  { id: "g1a03_aggregate", table: "fats_g1a_03", layer: "ifats_pre2008",
    params: { nace_r1: ["C-K_X_J", "C", "D", "DA", "DB", "DG", "DK", "DL", "DM", "E", "F", "G", "H", "I", "J", "K"], indic_sb: CORE_FATS,
      c_ctrl: ["WORLD", "CONTROL", "WRL_X_REP", "INT_EU27_2007", "INT_EU25", "EXT_EU27_2007", "EXT_EU25", "DE", "AT", "NL", "LU", "FR", "IT", "CH", "UK", "US", "JP"] } },
  { id: "egi_employment", table: "egi_em1", layer: "egi_ratio", params: {} },
  { id: "egi_value_added", table: "egi_va1", layer: "egi_ratio", params: {} },
  { id: "sbs_ebs_totals", table: "sbs_ovw_act", layer: "sbs_ebs",
    params: { nace_r2: EBS_NACE.filter((n) => !SBS_EBS_ABSENT.includes(n)), indic_sbs: EBS_VARS.filter((v) => v !== "LABPRY_TEUR") } },
  { id: "sbs_hist_totals", table: "sbs_na_sca_r2", layer: "sbs_hist",
    params: { nace_r2: FATS_NACE.filter((n) => !["K", "K64"].includes(n)), indic_sb: FATS_VARS.filter((v) => v !== "V91110") } },
];
const TABLES = [...new Set(QUERIES.map((q) => q.table))];

export const LAYERS = {
  ifats_ebs: { framework: "EBS Regulation (EU) 2019/2152; Implementing Regulation (EU) 2020/1197, Table 14", years: "2021+", classification: "NACE Rev. 2",
    population: "market producers of NACE Rev. 2 sections B–N, P–R and divisions S95, S96 (total code B-S_X_O_S94)", unit: "enterprise (Council Regulation (EEC) No 696/93)" },
  ifats_fats: { framework: "FATS Regulation (EC) No 716/2007", years: "2008–2020", classification: "NACE Rev. 2",
    population: "business economy B–N and S95 excluding K (total code B-N_S95_X_K); K reported separately", unit: "enterprise (Council Regulation (EEC) No 696/93)" },
  ifats_pre2008: { framework: "pre-regulation FATS data collection", years: "2003–2007", classification: "NACE Rev. 1.1",
    population: "sections C–K excluding J (total code C-K_X_J)", unit: "enterprise" },
  egi_ratio: { framework: "Eurostat economic globalisation indicators derived from inward FATS and SBS", years: "2008–2023 as published",
    classification: "NACE Rev. 2", population: "B-N_S95_X_K as labelled in the dataflow", unit: "percentage of the business-economy total" },
  sbs_ebs: { framework: "SBS under EBS Regulation (EU) 2019/2152", years: "2021+", classification: "NACE Rev. 2", population: "market producers, as in sbs_ovw_act", unit: "enterprise" },
  sbs_hist: { framework: "SBS Regulation (EC) No 295/2008 (historical)", years: "2005–2020", classification: "NACE Rev. 2", population: "as in sbs_na_sca_r2", unit: "enterprise" },
};

// Indicator concepts. Codes differ by framework; the concept key is a reading aid, not a claim of identical definitions.
export const INDICATOR = {
  ENT_NR: ["enterprises", "NR"], V11110: ["enterprises", "NR"],
  EMP_NR: ["persons_employed", "NR"], V16110: ["persons_employed", "NR"], V16130: ["employees", "NR"],
  AV_MEUR: ["value_added", "MIO_EUR"], V12150: ["value_added", "MIO_EUR"],
  NETTUR_MEUR: ["turnover", "MIO_EUR"], V12110: ["turnover", "MIO_EUR"],
  VAL_OUT_MEUR: ["output_value", "MIO_EUR"], V12120: ["output_value", "MIO_EUR"],
  EXPN_SAL_BEN_MEUR: ["personnel_costs", "MIO_EUR"], V13310: ["personnel_costs", "MIO_EUR"],
  GRSINV_TNCA_MEUR: ["gross_investment_tangible", "MIO_EUR"], V15110: ["gross_investment_tangible", "MIO_EUR"],
  PUR_MEUR: ["purchases", "MIO_EUR"], LABPRY_TEUR: ["apparent_labour_productivity", "THS_EUR"], V91110: ["apparent_labour_productivity", "THS_EUR"],
  EMP_PC: ["persons_employed_share_foreign_controlled", "PC"], EMP_PCH_PRE: ["persons_employed_foreign_controlled_change", "PCH_PRE"],
  AV_PC: ["value_added_share_foreign_controlled", "PC"], AV_PCH_PRE: ["value_added_foreign_controlled_change", "PCH_PRE"],
};
// Control groups. WRL_REST is labelled "Rest of the world" by Eurostat; in fats_activ and fats_ctrl it equals WORLD − DOM in
// every published triple (analyze-fats.mjs re-checks this), i.e. the foreign-controlled total. Single economies are recorded with their ISO code; the label is Eurostat's.
export const CONTROL = {
  WORLD: "all_enterprises", DOM: "domestic_controlled", CONTROL: "domestic_controlled", WRL_REST: "foreign_controlled", WRL_X_REP: "foreign_controlled",
  INT_EU27_2020: "intra_eu27_2020", INT_EU28: "intra_eu28", INT_EU27_2007: "intra_eu27_2007", INT_EU25: "intra_eu25",
  EXT_EU27_2020: "extra_eu27_2020", EXT_EU28: "extra_eu28", EXT_EU27_2007: "extra_eu27_2007", EXT_EU25: "extra_eu25",
  EXT_EU_NAL: "extra_eu_not_allocated", EXT_EU27_2007_NAL: "extra_eu27_2007_not_allocated", ESC_UCI: "equally_shared_control", OFFSHO: "offshore_centres", EUR: "continent_europe", AFR: "continent_africa", AME: "continent_america", ASI: "continent_asia", OCE_PLR: "continent_oceania_polar",
};

// Eurostat observation flags (JSON-stat 'status'): recorded verbatim; withheld or missing flags imply value null.
export const flagStatus = (flag, value) => {
  if (!flag) return value === null ? "empty" : "published";
  const f = String(flag).toLowerCase();
  if (f.includes("c")) return "confidential";
  if (f.includes("n") && value === null) return "not_for_publication";
  if (f.includes("z")) return "not_applicable";
  if (value === null) return "unavailable_flagged";
  if (f.includes("p")) return "provisional";
  if (f.includes("r")) return "revised";
  if (f.includes("e") || f.includes("s")) return "estimated";
  if (f.includes("u")) return "low_reliability";
  if (f.includes("b")) return "break_in_series";
  if (f.includes("d")) return "definition_differs";
  return "published_flagged";
};

export const queryUrl = (q) => {
  const p = new URLSearchParams({ format: "JSON", lang: "en" });
  for (const [k, vs] of Object.entries(q.params)) for (const v of vs) p.append(k, v);
  for (const g of Object.keys(GEOS)) p.append("geo", g);
  return `${API}/${q.table}?${p}`;
};
const dataflowUrl = (t) => `${SDMX}/${t.toUpperCase()}/latest`;

/** Decode a Eurostat JSON-stat 2.0 response into cells {dims, value|null, flag|null}; empty cells are omitted. */
export function decode(doc) {
  const ids = doc.id;
  const size = doc.size;
  const cats = ids.map((d) => Object.entries(doc.dimension[d].category.index).sort((a, b) => a[1] - b[1]).map(([k]) => k));
  const strides = size.map((_, i) => size.slice(i + 1).reduce((a, b) => a * b, 1));
  const keys = new Set([...Object.keys(doc.value ?? {}), ...Object.keys(doc.status ?? {})]);
  const cells = [];
  for (const key of [...keys].map(Number).sort((a, b) => a - b)) {
    const dims = {};
    let rem = key;
    ids.forEach((d, i) => { dims[d] = cats[i][Math.floor(rem / strides[i])]; rem %= strides[i]; });
    cells.push({ dims, value: doc.value?.[key] ?? null, flag: doc.status?.[key] ?? null });
  }
  return cells;
}

/** geo and period lists of an SDMX content constraint (other dimensions are counted only). */
export function parseConstraint(xml) {
  const kv = {};
  for (const m of xml.matchAll(/<c:KeyValue id="([^"]+)">([\s\S]*?)<\/c:KeyValue>/g)) kv[m[1]] = [...m[2].matchAll(/<c:Value>([^<]*)<\/c:Value>/g)].map((v) => v[1]);
  return { geo: kv.geo ?? [], periods: kv.TIME_PERIOD ?? [], dimension_sizes: Object.fromEntries(Object.entries(kv).map(([k, v]) => [k, v.length])) };
}

export const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const rel = (p) => path.join(root, p);
const ann = (xml, type) => (xml.match(new RegExp(`<c:AnnotationTitle>([^<]*)</c:AnnotationTitle>\\s*<c:AnnotationType>${type}</c:AnnotationType>`)) ?? [])[1] ?? null;

async function fetchBuf(url) {
  const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(300000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

export function buildRecords(manifest, queries = QUERIES) {
  const records = [];
  const seen = new Set();
  for (const q of queries) {
    const m = manifest.queries[q.id];
    const buf = fs.readFileSync(rel(m.raw_file));
    if (sha(buf) !== m.sha256) throw new Error(`raw hash mismatch: ${m.raw_file}`);
    const doc = JSON.parse(buf.toString("utf8"));
    for (const c of decode(doc)) {
      const d = c.dims;
      const country = GEOS[d.geo];
      if (!country) continue;
      const indic = d.indic_sbs ?? d.indic_sb;
      const nace = d.nace_r2 ?? d.nace_r1;
      const ctrl = d.c_ctrl ?? null;
      const value = typeof c.value === "number" ? c.value : null;
      const id = [q.id, d.geo, d.time, nace, indic, ctrl ?? "NA"].join(":");
      if (seen.has(id)) throw new Error(`duplicate observation id ${id}`);
      seen.add(id);
      const [concept, unit] = INDICATOR[indic] ?? [null, null];
      records.push({
        id, query_id: q.id, table: q.table, layer: q.layer, country_slug: country, geo: d.geo, period: d.time,
        classification: d.nace_r1 ? "NACE_R1_1" : "NACE_R2", nace, indicator_code: indic, concept, unit,
        c_ctrl: ctrl, control_group: ctrl === null ? null : CONTROL[ctrl] ?? "single_economy",
        value, obs_flag: c.flag, status: flagStatus(c.flag, value),
      });
    }
  }
  records.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return records;
}

/** One request per dataflow and per query (ec.europa.eu only); writes the raw responses and returns the manifest. */
export async function fetchRaw(rawDir, note) {
  const manifest = { schema_version: "atlas-fats-raw-manifest-v1", note, tables: {}, constraints: {}, queries: {} };
  for (const t of TABLES) {
    const buf = await fetchBuf(dataflowUrl(t));
    const xml = buf.toString("utf8");
    const file = `${rawDir}/dataflow_${t}.xml`;
    write(file, buf);
    manifest.tables[t] = { dataflow_url: dataflowUrl(t), retrieved_at: new Date().toISOString(), dataflow_file: file, dataflow_sha256: sha(buf),
      name: (xml.match(/<c:Name xml:lang="en">([^<]*)<\/c:Name>/) ?? [])[1] ?? null, update_data: ann(xml, "UPDATE_DATA"),
      update_structure: ann(xml, "UPDATE_STRUCTURE"), oldest: ann(xml, "OBS_PERIOD_OVERALL_OLDEST"), latest: ann(xml, "OBS_PERIOD_OVERALL_LATEST"),
      doi: (xml.match(/10\.2908\/[A-Z0-9_]+/) ?? [])[0] ?? null };
    // Content constraint: the codes (geo, NACE, variables, periods) the dataset actually holds.
    const cbuf = await fetchBuf(`${CONSTRAINT}/${t.toUpperCase()}`);
    const cfile = `${rawDir}/constraint_${t}.xml`;
    write(cfile, cbuf);
    manifest.constraints[t] = { url: `${CONSTRAINT}/${t.toUpperCase()}`, retrieved_at: new Date().toISOString(), file: cfile, sha256: sha(cbuf), ...parseConstraint(cbuf.toString("utf8")) };
  }
  for (const q of QUERIES) {
    const url = queryUrl(q);
    const buf = await fetchBuf(url);
    const raw = `${rawDir}/${q.id}.json`;
    write(raw, buf);
    const doc = JSON.parse(buf.toString("utf8"));
    manifest.queries[q.id] = { table: q.table, layer: q.layer, url, retrieved_at: new Date().toISOString(), raw_file: raw, sha256: sha(buf), bytes: buf.length,
      updated: doc.updated ?? null, warnings: doc.warning ?? doc.extension?.status ?? null };
    console.log(`fetched ${q.id}: ${buf.length} bytes`);
  }
  return manifest;
}

export function write(p, content) {
  fs.mkdirSync(path.dirname(rel(p)), { recursive: true });
  fs.writeFileSync(rel(p), content);
}

export function loadManifest() {
  return JSON.parse(fs.readFileSync(rel(`${RAW}/manifest.json`), "utf8"));
}

async function main() {
  let manifest;
  if (!offline) {
    manifest = await fetchRaw(RAW, "Eurostat responses retrieved for the staged inward FATS research layer; one request per query. Not admitted.");
    write(`${RAW}/manifest.json`, JSON.stringify(manifest, null, 1) + "\n");
  } else {
    manifest = loadManifest();
    for (const t of Object.values(manifest.tables)) if (sha(fs.readFileSync(rel(t.dataflow_file))) !== t.dataflow_sha256) throw new Error(`dataflow hash mismatch: ${t.dataflow_file}`);
    for (const c of Object.values(manifest.constraints)) if (sha(fs.readFileSync(rel(c.file))) !== c.sha256) throw new Error(`constraint hash mismatch: ${c.file}`);
  }
  const records = buildRecords(manifest);
  const store = {
    schema_version: "atlas-fats-staged-v1", status: "staged_not_admitted",
    boundary: "Descriptive research layer on foreign-controlled enterprises (inward FATS). Not an Atlas model input; separate from the admitted FDI store, observations.json and every history store. Framework layers are never spliced.",
    missing_value_policy: "Empty cells are absent. Flagged cells without a value (confidential 'c', not applicable 'z', other) keep value null and their flag. Nothing is zero-filled, interpolated or derived as a residual.",
    attribution: "Source: Eurostat (fats_activ, fats_ctrl, fats_g1a_08, fats_g1b_08, fats_g1a_03, egi_em1, egi_va1, sbs_ovw_act, sbs_na_sca_r2). Arrangement and labels are the Atlas's; Eurostat bears no responsibility for them.",
    layers: LAYERS, tables: manifest.tables, queries: Object.fromEntries(Object.entries(manifest.queries).map(([k, v]) => [k, { table: v.table, layer: v.layer, url: v.url, raw_sha256: v.sha256, retrieved_at: v.retrieved_at }])),
    record_count: records.length, records,
  };
  write(STORE_PATH, JSON.stringify(store) + "\n");
  console.log(`fats staged layer: ${records.length} records from ${QUERIES.length} archived responses${check ? " (hashes verified)" : ""}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
