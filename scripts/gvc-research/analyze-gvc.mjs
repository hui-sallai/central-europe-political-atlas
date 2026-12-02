#!/usr/bin/env node
// Descriptive results from the staged FIGARO GVC store (.tmp-gvc/candidate/gvc_observations.json). Ratios are Atlas
// calculations from published cells; no IO model, no regression. Writes docs/research-gvc/results/gvc_results.json.
//   node scripts/gvc-research/analyze-gvc.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EU_ATLAS, STORE_PATH, OUT } from "./acquire-figaro-gvc.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const store = JSON.parse(fs.readFileSync(path.join(root, STORE_PATH), "utf8"));
const { dictionaries: D, periods } = store;
const index = new Map(store.rows.map((r) => [r.slice(0, 6).map((v, i) => D[store.columns[i]][v]).join("|"), r[6]]));
const get = (table, geo, nace, cp, unit, year, indicator = "VALUE") => {
  const v = index.get([table, geo, indicator, nace, cp, unit].join("|"));
  return v ? v[periods.indexOf(year)] ?? null : null;
};
const r1 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const pct = (a, b) => (a === null || b === null || b === 0 ? null : (100 * a) / b);
const YEARS = [2010, 2019, 2024];
const gross = (geo, nace, cp, y) => { const v = get("naio_10_fgte", geo, nace, cp, "MIO_EUR", y); return v === null ? null : v * 1000; }; // → THS_EUR
const ORIGINS = ["DE", "EU27_2020", "NEU27_2020", "CN", "US", "JP", "KR", "UK", "RU"];
const INDUSTRY_FOCUS = ["C", "C26", "C27", "C28", "C29", "C20", "C24", "G-U"];

const out = { generated_from: STORE_PATH, store_sha256_note: "see docs/research-gvc/store_summary.json", years: YEARS, sections: {} };

// 0. Accounting check: gross exports (fgte) − DVA (fgdm) − FVA (fgfoem, origin TOTAL), as % of gross exports, every
//    reporter, year and industry. The residual is not published by Eurostat (see README section 4).
const residual = { total_economy: [], industries: [] };
for (const geo of EU_ATLAS) for (const y of periods) for (const nace of D.nace_r2) {
  const dva = get("naio_10_fgdm", geo, nace, "TOTAL", "THS_EUR", y), fva = get("naio_10_fgfoem", geo, nace, "TOTAL", "THS_EUR", y), g = gross(geo, nace, "TOTAL", y);
  if (!g || dva === null || fva === null) continue;
  residual[nace === "TOTAL" ? "total_economy" : "industries"].push(pct(g - dva - fva, g));
}
const range = (a) => ({ checks: a.length, min_pct: r1(Math.min(...a)), max_pct: r1(Math.max(...a)) });
out.sections.residual = { rule: "(gross exports − DVA − FVA) / gross exports, Atlas check of published cells", total_economy: range(residual.total_economy), industries: range(residual.industries) };

// 1. Participation and DVA share (published percentages).
out.sections.participation = EU_ATLAS.map((geo) => ({
  geo,
  ...Object.fromEntries(YEARS.map((y) => [y, {
    backward: get("naio_10_fggvcm", geo, "TOTAL", "-", "PC_GRSEXP", y, "PTP_B"),
    forward: get("naio_10_fggvcm", geo, "TOTAL", "-", "PC_GRSEXP", y, "PTP_F"),
    overall: get("naio_10_fggvcm", geo, "TOTAL", "-", "PC_GRSEXP", y, "PTP"),
    dva_share_published: get("naio_10_fgdm", geo, "TOTAL", "TOTAL", "PC_GRSEXP", y),
  }])),
}));

// 2. Origin of foreign value added in total exports (Atlas ratio: FVA by origin / gross exports).
out.sections.fva_origin = EU_ATLAS.map((geo) => ({
  geo,
  ...Object.fromEntries(YEARS.map((y) => [y, Object.fromEntries(ORIGINS.map((o) => [o, r1(pct(get("naio_10_fgfoem", geo, "TOTAL", o, "THS_EUR", y), gross(geo, "TOTAL", "TOTAL", y)))]))])),
}));

