#!/usr/bin/env node
// FDI research layer, Work Package C: reproducible DESCRIPTIVE results from the staged Eurostat FDI records.
// Reads the derived store rebuilt by acquire-eurostat-fdi.mjs (offline, from the archived raw responses) and, read-only,
// the admitted Atlas annual stores for manufacturing context. Writes only docs/research-fdi/results/.
//
// Rules: published Eurostat cells only; no interpolation, zero-fill, splice across 2013, ranking, composite score,
// forecast or causal estimate. Ratios to GDP are Eurostat's own (bop_fdi6_ind). Shares are computed only inside one
// table, year and selection (same presentation, counterpart, entity), and only when numerator and denominator are both
// published. Withheld cells stay withheld.
//   node scripts/fdi-research/analyze-fdi.mjs          → write results
//   node scripts/fdi-research/analyze-fdi.mjs --check  → fail if results are stale
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const rel = (p) => path.join(root, p);
const OUT = "docs/research-fdi/results";
const check = process.argv.includes("--check");
const COUNTRIES = ["germany", "austria", "poland", "czechia", "slovakia", "hungary", "slovenia", "croatia", "romania", "serbia"];
const EU9 = COUNTRIES.filter((c) => c !== "serbia");

execFileSync(process.execPath, [rel("scripts/fdi-research/acquire-eurostat-fdi.mjs"), "--check"], { stdio: ["ignore", "ignore", "inherit"] });
const store = JSON.parse(fs.readFileSync(rel(".tmp-fdi/fdi_staged_observations.json"), "utf8"));
const R = store.records;

