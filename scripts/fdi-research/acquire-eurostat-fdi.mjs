#!/usr/bin/env node
// FDI research layer, Work Package A (owner brief 2026-11-28): staged acquisition of official Eurostat FDI statistics
// for the ten Atlas countries. STAGED, NOT ADMITTED: writes only under docs/research-fdi/ (raw responses, a long-format
// staged store and a coverage matrix). Nothing under src/data/** or public/research-data/** is read for writing.
//
// Statistical frameworks are kept apart and never spliced:
//   bpm6   — bop_fdi6_pos / bop_fdi6_flow / bop_fdi6_ind, IMF BPM6 + OECD BD4, reference years 2013 onward
//   bmd3   — bop_fdi_pos_r2 / bop_fdi_flow_r2, BPM5 + OECD BD3, directional principle, 2008–2012 (NACE Rev. 2)
// Eurostat states that FDI series before and after reference year 2013 are not comparable (ESMS bop_fdi6, item 3.1/15.2).
//
// Presentations are recorded, not converted:
//   stk_flow ASS / LIAB → asset/liability principle (assets or liabilities of resident DIEs (fdi_item DI__*) or of
//                         resident direct investors (DO__*)); stk_flow NI / NO → directional principle (net inward /
//                         net outward). No total, net or ratio is computed here.
// Missing cells stay absent; confidential (C), not-for-publication (N) and "m" cells are kept as value null with their flag.
//
//   node scripts/fdi-research/acquire-eurostat-fdi.mjs            fetch (one request per query, ec.europa.eu only) + build
//   node scripts/fdi-research/acquire-eurostat-fdi.mjs --offline  rebuild from the archived raw responses
//   node scripts/fdi-research/acquire-eurostat-fdi.mjs --check    rebuild offline and fail if versioned outputs differ
// Versioned: docs/research-fdi/raw/* (responses + manifest) and docs/research-fdi/staged/fdi_coverage.csv.
// Derived, not versioned: .tmp-fdi/fdi_staged_observations.json (read by analyze-fdi.mjs, rebuilt on demand).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = "docs/research-fdi";
const RAW = `${OUT}/raw`;
const STAGED = `${OUT}/staged`;
// The full long-format store (~40k records) is derived and not versioned; it is rebuilt from the raw archive.
export const STORE_PATH = ".tmp-fdi/fdi_staged_observations.json";
const API = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data";
const SDMX = "https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/dataflow/ESTAT";
const UA = "central-europe-atlas-research (registered official query)";
const offline = process.argv.includes("--offline") || process.argv.includes("--check");
const check = process.argv.includes("--check");

export const GEOS = { AT: "austria", DE: "germany", PL: "poland", CZ: "czechia", SK: "slovakia", HU: "hungary", SI: "slovenia", HR: "croatia", RO: "romania", RS: "serbia" };
const PARTNERS = ["WRL_REST", "EU27_2020", "EXT_EU27_2020", "DE", "AT", "NL", "LU", "CY", "BE", "FR", "IT", "CH", "UK", "US", "CN_X_HK", "HK", "JP", "KR", "RU", "TR", "OFFSHO", "CZ", "HU", "PL", "SK", "SI", "HR", "RO", "RS"];
const NACE = ["FDI", "TOTAL", "A", "B", "C", "C10-C12", "C13_C14", "C16-C18", "C19-C22", "C20", "C21", "C22", "C24_C25", "C26", "C28", "C29_C30", "C29", "C_OTH", "D35", "E", "F", "G-U", "G", "H", "I", "J", "K", "K64", "K642", "L", "M", "M70", "N", "PRV_RE"];