// 3. Industry view: DVA share of industry exports and DE / CN / non-EU origin of FVA (share of the industry's gross exports).
out.sections.industry = EU_ATLAS.map((geo) => ({
  geo,
  ...Object.fromEntries(INDUSTRY_FOCUS.map((n) => [n, Object.fromEntries([2010, 2024].map((y) => {
    const g = gross(geo, n, "TOTAL", y);
    return [y, {
      gross_exports_mio_eur: g === null ? null : Math.round(g / 1000),
      share_of_total_gross_exports: r1(pct(g, gross(geo, "TOTAL", "TOTAL", y))),
      dva_share: r1(pct(get("naio_10_fgdm", geo, n, "TOTAL", "THS_EUR", y), g)),
      fva_DE: r1(pct(get("naio_10_fgfoem", geo, n, "DE", "THS_EUR", y), g)),
      fva_CN: r1(pct(get("naio_10_fgfoem", geo, n, "CN", "THS_EUR", y), g)),
      fva_non_EU: r1(pct(get("naio_10_fgfoem", geo, n, "NEU27_2020", "THS_EUR", y), g)),
    }];
  }))])),
}));

// 4. Gross vs value added by destination: partner shares in gross exports (fgte), in DVA in exports (fgdm) and in
//    DVA absorbed by the partner's final use (fgdf, destination of final use; includes value added routed via third countries).
const DESTS = ["DE", "EU27_2020", "NEU27_2020", "US", "CN", "UK", "RU"];
out.sections.destination = EU_ATLAS.map((geo) => ({
  geo,
  ...Object.fromEntries([2010, 2024].map((y) => [y, Object.fromEntries(DESTS.map((d) => [d, {
    gross_exports: r1(pct(gross(geo, "TOTAL", d, y), gross(geo, "TOTAL", "TOTAL", y))),
    dva_in_exports: r1(pct(get("naio_10_fgdm", geo, "TOTAL", d, "THS_EUR", y), get("naio_10_fgdm", geo, "TOTAL", "TOTAL", "THS_EUR", y))),
    dva_in_final_use: r1(pct(get("naio_10_fgdf", geo, "TOTAL", d, "THS_EUR", y), get("naio_10_fgdf", geo, "TOTAL", "TOTAL", "THS_EUR", y))),
  }]))])),
}));

// 5. Trading partner exposure (published % of GDP), non-EU partners and EU27.
const EXPO = ["EU27_2020", "US", "CN", "UK", "CH", "RU", "TR", "JP", "KR"];
const geosTex = [...EU_ATLAS, "RS"];
out.sections.exposure = geosTex.map((geo) => ({
  geo,
  ...Object.fromEntries(YEARS.map((y) => [y, Object.fromEntries(EXPO.map((p) => [p, get("naio_10_fgtex", geo, "TOTAL", p, "PC_GDP", y)]))])),
}));
out.sections.serbia_fgtex_counterparts = [...new Set(store.rows.filter((r) => D.table[r[0]] === "naio_10_fgtex" && D.geo[r[1]] === "RS").map((r) => D.counterpart[r[4]]))];

// 6. Gross domestic value added in foreign final use as % of GDP (published).
out.sections.dva_final_use_gdp = EU_ATLAS.map((geo) => ({ geo, ...Object.fromEntries(YEARS.map((y) => [y, get("naio_10_fgdf", geo, "TOTAL", "TOTAL", "PC_GDP", y)])) }));

fs.mkdirSync(path.join(root, OUT, "results"), { recursive: true });
fs.writeFileSync(path.join(root, OUT, "results/gvc_results.json"), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify({ residual: out.sections.residual, serbia: out.sections.serbia_fgtex_counterparts }));