// ---------------- core series catalogue (proposed canonical identifiers) ----------------
const sel = (o) => (r) => Object.entries(o).every(([k, v]) => (k.startsWith("codes.") ? r.codes[k.slice(6)] === v : r[k] === v));
const BASE6 = { nace_r2: "FDI", partner: "WRL_REST" };
export const SERIES = [
  // directional principle (Eurostat's analytical presentation)
  { id: "fdi_inward_position", label: "Inward FDI position (directional, net inward, immediate counterpart)", query: "pos_aggregate", s: { ...BASE6, "codes.stk_flow": "NI", "codes.fdi_item": "DI__D__F", entity: "TOTAL", counterpart: "immediate" } },
  { id: "fdi_outward_position", label: "Outward FDI position (directional, net outward)", query: "pos_aggregate", s: { ...BASE6, "codes.stk_flow": "NO", "codes.fdi_item": "DO__D__F", entity: "TOTAL", counterpart: "immediate" } },
  { id: "fdi_inward_flow", label: "Inward FDI flow (directional, net inward)", query: "flow_aggregate", s: { ...BASE6, "codes.stk_flow": "NI", "codes.fdi_item": "DI__D__F", entity: "TOTAL" } },
  { id: "fdi_outward_flow", label: "Outward FDI flow (directional, net outward)", query: "flow_aggregate", s: { ...BASE6, "codes.stk_flow": "NO", "codes.fdi_item": "DO__D__F", entity: "TOTAL" } },
  { id: "fdi_inward_position_equity", label: "Inward FDI position, equity (directional)", query: "pos_aggregate", s: { ...BASE6, "codes.stk_flow": "NI", "codes.fdi_item": "DI__D__F5", entity: "TOTAL", counterpart: "immediate" } },
  { id: "fdi_inward_position_debt", label: "Inward FDI position, debt instruments (directional)", query: "pos_aggregate", s: { ...BASE6, "codes.stk_flow": "NI", "codes.fdi_item": "DI__D__FL", entity: "TOTAL", counterpart: "immediate" } },
  { id: "fdi_inward_flow_equity_ex_re", label: "Inward FDI flow, equity other than reinvested earnings (directional)", query: "flow_aggregate", s: { ...BASE6, "codes.stk_flow": "NI", "codes.fdi_item": "DI__D__F5A", entity: "TOTAL" } },
  { id: "fdi_inward_flow_reinvested_earnings", label: "Inward FDI flow, reinvestment of earnings (directional)", query: "flow_aggregate", s: { ...BASE6, "codes.stk_flow": "NI", "codes.fdi_item": "DI__D__F5B", entity: "TOTAL" } },
  { id: "fdi_inward_flow_debt", label: "Inward FDI flow, debt instruments (directional)", query: "flow_aggregate", s: { ...BASE6, "codes.stk_flow": "NI", "codes.fdi_item": "DI__D__FL", entity: "TOTAL" } },
  // asset/liability principle (IMF standard presentation); the Atlas fdi_inflow uses the DIRE liabilities flow
  { id: "fdi_dire_liabilities_flow", label: "Liabilities of resident direct investment enterprises, net incurrence (asset/liability; = Atlas fdi_inflow definition)", query: "flow_aggregate", s: { ...BASE6, "codes.stk_flow": "LIAB", "codes.fdi_item": "DI__D__F", entity: "TOTAL" } },
  { id: "fdi_dire_liabilities_position", label: "Liabilities of resident direct investment enterprises, position (asset/liability)", query: "pos_aggregate", s: { ...BASE6, "codes.stk_flow": "LIAB", "codes.fdi_item": "DI__D__F", entity: "TOTAL", counterpart: "immediate" } },
  { id: "fdi_dia_assets_position", label: "Assets of resident direct investors in non-resident enterprises, position (asset/liability)", query: "pos_aggregate", s: { ...BASE6, "codes.stk_flow": "ASS", "codes.fdi_item": "DO__D__F", entity: "TOTAL", counterpart: "immediate" } },
  // special-purpose entities (asset/liability side, the only SPE presentation with full country coverage)
  { id: "fdi_dire_liabilities_position_spe", label: "Liabilities of resident SPEs that are direct investment enterprises, position", query: "pos_aggregate", s: { ...BASE6, "codes.stk_flow": "LIAB", "codes.fdi_item": "DI__D__F", entity: "SPE", counterpart: "immediate" } },
  // Eurostat ratios (bop_fdi6_ind; numerators verified to be the directional net series)
  { id: "fdi_inward_position_pct_gdp", label: "Inward FDI position, % of GDP (Eurostat)", query: "indicators", s: { partner: "WRL_REST", indicator: "positions_pct_gdp", direction: "inward", entity: "TOTAL" } },
  { id: "fdi_outward_position_pct_gdp", label: "Outward FDI position, % of GDP (Eurostat)", query: "indicators", s: { partner: "WRL_REST", indicator: "positions_pct_gdp", direction: "outward", entity: "TOTAL" } },
  { id: "fdi_inward_flow_pct_gdp", label: "Inward FDI flow, % of GDP (Eurostat)", query: "indicators", s: { partner: "WRL_REST", indicator: "flows_pct_gdp", direction: "inward", entity: "TOTAL" } },
  { id: "fdi_outward_flow_pct_gdp", label: "Outward FDI flow, % of GDP (Eurostat)", query: "indicators", s: { partner: "WRL_REST", indicator: "flows_pct_gdp", direction: "outward", entity: "TOTAL" } },
  { id: "fdi_inward_position_pct_gdp_nspe", label: "Inward FDI position excluding SPEs, % of GDP (Eurostat)", query: "indicators", s: { partner: "WRL_REST", indicator: "positions_pct_gdp", direction: "inward", entity: "NSPE" } },
  { id: "fdi_inward_rate_of_return", label: "Rate of return on inward FDI (income / position, %, Eurostat)", query: "indicators", s: { partner: "WRL_REST", indicator: "rate_of_return_income_over_positions_pct", direction: "inward", entity: "TOTAL" } },
  // BPM5/BD3 reference layer, 2008–2012 (separate framework; never joined to the series above)
  { id: "fdi_inward_position_bmd3", label: "Inward FDI position, BPM5/BD3 (directional), 2008–2012", query: "bmd3_pos", s: { "codes.post": "555" } },
  { id: "fdi_outward_position_bmd3", label: "Outward FDI position, BPM5/BD3 (directional), 2008–2012", query: "bmd3_pos", s: { "codes.post": "505" } },
  { id: "fdi_inward_flow_bmd3", label: "Inward FDI flow, BPM5/BD3 (directional), 2008–2012", query: "bmd3_flow", s: { "codes.post": "555" } },
  { id: "fdi_outward_flow_bmd3", label: "Outward FDI flow, BPM5/BD3 (directional), 2008–2012", query: "bmd3_flow", s: { "codes.post": "505" } },
];

