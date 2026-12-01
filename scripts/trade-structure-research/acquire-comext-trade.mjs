#!/usr/bin/env node
// Product-level merchandise trade research layer (owner brief 2026-12-01): staged acquisition of official Eurostat
// Comext statistics for the ten Atlas reporters. STAGED, NOT ADMITTED: writes only docs/research-trade-structure/raw/
// (gzip-archived responses + manifest) and the gitignored .tmp-trade/. Nothing under src/data/** or
// public/research-data/** is written; the admitted TOTAL-goods Comtrade network is not touched or refreshed.
//
// Source layers (separate; never spliced or summed across datasets):
//   comext_hs     DS-059341  International trade of EU and non-EU countries since 2002 by HS2-4-6 (CN-based product codes
//                            as valid in each reference year; HS edition changes in 2007, 2012, 2017, 2022)
//   comext_cpa    DS-059366  same reporters, products by CPA 2.2 (Eurostat's product-by-activity conversion)
//   comext_bec4   DS-059328  same reporters, products by BEC Rev. 4 end-use category (EU-published BEC-IND codes)
//   sors_national 1701IND01  SORS national totals (general trade system), reference only: Serbia transmits the special
//                            trade system to Eurostat (Eurostat ext_go_detail_esms_rs, item 3.4)
// Reporter = the country compiling the statistics. Partner = last known destination (exports), origin (extra-EU imports),
// consignment (intra-EU imports) per Eurostat ext_go_detail_sims. Exports FOB-type, imports CIF-type, statistical value.
// Comext publishes no observation flags: confidential trade is moved by the reporter to 'not elsewhere specified' codes
// (HS 'XX' / chapter 99, CPA 'XX..', BEC 'XXX'); absent cells mean no recorded or no disseminated trade and stay absent.
//
//   node scripts/trade-structure-research/acquire-comext-trade.mjs            fetch (ec.europa.eu, opendata.stat.gov.rs) + build
//   node scripts/trade-structure-research/acquire-comext-trade.mjs --offline  rebuild from the archived raw responses
//   node scripts/trade-structure-research/acquire-comext-trade.mjs --check    rebuild offline; fail on any hash difference
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const OUT = "docs/research-trade-structure";
export const RAW = `${OUT}/raw`;
export const STORE_PATH = ".tmp-trade/trade_staged_observations.json";
const API = "https://ec.europa.eu/eurostat/api/comext/dissemination/statistics/1.0/data";
const SDMX = "https://ec.europa.eu/eurostat/api/comext/dissemination/sdmx/2.1/dataflow/ESTAT";
const SORS = "https://opendata.stat.gov.rs/data/WcfJsonRestService.Service1.svc/dataset";
const UA = "central-europe-atlas-research (registered official query)";
const offline = process.argv.includes("--offline") || process.argv.includes("--check");
const check = process.argv.includes("--check");

// Comext geonomenclature: Serbia is XS (not RS); Greece is GR.
export const REPORTERS = { DE: "germany", AT: "austria", PL: "poland", CZ: "czechia", SK: "slovakia", HU: "hungary", SI: "slovenia", HR: "croatia", RO: "romania", XS: "serbia" };
export const EU27 = ["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK"];
export const PARTNER_AGGREGATES = { WORLD: "world", INT_EU27_2020: "intra_eu27_2020", EXT_EU27_2020: "extra_eu27_2020" };
export const PRIORITY_PARTNERS = ["DE", "AT", "FR", "IT", "NL", "US", "CN", "KR", "JP"];
export const REGIONAL_PARTNERS = ["PL", "CZ", "SK", "HU", "SI", "HR", "RO", "XS"];
export const CONTEXT_PARTNERS = ["GB", "CH", "TR", "RU", "HK", "TW"];
const BILATERAL_PARTNERS = [...Object.keys(PARTNER_AGGREGATES), ...PRIORITY_PARTNERS, ...REGIONAL_PARTNERS, ...CONTEXT_PARTNERS];
const STRATEGIC_PARTNERS = [...Object.keys(PARTNER_AGGREGATES), ...PRIORITY_PARTNERS, "RU", "TW"];