// One Eurostat request per query. `framework` decides the layer; nothing is merged across frameworks.
export const QUERIES = [
  { id: "pos_aggregate", table: "bop_fdi6_pos", framework: "bpm6", measure: "position",
    params: { currency: ["MIO_EUR"], nace_r2: ["FDI"], partner: ["WRL_REST"], counterp: ["IMM"], entity: ["TOTAL", "SPE"], stk_flow: ["ASS", "LIAB", "NI", "NO"],
      fdi_item: ["DI__D__F", "DI__D__F5", "DI__D__FL", "DO__D__F", "DO__D__F5", "DO__D__FL"] } },
  { id: "pos_partner", table: "bop_fdi6_pos", framework: "bpm6", measure: "position",
    params: { currency: ["MIO_EUR"], nace_r2: ["FDI"], partner: PARTNERS, counterp: ["IMM", "ULT"], entity: ["TOTAL"], stk_flow: ["NI", "NO"], fdi_item: ["DI__D__F", "DO__D__F"] } },
  { id: "pos_activity", table: "bop_fdi6_pos", framework: "bpm6", measure: "position",
    params: { currency: ["MIO_EUR"], nace_r2: NACE, partner: ["WRL_REST"], counterp: ["IMM"], entity: ["TOTAL"], stk_flow: ["NI", "NO"], fdi_item: ["DI__D__F", "DO__D__F"] } },
  { id: "flow_aggregate", table: "bop_fdi6_flow", framework: "bpm6", measure: "flow",
    params: { currency: ["MIO_EUR"], nace_r2: ["FDI"], partner: ["WRL_REST"], entity: ["TOTAL", "SPE"], stk_flow: ["ASS", "LIAB", "NI", "NO"],
      fdi_item: ["DI__D__F", "DI__D__F5A", "DI__D__F5B", "DI__D__FL", "DO__D__F", "DO__D__F5A", "DO__D__F5B", "DO__D__FL"] } },
  { id: "flow_partner", table: "bop_fdi6_flow", framework: "bpm6", measure: "flow",
    params: { currency: ["MIO_EUR"], nace_r2: ["FDI"], partner: PARTNERS, entity: ["TOTAL"], stk_flow: ["NI", "NO"], fdi_item: ["DI__D__F", "DO__D__F"] } },
  { id: "flow_activity", table: "bop_fdi6_flow", framework: "bpm6", measure: "flow",
    params: { currency: ["MIO_EUR"], nace_r2: NACE, partner: ["WRL_REST"], entity: ["TOTAL"], stk_flow: ["NI", "NO"], fdi_item: ["DI__D__F", "DO__D__F"] } },
  { id: "indicators", table: "bop_fdi6_ind", framework: "bpm6", measure: "ratio",
    params: { partner: ["WRL_REST"], entity: ["TOTAL", "NSPE"], indic_bp: ["FGDP", "SGDP", "IPOS", "TIFDI"], fdi_item: ["DI__D__F", "DO__D__F", "NAP"] } },
  { id: "bmd3_pos", table: "bop_fdi_pos_r2", framework: "bmd3", measure: "position",
    params: { currency: ["MIO_EUR"], nace_r2: ["FDI"], partner: ["WORLD"], post: ["505", "506", "530", "555", "556", "580"] } },
  { id: "bmd3_flow", table: "bop_fdi_flow_r2", framework: "bmd3", measure: "flow",
    params: { currency: ["MIO_EUR"], nace_r2: ["FDI"], partner: ["WORLD"], stk_flow: ["NET"], post: ["505", "510", "525", "530", "555", "560", "575", "580"] } },
];
const TABLES = [...new Set(QUERIES.map((q) => q.table))];

export const queryUrl = (q) => {
  const p = new URLSearchParams({ format: "JSON", lang: "en" });
  for (const [k, vs] of Object.entries(q.params)) for (const v of vs) p.append(k, v);
  for (const g of Object.keys(GEOS)) p.append("geo", g);
  return `${API}/${q.table}?${p}`;
};
const dataflowUrl = (t) => `${SDMX}/${t.toUpperCase()}/latest`;

// ---- code semantics (from the dataflow code lists and the bop_fdi6 ESMS; recorded, never converted) ----
const ITEM = {
  DI__D__F: ["inward", "total"], DI__D__F5: ["inward", "equity"], DI__D__F5A: ["inward", "equity_excluding_reinvested_earnings"], DI__D__F5B: ["inward", "reinvested_earnings"], DI__D__FL: ["inward", "debt_instruments"],
  DO__D__F: ["outward", "total"], DO__D__F5: ["outward", "equity"], DO__D__F5A: ["outward", "equity_excluding_reinvested_earnings"], DO__D__F5B: ["outward", "reinvested_earnings"], DO__D__FL: ["outward", "debt_instruments"],
  NAP: [null, null],
};
const POST = { // BPM5 posts (bop_fdi_*_r2), directional principle
  505: ["outward", "total"], 506: ["outward", "equity_and_reinvested_earnings"], 510: ["outward", "equity"], 525: ["outward", "reinvested_earnings"], 530: ["outward", "other_capital"],
  555: ["inward", "total"], 556: ["inward", "equity_and_reinvested_earnings"], 560: ["inward", "equity"], 575: ["inward", "reinvested_earnings"], 580: ["inward", "other_capital"],
};
const PRESENTATION = { ASS: "asset_liability", LIAB: "asset_liability", NI: "directional", NO: "directional", NET: "directional" };
const SIDE = { ASS: "assets", LIAB: "liabilities", NI: "net_inward", NO: "net_outward", NET: "net" };
const COUNTERPART = { IMM: "immediate", ULT: "ultimate" };
const INDIC = { FGDP: "flows_pct_gdp", SGDP: "positions_pct_gdp", IPOS: "rate_of_return_income_over_positions_pct", TIFDI: "fdi_intensity_mean_in_out_flows_pct_gdp" };