const byQuery = new Map();
for (const r of R) { if (!byQuery.has(r.query_id)) byQuery.set(r.query_id, []); byQuery.get(r.query_id).push(r); }
const seriesRows = new Map(); // id → country → period → record
for (const s of SERIES) {
  const f = sel(s.s);
  const m = new Map(COUNTRIES.map((c) => [c, new Map()]));
  for (const r of byQuery.get(s.query)) if (f(r)) {
    if (m.get(r.country_slug).has(r.period)) throw new Error(`ambiguous selection ${s.id} ${r.country_slug} ${r.period}`);
    m.get(r.country_slug).set(r.period, r);
  }
  seriesRows.set(s.id, m);
}
const val = (id, c, p) => seriesRows.get(id).get(c).get(String(p))?.value ?? null;
const WITHHELD = new Set(["confidential", "not_for_publication"]);

// ---------------- coverage matrix ----------------
const coverageRows = [];
for (const s of SERIES) for (const c of COUNTRIES) {
  const rows = [...seriesRows.get(s.id).get(c).values()].sort((a, b) => a.period.localeCompare(b.period));
  const pub = rows.filter((r) => r.value !== null).map((r) => r.period);
  coverageRows.push({ series_id: s.id, country: c, first: pub[0] ?? null, last: pub.at(-1) ?? null, published: pub.length,
    withheld: rows.filter((r) => WITHHELD.has(r.status)).map((r) => r.period), provisional: rows.filter((r) => r.status === "provisional").map((r) => r.period),
    flagged: rows.filter((r) => r.obs_flag && !WITHHELD.has(r.status)).map((r) => `${r.period}:${r.obs_flag}`) });
}
const periodsOf = (id, c) => new Set([...seriesRows.get(id).get(c).values()].filter((r) => r.value !== null).map((r) => r.period));
const common = (id, set) => { const ps = set.map((c) => periodsOf(id, c)); return [...ps[0]].filter((p) => ps.every((x) => x.has(p))).sort(); };
const commonPeriods = Object.fromEntries(SERIES.map((s) => [s.id, { all_ten: common(s.id, COUNTRIES), eu_nine: common(s.id, EU9) }]));

// ---------------- structures (shares inside one table/year/selection) ----------------
const pct = (a, b) => (a === null || b === null || b === 0 ? null : Math.round((a / b) * 1000) / 10);
const cell = (query, f) => byQuery.get(query).filter(sel(f));
const structureYears = ["2013", "2019", "2024"];
const PARTNER_SHOW = ["EU27_2020", "EXT_EU27_2020", "DE", "AT", "NL", "LU", "CY", "FR", "IT", "BE", "CH", "UK", "US", "CN_X_HK", "HK", "JP", "KR", "RU", "TR", "OFFSHO", "CZ", "HU", "PL", "SK", "SI", "HR", "RO", "RS"];
const partnerRows = [];
for (const counterpart of ["immediate", "ultimate"]) for (const c of COUNTRIES) for (const y of structureYears) {
  const base = { nace_r2: "FDI", "codes.stk_flow": "NI", "codes.fdi_item": "DI__D__F", entity: "TOTAL", counterpart, country_slug: c, period: y };
  const tot = cell("pos_partner", { ...base, partner: "WRL_REST" })[0];
  for (const p of PARTNER_SHOW) {
    const x = cell("pos_partner", { ...base, partner: p })[0];
    if (!x) continue;
    partnerRows.push({ counterpart, country: c, year: y, partner: p, value: x.value, status: x.status, world: tot?.value ?? null, share_pct: pct(x.value, tot?.value ?? null) });
  }
}
const NACE_SHOW = ["TOTAL", "A", "B", "C", "C10-C12", "C13_C14", "C16-C18", "C19-C22", "C20", "C21", "C22", "C24_C25", "C26", "C28", "C29_C30", "C29", "C_OTH", "D35", "E", "F", "G-U", "G", "H", "I", "J", "K", "K64", "K642", "L", "M", "M70", "N", "PRV_RE"];
const activityRows = [];
for (const c of COUNTRIES) for (const y of structureYears) {
  const base = { partner: "WRL_REST", "codes.stk_flow": "NI", "codes.fdi_item": "DI__D__F", entity: "TOTAL", country_slug: c, period: y };
  const all = cell("pos_activity", { ...base, nace_r2: "FDI" })[0];
  for (const n of NACE_SHOW) {
    const x = cell("pos_activity", { ...base, nace_r2: n })[0];
    if (!x) continue;
    activityRows.push({ country: c, year: y, nace_r2: n, value: x.value, status: x.status, all_fdi_activities: all?.value ?? null, share_pct: pct(x.value, all?.value ?? null) });
  }
}
const instrumentRows = [];
for (const c of COUNTRIES) for (let y = 2013; y <= 2025; y++) {
  const tot = val("fdi_inward_position", c, y);
  const eq = val("fdi_inward_position_equity", c, y);
  const debt = val("fdi_inward_position_debt", c, y);
  const fl = val("fdi_inward_flow", c, y), a = val("fdi_inward_flow_equity_ex_re", c, y), re = val("fdi_inward_flow_reinvested_earnings", c, y), d = val("fdi_inward_flow_debt", c, y);
  const spe = val("fdi_dire_liabilities_position_spe", c, y), liab = val("fdi_dire_liabilities_position", c, y);
  instrumentRows.push({ country: c, year: String(y), inward_position: tot, equity_share_pct: pct(eq, tot), debt_share_pct: pct(debt, tot),
    inward_flow: fl, flow_equity_ex_re: a, flow_reinvested_earnings: re, flow_debt: d,
    spe_share_of_dire_liabilities_position_pct: pct(spe, liab) });
}