// Reviewed strategic HS headings / subheadings (exact codes; scope and limits in classification_inventory.json).
export const STRATEGIC_CODES = [
  "8703", "870380", "8704", "8708", "8407", "8408",
  "8507", "850760", "850780", "850790",
  "8501", "8504", "8536", "8537", "8544",
  "8471", "8473", "8517", "8528", "8541", "8542",
  "8411", "8413", "8414", "8429", "8481", "8483",
  "3002", "3004", "3901",
  "7208", "7403", "7601",
  "2701", "2709", "2710", "2711", "2716",
];
export const HS_CHAPTERS = [...Array.from({ length: 97 }, (_, i) => String(i + 1).padStart(2, "0")).filter((c) => c !== "77"), "99"];

const DATASETS = {
  "DS-059341": { layer: "comext_hs", classification: "HS2-4-6 (CN-based, year-specific)", name: "International trade of EU and non-EU countries since 2002 by HS2-4-6" },
  "DS-059366": { layer: "comext_cpa", classification: "CPA 2.2", name: "International trade of EU and non-EU countries since 2002 by CPA 2.2" },
  "DS-059328": { layer: "comext_bec4", classification: "BEC Rev. 4 (BEC-IND)", name: "EU trade since 2002 by BEC/rev.4" },
};

/** CPA codes acquired: every division, the three-digit groups of the manufacturing divisions used in the FATS bridge,
 *  the not-elsewhere-specified codes and TOTAL. Derived from the archived codelist so the selection is a rule. */
export function cpaSelection(codes) {
  const groups = ["20", "21", "22", "24", "25", "26", "27", "28", "29", "30"];
  return codes.filter((c) => c === "TOTAL" || /^X+$/.test(c) || /^\d\d$/.test(c) || (/^\d\d[\dX]$/.test(c) && groups.includes(c.slice(0, 2))));
}

const reporterHalves = [["DE", "AT", "PL", "CZ", "SK"], ["HU", "SI", "HR", "RO", "XS"]];
export function queryList(cpaCodes) {
  const q = [];
  for (const r of Object.keys(REPORTERS)) {
    q.push({ id: `hs2_bilateral_${r}`, dataset: "DS-059341", purpose: "hs2_structure_and_bilateral",
      params: { freq: ["A"], reporter: [r], partner: BILATERAL_PARTNERS.filter((p) => p !== r), product: [...HS_CHAPTERS, "TOTAL"], flow: ["1", "2"], indicators: ["VALUE_EUR"] } });
  }
  reporterHalves.forEach((half, i) => {
    for (const flow of ["1", "2"]) {
      q.push({ id: `strategic_${flow === "1" ? "imports" : "exports"}_${i + 1}`, dataset: "DS-059341", purpose: "strategic_products",
        params: { freq: ["A"], reporter: half, partner: STRATEGIC_PARTNERS, product: [...STRATEGIC_CODES, "TOTAL"], flow: [flow], indicators: ["VALUE_EUR", "QUANTITY_KG"] } });
    }
  });
  q.push({ id: "hs2_eu27_reference", dataset: "DS-059341", purpose: "eu_reference_denominators",
    params: { freq: ["A"], reporter: EU27, partner: ["WORLD"], product: [...HS_CHAPTERS, "TOTAL"], flow: ["2"], indicators: ["VALUE_EUR"] } });
  q.push({ id: "cpa_structure", dataset: "DS-059366", purpose: "cpa_product_by_activity",
    params: { freq: ["A"], reporter: Object.keys(REPORTERS), partner: ["WORLD", "INT_EU27_2020", "EXT_EU27_2020", "DE", "CN", "US"], product: cpaCodes, flow: ["1", "2"], indicators: ["VALUE_EUR"] } });
  q.push({ id: "bec4_enduse", dataset: "DS-059328", purpose: "bec_rev4_end_use",
    params: { freq: ["A"], reporter: Object.keys(REPORTERS), partner: ["WORLD", "INT_EU27_2020", "EXT_EU27_2020", "DE", "CN", "US"], product: [], flow: ["1", "2"], indicators: ["VALUE_EUR"] } });
  return q;
}

export const queryUrl = (q) => {
  const p = new URLSearchParams({ lang: "en" });
  for (const [k, vs] of Object.entries(q.params)) for (const v of vs) p.append(k, v);
  return `${API}/${q.dataset}?${p}`;
};
const dsdUrl = (d) => `${SDMX}/${d}/latest?references=descendants&detail=referencepartial`;
const SORS_QUERY = { id: "sors_external_trade_totals", url: `${SORS}/1701IND01/3/json` };