const flagStatus = (flag) => {
  if (!flag) return "official";
  const f = flag.replace(/^\|/, "");
  if (flag.includes("|C") || f === "C") return "confidential";
  if (flag.includes("|N") || f === "N") return "not_for_publication";
  if (f.includes("m")) return "missing_cannot_exist";
  if (f.includes("p")) return "provisional";
  if (f.includes("e")) return "estimated";
  return "official_flagged";
};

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
    const value = doc.value?.[key] ?? null;
    const flag = doc.status?.[key] ?? null;
    cells.push({ dims, value, flag });
  }
  return cells;
}

const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const rel = (p) => path.join(root, p);
const ann = (xml, type) => (xml.match(new RegExp(`<c:AnnotationTitle>([^<]*)</c:AnnotationTitle>\\s*<c:AnnotationType>${type}</c:AnnotationType>`)) ?? [])[1] ?? null;

async function fetchText(url) {
  const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(180000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

export function buildRecords(manifest) {
  const records = [];
  for (const q of QUERIES) {
    const m = manifest.queries[q.id];
    const buf = fs.readFileSync(rel(m.raw_file));
    if (sha(buf) !== m.sha256) throw new Error(`raw hash mismatch: ${m.raw_file}`);
    const doc = JSON.parse(buf.toString("utf8"));
    for (const c of decode(doc)) {
      const d = c.dims;
      const country = GEOS[d.geo];
      if (!country) continue;
      const [direction, instrument] = q.framework === "bmd3" ? POST[d.post] : ITEM[d.fdi_item] ?? [null, null];
      const stk = d.stk_flow ?? null;
      const value = typeof c.value === "number" ? c.value : null;
      records.push({
        id: [q.id, d.geo, d.time, ...Object.entries(d).filter(([k]) => !["geo", "time", "freq", "currency"].includes(k)).map(([, v]) => v)].join(":"),
        layer: q.framework === "bpm6" ? (q.measure === "ratio" ? "bpm6_fdi_indicator" : "bpm6_fdi") : "bmd3_fdi_reference",
        framework: q.framework === "bpm6" ? "BPM6/BD4" : "BPM5/BD3",
        table: q.table, query_id: q.id, measure: q.measure,
        country_slug: country, geo: d.geo, period: d.time, frequency: "annual",
        presentation: q.measure === "ratio" ? "directional" : PRESENTATION[stk ?? "NET"],
        side: q.framework === "bmd3" ? "net" : q.measure === "ratio" ? null : SIDE[stk],
        direction, instrument,
        entity: d.entity ?? null, counterpart: d.counterp ? COUNTERPART[d.counterp] : q.framework === "bmd3" ? "immediate" : q.measure === "ratio" ? null : "immediate",
        nace_r2: d.nace_r2 ?? null, partner: d.partner,
        indicator: d.indic_bp ? INDIC[d.indic_bp] : null,
        unit: q.measure === "ratio" ? (d.indic_bp === "IPOS" ? "PC" : "PC_GDP") : "MIO_EUR",
        value, obs_flag: c.flag, status: value === null && !c.flag ? "empty" : flagStatus(c.flag),
        codes: { stk_flow: stk, fdi_item: d.fdi_item ?? null, post: d.post ?? null, indic_bp: d.indic_bp ?? null, counterp: d.counterp ?? null },
        provenance: { raw_file: m.raw_file, raw_sha256: m.sha256, dataset_updated_at: manifest.tables[q.table].update_data },
      });
    }
  }
  records.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return records;
}

// Coverage per country × series family: first/last period with a published value, count, withheld cells.
export function coverage(records) {
  const fam = (r) => r.layer === "bpm6_fdi_indicator" ? `${r.layer}|${r.indicator}|${r.direction ?? "NAP"}|${r.entity}`
    : `${r.layer}|${r.measure}|${r.presentation}|${r.side}|${r.direction}|${r.instrument}|${r.entity ?? "ALL"}|${r.counterpart}|${r.nace_r2}|${r.partner}`;
  const groups = new Map();
  for (const r of records) {
    const k = `${fam(r)}|${r.country_slug}`;
    if (!groups.has(k)) groups.set(k, { family: fam(r), country: r.country_slug, values: [], withheld: [], provisional: [] });
    const g = groups.get(k);
    if (r.value !== null) g.values.push(r.period);
    if (["confidential", "not_for_publication"].includes(r.status)) g.withheld.push(r.period);
    if (r.status === "provisional") g.provisional.push(r.period);
  }
  return [...groups.values()].map((g) => ({ family: g.family, country: g.country, first: g.values.sort()[0] ?? null, last: g.values.sort().at(-1) ?? null,
    published: g.values.length, withheld: g.withheld.sort(), provisional: g.provisional.sort() })).sort((a, b) => (a.family + a.country < b.family + b.country ? -1 : 1));
}

/** One request per dataflow and per query (ec.europa.eu only); writes the raw responses under rawDir and returns the manifest. */
export async function fetchRaw(rawDir, note = "Eurostat responses retrieved for the staged FDI research layer; one request per query. Not admitted.") {
  const manifest = { schema_version: "atlas-fdi-raw-manifest-v1", note, tables: {}, queries: {} };
  for (const t of TABLES) {
    const xml = (await fetchText(dataflowUrl(t))).toString("utf8");
    manifest.tables[t] = { dataflow_url: dataflowUrl(t), retrieved_at: new Date().toISOString(), dataflow_sha256: sha(Buffer.from(xml)),
      name: (xml.match(/<c:Name xml:lang="en">([^<]*)<\/c:Name>/) ?? [])[1] ?? null, created: ann(xml, "CREATED"), update_data: ann(xml, "UPDATE_DATA"),
      update_structure: ann(xml, "UPDATE_STRUCTURE"), oldest: ann(xml, "OBS_PERIOD_OVERALL_OLDEST"), latest: ann(xml, "OBS_PERIOD_OVERALL_LATEST"),
      doi: (xml.match(/10\.2908\/[A-Z0-9_]+/) ?? [])[0] ?? null };
  }
  for (const q of QUERIES) {
    const url = queryUrl(q);
    const buf = await fetchText(url);
    const raw = `${rawDir}/${q.id}.json`;
    write(raw, buf);
    const doc = JSON.parse(buf.toString("utf8"));
    manifest.queries[q.id] = { table: q.table, url, retrieved_at: new Date().toISOString(), raw_file: raw, sha256: sha(buf), bytes: buf.length, updated: doc.updated ?? null };
    console.log(`fetched ${q.id}: ${buf.length} bytes`);
  }
  return manifest;
}

export function write(p, content) {
  fs.mkdirSync(path.dirname(rel(p)), { recursive: true });
  fs.writeFileSync(rel(p), content);
}

async function main() {
  const manifestPath = `${RAW}/manifest.json`;
  let manifest;
  if (!offline) {
    manifest = await fetchRaw(RAW);
    write(manifestPath, JSON.stringify(manifest, null, 1) + "\n");
  } else {
    manifest = JSON.parse(fs.readFileSync(rel(manifestPath), "utf8"));
  }
  const records = buildRecords(manifest);
  const cov = coverage(records);
  const store = {
    schema_version: "atlas-fdi-staged-v1", status: "staged_not_admitted",
    boundary: "Descriptive research layer. Not an Atlas model input, not merged into observations.json, the annual history or the single-vintage layer. BPM6/BD4 (2013+) and BPM5/BD3 (2008–2012) records are separate layers and are never spliced.",
    missing_value_policy: "Empty cells are absent; confidential, not-for-publication and 'm' cells are kept with value null and their flag. Nothing is zero-filled or interpolated.",
    attribution: "Source: Eurostat (bop_fdi6_pos, bop_fdi6_flow, bop_fdi6_ind, bop_fdi_pos_r2, bop_fdi_flow_r2). Arrangement and labels are the Atlas's; Eurostat bears no responsibility for them.",
    tables: manifest.tables, record_count: records.length, records,
  };
  const csvCell = (v) => (v === null || v === undefined ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const covCsv = [["family", "country", "first", "last", "published", "withheld_periods", "provisional_periods"],
    ...cov.map((c) => [c.family, c.country, c.first, c.last, c.published, c.withheld.join(" "), c.provisional.join(" ")])].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
  const outputs = { [`${STAGED}/fdi_coverage.csv`]: covCsv };
  if (check) {
    const stale = Object.entries(outputs).filter(([p, c]) => !fs.existsSync(rel(p)) || fs.readFileSync(rel(p), "utf8") !== c).map(([p]) => p);
    if (stale.length) { console.error(`stale staged outputs: ${stale.join(", ")}`); process.exit(1); }
    console.log(`fdi staged layer reproducible: ${records.length} records from ${QUERIES.length} archived responses`);
    write(STORE_PATH, JSON.stringify(store) + "\n");
    return;
  }
  for (const [p, c] of Object.entries(outputs)) write(p, c);
  write(STORE_PATH, JSON.stringify(store) + "\n");
  console.log(`staged ${records.length} records; ${cov.length} coverage rows`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