// ---------------- break evidence: BPM5/BD3 2012 versus BPM6 2013 (displayed side by side, never joined) ----------------
const breakRows = COUNTRIES.map((c) => {
  const r12 = seriesRows.get("fdi_inward_position_bmd3").get(c).get("2012");
  return { country: c, bmd3_2012: r12?.value ?? null, bmd3_2012_flag: r12?.obs_flag ?? null, bpm6_2013: val("fdi_inward_position", c, 2013),
    bpm6_2013_spe_liabilities: val("fdi_dire_liabilities_position_spe", c, 2013), note: "Different manuals and SPE treatment; the two values are not a continuous series." };
});

// ---------------- reconciliation with the admitted Atlas fdi_inflow (read-only) ----------------
const json = (p) => JSON.parse(fs.readFileSync(rel(p), "utf8"));
const reconciliation = [];
for (const r of json("src/data/observations/observations.json").records.filter((x) => x.indicator === "fdi_inflow")) {
  const staged = val("fdi_dire_liabilities_flow", r.country_slug, r.year);
  reconciliation.push({ layer: "canonical_annual", country: r.country_slug, year: String(r.year), admitted: r.value, admitted_updated_at: r.updated_at, staged_same_definition: staged,
    staged_directional_inward: val("fdi_inward_flow", r.country_slug, r.year), result: r.value === null ? (staged === null ? "both_unavailable" : "staged_value_where_admitted_is_null") : staged === null ? "staged_unavailable" : Math.abs(staged - r.value) < 0.05 ? "equal" : "revised_since_admission" });
}
for (const r of json("src/data/historical/annual_single_vintage_reference.json").records.filter((x) => x.indicator === "fdi_inflow")) {
  const staged = val("fdi_dire_liabilities_flow", r.country_slug, r.year);
  reconciliation.push({ layer: "single_vintage_reference", country: r.country_slug, year: String(r.year), admitted: r.value, admitted_updated_at: r.dataset_updated_at, staged_same_definition: staged,
    staged_directional_inward: val("fdi_inward_flow", r.country_slug, r.year), result: staged === null ? "staged_unavailable" : Math.abs(staged - r.value) < 0.05 ? "equal" : "revised_since_admission" });
}