export const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const rel = (p) => path.join(root, p);
const gz = (buf) => zlib.gzipSync(buf, { level: 9 });
export const readRaw = (file) => zlib.gunzipSync(fs.readFileSync(rel(file)));

async function fetchBuf(url) {
  const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(300000) });
  const buf = Buffer.from(await res.arrayBuffer());
  if (!res.ok) throw new Error(`${res.status} ${url} ${buf.toString("utf8").slice(0, 200)}`);
  return buf;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Codelists of an archived SDMX structure: {codelistId: [[code, englishName], ...]}. */
export function parseCodelists(xml) {
  const out = {};
  for (const m of xml.matchAll(/<s:Codelist[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/s:Codelist>/g)) {
    out[m[1]] = [...m[2].matchAll(/<s:Code id="([^"]+)"[^>]*>[\s\S]*?<c:Name xml:lang="en">([^<]*)<\/c:Name>/g)].map((c) => [c[1], c[2]]);
  }
  return out;
}
const annotation = (xml, type) => (xml.match(new RegExp(`<c:AnnotationTitle>([^<]*)</c:AnnotationTitle>\\s*<c:AnnotationType>${type}</c:AnnotationType>`)) ?? [])[1] ?? null;

/** Decode a JSON-stat 2.0 response (Comext: values only, no status) into cells; absent cells are not created. */
export function decode(doc) {
  const ids = doc.id;
  const size = doc.size;
  const cats = ids.map((d) => Object.entries(doc.dimension[d].category.index).sort((a, b) => a[1] - b[1]).map(([k]) => k));
  const strides = size.map((_, i) => size.slice(i + 1).reduce((a, b) => a * b, 1));
  const keys = new Set([...Object.keys(doc.value ?? {}), ...Object.keys(doc.status ?? {})]);
  return [...keys].map(Number).sort((a, b) => a - b).map((key) => {
    const dims = {};
    let rem = key;
    ids.forEach((d, i) => { dims[d] = cats[i][Math.floor(rem / strides[i])]; rem %= strides[i]; });
    return { dims, value: doc.value?.[key] ?? null, flag: doc.status?.[key] ?? null };
  });
}

// HS edition in force for a reference year (CN follows the HS edition of that year).
export const hsEdition = (y) => (y >= 2022 ? "HS2022" : y >= 2017 ? "HS2017" : y >= 2012 ? "HS2012" : y >= 2007 ? "HS2007" : "HS2002");
export const partnerClass = (p) => (PARTNER_AGGREGATES[p] ? "aggregate" : "country");

export function loadManifest() {
  return JSON.parse(fs.readFileSync(rel(`${RAW}/manifest.json`), "utf8"));
}

// Compact source-faithful rows. Query-level metadata (dataset, layer, classification, retrieval time, release, raw digest,
// rights decision) lives in the manifest; per-row derived labels (HS edition, valuation, unit) follow documented rules.
export const ROW_COLUMNS = ["query_id", "reporter", "partner", "product", "flow", "indicator", "period", "value", "source_flag"];
export function buildRows(manifest) {
  const rows = [];
  const seen = new Set();
  for (const q of manifest.query_order) {
    const m = manifest.queries[q];
    if (m.source !== "eurostat_comext") continue;
    const buf = readRaw(m.raw_file);
    if (sha(buf) !== m.raw_sha256) throw new Error(`raw hash mismatch: ${m.raw_file}`);
    for (const c of decode(JSON.parse(buf.toString("utf8")))) {
      const d = c.dims;
      const id = `${q}:${d.reporter}:${d.partner}:${d.product}:${d.flow}:${d.indicators}:${d.time}`;
      if (seen.has(id)) throw new Error(`duplicate observation id ${id}`);
      seen.add(id);
      rows.push([q, d.reporter, d.partner, d.product, d.flow === "2" ? "exports" : "imports", d.indicators, d.time, typeof c.value === "number" ? c.value : null, c.flag]);
    }
  }
  return rows;
}
export const rowId = (r) => `${r[0]}:${r[1]}:${r[2]}:${r[3]}:${r[4] === "exports" ? "2" : "1"}:${r[5]}:${r[6]}`;

/** Columnar text of the staged store (all acquired cells), deterministic. */
export function storeText(manifest, rows) {
  const coded = ["query_id", "reporter", "partner", "product", "flow", "indicator", "period", "source_flag"];
  const dict = Object.fromEntries(coded.map((c) => {
    const i = ROW_COLUMNS.indexOf(c);
    return [c, [...new Set(rows.map((r) => r[i]))].sort((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0))];
  }));
  const pos = Object.fromEntries(coded.map((c) => [c, new Map(dict[c].map((v, i) => [v, i]))]));
  const queries = Object.fromEntries(manifest.query_order.filter((q) => manifest.queries[q].source === "eurostat_comext").map((q) => {
    const m = manifest.queries[q];
    return [q, { dataset: m.dataset, layer: DATASETS[m.dataset].layer, classification: DATASETS[m.dataset].classification, purpose: m.purpose, url: m.url,
      raw_sha256: m.raw_sha256, retrieved_at: m.retrieved_at, update_data: m.update_data, rights_decision: "rights-eurostat-comext-2026-12-01" }];
  }));
  const head = {
    schema_version: "atlas-trade-structure-store-v1", data_type: "merchandise_trade_by_product", descriptive_only: true, status: "staged_not_admitted",
    row_rules: {
      flow: "exports = Comext flow 2 (FOB-type statistical value); imports = flow 1 (CIF-type statistical value)",
      unit: "VALUE_EUR = euro, current prices; QUANTITY_KG = net mass in kilograms",
      classification_version: "comext_hs rows: CN of the reference year; HS edition HS2002 (2002–2006), HS2007 (2007–2011), HS2012 (2012–2016), HS2017 (2017–2021), HS2022 (2022+)",
      partner: "last known destination (exports); origin (extra-EU imports); consignment (intra-EU imports). WORLD, INT_EU27_2020, EXT_EU27_2020 are aggregates and are never added to member partners",
      missing: "absent cells are absent (no recorded or no disseminated trade); nothing is zero-filled. Comext carries no observation flags; source_flag is null throughout",
      confidentiality: "confidential trade appears only inside not-elsewhere-specified codes (HS 'XX' and chapter 99, CPA X-codes, BEC 'XXX'); it is never reconstructed",
    },
    reporters: REPORTERS, queries, columns: ROW_COLUMNS, dictionaries: dict, record_count: rows.length,
  };
  const body = rows.map((r) => JSON.stringify(ROW_COLUMNS.map((c, i) => (pos[c] ? pos[c].get(r[i]) : r[i])))).join(",\n");
  return `${JSON.stringify(head).replace(/}$/, "")},"rows":[\n${body}\n]}\n`;
}

async function main() {
  fs.mkdirSync(rel(RAW), { recursive: true });
  const manifestPath = rel(`${RAW}/manifest.json`);
  const prior = fs.existsSync(manifestPath) ? loadManifest() : null;
  if (offline && !prior) throw new Error("no archived manifest; run online first");
  // Online runs resume: a query already archived with a manifest entry and matching hash is not requested again.
  const manifest = prior ?? { schema_version: "atlas-trade-structure-raw-v1", generated_for: "owner brief 2026-12-01 (product-level trade structure)", structures: {}, queries: {}, query_order: [] };
  delete manifest.staged_store;
  const save = () => fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const have = (entry, file) => entry && fs.existsSync(rel(file)) && sha(readRaw(file)) === entry.raw_sha256;

  // 1. Structures (codelists) — archived gzip; the CPA selection is derived from the archived codelist.
  for (const d of Object.keys(DATASETS)) {
    const file = `${RAW}/structure_${d}.xml.gz`;
    if (!offline && !have(manifest.structures[d], file)) {
      const buf = await fetchBuf(dsdUrl(d));
      fs.writeFileSync(rel(file), gz(buf));
      const xml = buf.toString("utf8");
      manifest.structures[d] = { url: dsdUrl(d), raw_file: file, raw_sha256: sha(buf), archive_sha256: sha(fs.readFileSync(rel(file))), bytes: buf.length,
        retrieved_at: new Date().toISOString(), update_data: annotation(xml, "DISSEMINATION_TIMESTAMP_DATA"), name: DATASETS[d].name, layer: DATASETS[d].layer };
      save();
      await sleep(1500);
    }
    if (!have(manifest.structures[d], file)) throw new Error(`structure hash mismatch ${d}`);
  }
  const cpaCodelist = parseCodelists(readRaw(`${RAW}/structure_DS-059366.xml.gz`).toString("utf8")).CXT_CPA_22.map(([c]) => c);
  const queries = queryList(cpaSelection(cpaCodelist));

  // 2. Data queries — one request each, ec.europa.eu only.
  for (const q of queries) {
    const file = `${RAW}/${q.id}.json.gz`;
    const url = queryUrl(q);
    if (!offline && !have(manifest.queries[q.id], file)) {
      // The API occasionally answers a heavy query with an HTML gateway page (HTTP 200); retry that case at most twice.
      let buf;
      let doc;
      for (let attempt = 1; ; attempt += 1) {
        buf = await fetchBuf(url);
        try { doc = JSON.parse(buf.toString("utf8")); break; } catch {
          if (attempt >= 3) throw new Error(`non-JSON response for ${q.id} after ${attempt} attempts: ${buf.toString("utf8").slice(0, 80)}`);
          console.log(`${q.id}: non-JSON response (attempt ${attempt}); retrying in 30 s`);
          await sleep(30000);
        }
      }
      if (!doc.id || !doc.value) throw new Error(`unexpected response for ${q.id}: ${buf.toString("utf8").slice(0, 200)}`);
      fs.writeFileSync(rel(file), gz(buf));
      const ann = Object.fromEntries((doc.extension?.annotation ?? []).map((a) => [a.type, a.date ?? a.href ?? a.title]));
      manifest.queries[q.id] = { source: "eurostat_comext", dataset: q.dataset, purpose: q.purpose, url, params: q.params, raw_file: file,
        raw_sha256: sha(buf), archive_sha256: sha(fs.readFileSync(rel(file))), bytes: buf.length, cells: Object.keys(doc.value).length,
        retrieved_at: new Date().toISOString(), update_data: ann.UPDATE_DATA ?? null, update_structure: ann.UPDATE_STRUCTURE ?? null, metadata_url: ann.ESMS_HTML ?? null };
      if (!manifest.query_order.includes(q.id)) manifest.query_order.push(q.id);
      save();
      console.log(`${q.id}: ${buf.length} bytes, ${manifest.queries[q.id].cells} cells`);
      await sleep(2000);
    }
    if (url !== manifest.queries[q.id]?.url) throw new Error(`query definition drifted from the archived request: ${q.id}`);
    if (!have(manifest.queries[q.id], file)) throw new Error(`raw hash mismatch ${q.id}`);
  }

  // 3. SORS national totals (reference layer only; general trade system, national definitions).
  {
    const file = `${RAW}/${SORS_QUERY.id}.json.gz`;
    if (!offline && !have(manifest.queries[SORS_QUERY.id], file)) {
      const buf = await fetchBuf(SORS_QUERY.url);
      fs.writeFileSync(rel(file), gz(buf));
      manifest.queries[SORS_QUERY.id] = { source: "sors_opendata", dataset: "1701IND01", purpose: "serbia_national_total_reference", url: SORS_QUERY.url,
        raw_file: file, raw_sha256: sha(buf), archive_sha256: sha(fs.readFileSync(rel(file))), bytes: buf.length, retrieved_at: new Date().toISOString(), update_data: null };
      if (!manifest.query_order.includes(SORS_QUERY.id)) manifest.query_order.push(SORS_QUERY.id);
      save();
    }
    if (!have(manifest.queries[SORS_QUERY.id], file)) throw new Error("raw hash mismatch sors");
  }

  const rows = buildRows(manifest);
  const text = storeText(manifest, rows);
  const final = `${JSON.stringify({ ...manifest, staged_store: { path: STORE_PATH, record_count: rows.length, sha256: sha(Buffer.from(text)) } }, null, 2)}\n`;
  if (check) {
    if (fs.readFileSync(manifestPath, "utf8") !== final) { console.error("manifest or staged store differs from the archive"); process.exit(1); }
    console.log(JSON.stringify({ status: "pass", records: rows.length, store_sha256: sha(Buffer.from(text)) }));
    return;
  }
  fs.mkdirSync(path.dirname(rel(STORE_PATH)), { recursive: true });
  fs.writeFileSync(rel(STORE_PATH), text);
  fs.writeFileSync(manifestPath, final);
  console.log(JSON.stringify({ records: rows.length, store: STORE_PATH, bytes: Buffer.byteLength(text), store_sha256: sha(Buffer.from(text)) }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