// ---------------- manufacturing context (canonical store only, read-only) ----------------
// The descriptive annual history is isolated from non-display code by its validator, so only canonical years are read
// here; earlier manufacturing years stay in their own layer for the UI to show side by side.
const manuf = new Map();
for (const r of json("src/data/observations/observations.json").records) if (r.indicator === "manufacturing_share_gdp" && r.value !== null) manuf.set(`${r.country_slug}|${r.year}`, r.value);
const MANUF_YEARS = ["2021", "2024"];
const activityAt = (c, y, n) => {
  const base = { partner: "WRL_REST", "codes.stk_flow": "NI", "codes.fdi_item": "DI__D__F", entity: "TOTAL", country_slug: c, period: y };
  const x = cell("pos_activity", { ...base, nace_r2: n })[0], all = cell("pos_activity", { ...base, nace_r2: "FDI" })[0];
  return { share: pct(x?.value ?? null, all?.value ?? null), status: x?.status ?? "not_published" };
};
const manufacturingRows = [];
for (const c of COUNTRIES) for (const y of MANUF_YEARS) {
  const m = activityAt(c, y, "C"), k = activityAt(c, y, "K");
  manufacturingRows.push({ country: c, year: y, manufacturing_share_gdp_pct: manuf.get(`${c}|${y}`) ?? null, manufacturing_layer: manuf.has(`${c}|${y}`) ? "canonical_annual" : null,
    manufacturing_share_of_inward_fdi_position_pct: m.share, manufacturing_position_status: m.status, financial_share_of_inward_fdi_position_pct: k.share, financial_position_status: k.status });
}

// ---------------- identity checks (published consistency, reported not corrected) ----------------
const identity = { checked: 0, ok: 0, mismatches: [] };
for (const q of ["pos_aggregate", "flow_aggregate"]) for (const r of byQuery.get(q)) {
  if (r.value === null || !["NI", "NO"].includes(r.codes.stk_flow)) continue;
  const f = (stk) => byQuery.get(q).find((x) => x.geo === r.geo && x.period === r.period && x.codes.fdi_item === r.codes.fdi_item && x.entity === r.entity && x.codes.stk_flow === stk)?.value ?? null;
  const L = f("LIAB"), A = f("ASS");
  if (L === null || A === null) continue;
  identity.checked++;
  const expected = r.codes.stk_flow === "NI" ? L - A : A - L;
  if (Math.abs(expected - r.value) <= 1) identity.ok++;
  else identity.mismatches.push({ query: q, country: r.country_slug, year: r.period, fdi_item: r.codes.fdi_item, entity: r.entity, net: r.value, liabilities: L, assets: A });
}

// ---------------- summary facts (computed from the tables above; wording is descriptive) ----------------
const latest = (id, c) => { const ps = [...periodsOf(id, c)].sort(); return ps.length ? { year: ps.at(-1), value: val(id, c, ps.at(-1)) } : null; };
const negativeFlowYears = Object.fromEntries(COUNTRIES.map((c) => [c, [...seriesRows.get("fdi_inward_flow").get(c).values()].filter((r) => r.value !== null && r.value < 0).map((r) => r.period).sort()]));
const summary = {
  generated_from: { raw_manifest: "docs/research-fdi/raw/manifest.json", tables: Object.fromEntries(Object.entries(store.tables).map(([t, m]) => [t, { update_data: m.update_data, doi: m.doi }])) },
  latest_inward_position_pct_gdp: Object.fromEntries(COUNTRIES.map((c) => [c, latest("fdi_inward_position_pct_gdp", c)])),
  latest_inward_position_pct_gdp_excluding_spe: Object.fromEntries(COUNTRIES.map((c) => [c, latest("fdi_inward_position_pct_gdp_nspe", c)])),
  latest_outward_position_pct_gdp: Object.fromEntries(COUNTRIES.map((c) => [c, latest("fdi_outward_position_pct_gdp", c)])),
  years_with_negative_directional_inward_flow: negativeFlowYears,
  identity_checks: { checked: identity.checked, consistent_within_1m_eur: identity.ok, mismatches: identity.mismatches },
  reconciliation_counts: reconciliation.reduce((a, r) => ((a[`${r.layer}:${r.result}`] = (a[`${r.layer}:${r.result}`] ?? 0) + 1), a), {}),
  common_periods: commonPeriods,
};

// ---------------- write ----------------
const csvCell = (v) => (v === null || v === undefined ? "" : Array.isArray(v) ? v.join(" ") : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const csv = (rows) => { const cols = Object.keys(rows[0]); return [cols.join(","), ...rows.map((r) => cols.map((k) => csvCell(r[k])).join(","))].join("\n") + "\n"; };
const longRows = [];
for (const s of SERIES) for (const c of COUNTRIES) for (const r of [...seriesRows.get(s.id).get(c).values()].sort((a, b) => a.period.localeCompare(b.period)))
  longRows.push({ series_id: s.id, country: c, year: r.period, value: r.value, unit: r.unit, status: r.status, obs_flag: r.obs_flag, framework: r.framework, table: r.table, record_id: r.id });
const catalogue = { schema_version: "atlas-fdi-series-catalogue-v1", status: "staged_not_admitted",
  series: SERIES.map((s) => { const any = byQuery.get(s.query).find(sel(s.s)); return { series_id: s.id, label_en: s.label, table: any.table, framework: any.framework, presentation: any.presentation,
    unit: any.unit, frequency: "annual", selection: s.s, query_id: s.query }; }) };
const MATRIX_SERIES = ["fdi_inward_position", "fdi_outward_position", "fdi_inward_flow", "fdi_outward_flow", "fdi_dire_liabilities_flow", "fdi_inward_position_pct_gdp", "fdi_inward_position_pct_gdp_nspe", "fdi_dire_liabilities_position_spe", "fdi_inward_position_bmd3"];
const md = ["# Ten-country FDI coverage matrix (staged Eurostat layer, generated)", "",
  "Cell = first–last year with a published value · number of published years · withheld years (C confidential / N not for publication). BPM6 series start in 2013; the BPM5/BD3 row is a separate framework (2008–2012) and is never joined to them.", "",
  `| Series | ${COUNTRIES.join(" | ")} |`, `|---|${COUNTRIES.map(() => "---").join("|")}|`,
  ...MATRIX_SERIES.map((id) => `| \`${id}\` | ${COUNTRIES.map((c) => { const r = coverageRows.find((x) => x.series_id === id && x.country === c); return r.published ? `${r.first}–${r.last} · ${r.published}${r.withheld.length ? ` · withheld ${r.withheld.map((y) => y.slice(2)).join(",")}` : ""}` : r.withheld.length ? `withheld ${r.withheld.map((y) => y.slice(2)).join(",")}` : "—"; }).join(" | ")} |`),
  "", "Common years with a published value for all ten countries / for the nine EU countries:", "",
  ...MATRIX_SERIES.map((id) => `- \`${id}\`: all ten ${commonPeriods[id].all_ten.join(", ") || "none"}; EU nine ${commonPeriods[id].eu_nine.join(", ") || "none"}`), ""].join("\n");
const outputs = {
  [`${OUT}/coverage_matrix_ten_country.md`]: md,
  [`${OUT}/series_catalogue.json`]: JSON.stringify(catalogue, null, 1) + "\n",
  [`${OUT}/core_series_long.csv`]: csv(longRows),
  [`${OUT}/coverage_matrix.csv`]: csv(coverageRows),
  [`${OUT}/partner_structure_inward_positions.csv`]: csv(partnerRows),
  [`${OUT}/activity_structure_inward_positions.csv`]: csv(activityRows),
  [`${OUT}/instrument_and_spe_structure.csv`]: csv(instrumentRows),
  [`${OUT}/framework_break_2012_2013.csv`]: csv(breakRows),
  [`${OUT}/reconciliation_atlas_fdi_inflow.csv`]: csv(reconciliation),
  [`${OUT}/manufacturing_context.csv`]: csv(manufacturingRows),
  [`${OUT}/summary.json`]: JSON.stringify(summary, null, 1) + "\n",
};
if (check) {
  const stale = Object.entries(outputs).filter(([p, c]) => !fs.existsSync(rel(p)) || fs.readFileSync(rel(p), "utf8") !== c).map(([p]) => p);
  if (stale.length) { console.error(`stale results: ${stale.join(", ")}`); process.exit(1); }
  console.log(`fdi results reproducible (${Object.keys(outputs).length} files)`);
} else {
  fs.mkdirSync(rel(OUT), { recursive: true });
  for (const [p, c] of Object.entries(outputs)) fs.writeFileSync(rel(p), c);
  console.log(`wrote ${Object.keys(outputs).length} result files; identity ${identity.ok}/${identity.checked}`);
}
