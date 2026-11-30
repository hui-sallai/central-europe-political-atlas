#!/usr/bin/env node
// Descriptive analysis of the staged product-trade layer (owner brief 2026-12-01). Reads only the archived raw responses
// (docs/research-trade-structure/raw/, via the manifest), the admitted FATS and FDI stores (read-only) and published FATS
// research outputs. Writes docs/research-trade-structure/results/, coverage files and staged/ summaries.
// No estimator, no forecast, no composite score, no ranking.
//
// Rules (methodological_framework.md):
//  * A share uses numerator and denominator from the same archived query, reporter, partner, flow, year, indicator and
//    classification; denominator > 0. Partner shares use the published WORLD aggregate of the same product, never a sum
//    of the selected partners. Product shares use the published TOTAL, never a sum of selected products.
//  * Cross-country eligibility of a reporter-year-flow (HS2): product identity |Σ chapters − TOTAL| ≤ 0.5 % of TOTAL;
//    unallocated chapter 99 ≤ 5 % of TOTAL; comparable trade system (Serbia from 2010 only).
//  * Partner concentration from a partner selection is reported as an interval; a point value only when the unselected
//    country residual is ≤ 5 % of the WORLD aggregate (bound width ≤ 2·s_max·0.05 + 0.0025).
//  * RCA uses explicit reference groups: EU27 = sum of the 27 member-state reporters (all present), Atlas-10 = sum of the
//    ten Atlas reporters (all eligible). Neither is a world reference.
//   node scripts/trade-structure-research/analyze-trade.mjs [--check]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildRows, EU27, HS_CHAPTERS, hsEdition, loadManifest, OUT, parseCodelists, readRaw, REPORTERS, STRATEGIC_CODES, PRIORITY_PARTNERS, REGIONAL_PARTNERS, CONTEXT_PARTNERS, PARTNER_AGGREGATES, sha } from "./acquire-comext-trade.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const rel = (p) => path.join(root, p);
const check = process.argv.includes("--check");
const YEARS = Array.from({ length: 24 }, (_, i) => String(2002 + i));
const REPS = Object.keys(REPORTERS);
const IDENTITY_TOL = 0.005;
const UNALLOCATED_MAX = 0.05;
const PARTNER_RESIDUAL_MAX = 0.05;
const FOCUS_CHAPTERS = ["27", "30", "39", "40", "72", "84", "85", "87", "90", "94"];
const COUNTRY_PARTNERS = [...PRIORITY_PARTNERS, ...REGIONAL_PARTNERS, ...CONTEXT_PARTNERS];

const manifest = loadManifest();
const rows = buildRows(manifest);
const V = new Map();
for (const r of rows) V.set(`${r[0]}|${r[1]}|${r[2]}|${r[3]}|${r[4]}|${r[5]}|${r[6]}`, r[7]);
const val = (q, rep, partner, product, flow, year, ind = "VALUE_EUR") => V.get(`${q}|${rep}|${partner}|${product}|${flow}|${ind}|${year}`) ?? null;
const oid = (q, rep, partner, product, flow, year, ind = "VALUE_EUR") => `${q}:${rep}:${partner}:${product}:${flow === "exports" ? "2" : "1"}:${ind}:${year}`;
const bq = (rep) => `hs2_bilateral_${rep}`;
const sq = (rep, flow) => `strategic_${flow}_${["DE", "AT", "PL", "CZ", "SK"].includes(rep) ? 1 : 2}`;
const r6 = (x) => (x === null || !Number.isFinite(x) ? "" : Number(x.toFixed(6)));
const r2 = (x) => (x === null || !Number.isFinite(x) ? "" : Number(x.toFixed(2)));
const pct = (n, d) => (n === null || d === null || !(d > 0) ? null : (100 * n) / d);

const outputs = {};
const csv = (name, header, data) => {
  const esc = (v) => (v === null || v === undefined ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  outputs[name] = `${header.join(",")}\n${data.map((row) => header.map((h) => esc(row[h])).join(",")).join("\n")}\n`;
};
const json = (name, obj) => { outputs[name] = `${JSON.stringify(obj, null, 2)}\n`; };

// ---------- 1. Product structure gates (HS2, partner WORLD) ----------
const gate = {};
const shareRows = [];
for (const rep of REPS) for (const flow of ["exports", "imports"]) for (const y of YEARS) {
  const q = bq(rep);
  const total = val(q, rep, "WORLD", "TOTAL", flow, y);
  if (total === null) continue;
  const chapters = HS_CHAPTERS.map((c) => [c, val(q, rep, "WORLD", c, flow, y)]);
  const sum = chapters.reduce((a, [, v]) => a + (v ?? 0), 0);
  const identity = total > 0 ? (sum - total) / total : null;
  const unalloc = total > 0 ? (val(q, rep, "WORLD", "99", flow, y) ?? 0) / total : null;
  const reasons = [];
  if (!(total > 0)) reasons.push("total_not_positive");
  if (identity === null || Math.abs(identity) > IDENTITY_TOL) reasons.push("product_identity_gap");
  if (unalloc === null || unalloc > UNALLOCATED_MAX) reasons.push("unallocated_above_5pct");
  if (rep === "XS" && Number(y) < 2010) reasons.push("serbia_trade_system_before_2010");
  gate[`${rep}|${flow}|${y}`] = { eligible: reasons.length === 0, reasons, total, identity, unalloc, chapters };
  for (const [c, v] of chapters) {
    if (v === null) continue;
    shareRows.push({ reporter: rep, reporter_slug: REPORTERS[rep], year: y, flow, hs_edition: hsEdition(Number(y)), product: c, value_eur: v, total_eur: total,
      share_pct: r6(pct(v, total)), cross_country_eligible: reasons.length === 0, ineligibility_reason: reasons.join(";"),
      numerator_id: oid(q, rep, "WORLD", c, flow, y), denominator_id: oid(q, rep, "WORLD", "TOTAL", flow, y) });
  }
}
csv("results/product_shares_hs2.csv", ["reporter", "reporter_slug", "year", "flow", "hs_edition", "product", "value_eur", "total_eur", "share_pct", "cross_country_eligible", "ineligibility_reason", "numerator_id", "denominator_id"], shareRows);
csv("results/product_gates_hs2.csv", ["reporter", "year", "flow", "total_eur", "chapter_sum_gap_pct", "unallocated_ch99_pct", "eligible", "reasons"],
  Object.entries(gate).map(([k, g]) => { const [reporter, flow, year] = k.split("|"); return { reporter, year, flow, total_eur: g.total, chapter_sum_gap_pct: r6(g.identity * 100), unallocated_ch99_pct: r6(g.unalloc * 100), eligible: g.eligible, reasons: g.reasons.join(";") }; }));

// ---------- 2. Top products and specialisation change ----------
const latest = "2025";
const topRows = [];
for (const rep of REPS) for (const flow of ["exports", "imports"]) for (const y of ["2005", "2010", "2015", "2020", latest]) {
  const g = gate[`${rep}|${flow}|${y}`];
  if (!g) continue;
  g.chapters.filter(([c, v]) => v !== null && c !== "99").sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10)
    .forEach(([c, v], i) => topRows.push({ reporter: rep, year: y, flow, rank: i + 1, product: c, share_pct: r2(pct(v, g.total)), cross_country_eligible: g.eligible }));
}
csv("results/top_products_hs2.csv", ["reporter", "year", "flow", "rank", "product", "share_pct", "cross_country_eligible"], topRows);

const shareVec = (g) => Object.fromEntries(g.chapters.filter(([, v]) => v !== null).map(([c, v]) => [c, v / g.total]));
const changeRows = [];
for (const rep of REPS) for (const flow of ["exports", "imports"]) {
  const base = rep === "XS" ? "2010" : "2005";
  for (const y of ["2010", "2015", "2020", latest]) {
    if (y === base) continue;
    const g0 = gate[`${rep}|${flow}|${base}`];
    const g1 = gate[`${rep}|${flow}|${y}`];
    if (!g0 || !g1) continue;
    const a = shareVec(g0); const b = shareVec(g1);
    const codes = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((c) => c !== "99");
    const diss = 0.5 * codes.reduce((s, c) => s + Math.abs((b[c] ?? 0) - (a[c] ?? 0)), 0);
    const deltas = codes.map((c) => [c, ((b[c] ?? 0) - (a[c] ?? 0)) * 100]).sort((x, z) => z[1] - x[1] || x[0].localeCompare(z[0]));
    changeRows.push({ reporter: rep, flow, base_year: base, year: y, editions: `${hsEdition(Number(base))}→${hsEdition(Number(y))}`, dissimilarity_index: r6(diss),
      largest_gains_pp: deltas.slice(0, 3).map(([c, d]) => `${c}:${d.toFixed(2)}`).join(" "), largest_losses_pp: deltas.slice(-3).reverse().map(([c, d]) => `${c}:${d.toFixed(2)}`).join(" "),
      both_years_eligible: g0.eligible && g1.eligible });
  }
}
csv("results/specialisation_change.csv", ["reporter", "flow", "base_year", "year", "editions", "dissimilarity_index", "largest_gains_pp", "largest_losses_pp", "both_years_eligible"], changeRows);

// ---------- 3. Product concentration (chapters excl. 99, interval for the unallocated part) ----------
const concRows = [];
for (const [k, g] of Object.entries(gate)) {
  const [reporter, flow, year] = k.split("|");
  const s = g.chapters.filter(([c, v]) => c !== "99" && v !== null).map(([, v]) => v / g.total);
  const lower = s.reduce((a, x) => a + x * x, 0);
  const r = Math.max(0, g.unalloc + Math.max(0, -g.identity));
  const smax = Math.max(...s);
  const sorted = [...s].sort((a, b) => b - a);
  let cum = 0; let n80 = 0;
  for (const x of sorted) { cum += x; n80 += 1; if (cum >= 0.8) break; }
  concRows.push({ reporter, year, flow, hhi_lower: r6(lower), hhi_upper: r6(lower + 2 * smax * r + r * r), unallocated_share: r6(r), equivalent_chapters_at_lower: r2(1 / lower), chapters_for_80pct: cum >= 0.8 ? n80 : "", eligible: g.eligible, reasons: g.reasons.join(";") });
}
csv("results/product_concentration_hs2.csv", ["reporter", "year", "flow", "hhi_lower", "hhi_upper", "unallocated_share", "equivalent_chapters_at_lower", "chapters_for_80pct", "eligible", "reasons"], concRows);

// ---------- 4. Product-level trade balance (exports − imports, partner WORLD) ----------
const balRows = [];
for (const rep of REPS) for (const y of ["2010", "2015", "2020", latest]) for (const c of [...FOCUS_CHAPTERS, "TOTAL"]) {
  const x = val(bq(rep), rep, "WORLD", c, "exports", y);
  const m = val(bq(rep), rep, "WORLD", c, "imports", y);
  if (x === null && m === null) continue;
  balRows.push({ reporter: rep, year: y, product: c, exports_eur: x ?? "", imports_eur: m ?? "", balance_eur: x !== null && m !== null ? x - m : "", valuation_note: "exports FOB-type, imports CIF-type: the balance includes the valuation difference",
    both_flows_eligible: Boolean(gate[`${rep}|exports|${y}`]?.eligible && gate[`${rep}|imports|${y}`]?.eligible) });
}
csv("results/product_trade_balance.csv", ["reporter", "year", "product", "exports_eur", "imports_eur", "balance_eur", "valuation_note", "both_flows_eligible"], balRows);

// ---------- 5. RCA with explicit reference groups ----------
const refQ = "hs2_eu27_reference";
const refConsistency = [];
const rcaRows = [];
const refCompleteYears = [];
for (const y of YEARS) {
  const present = EU27.filter((g) => val(refQ, g, "WORLD", "TOTAL", "exports", y) > 0);
  const complete = present.length === 27;
  if (complete) refCompleteYears.push(y);
  const refTotal = EU27.reduce((a, g) => a + (val(refQ, g, "WORLD", "TOTAL", "exports", y) ?? 0), 0);
  const refCh = Object.fromEntries(HS_CHAPTERS.map((c) => [c, EU27.reduce((a, g) => a + (val(refQ, g, "WORLD", c, "exports", y) ?? 0), 0)]));
  const atlasMembers = REPS.filter((r) => gate[`${r}|exports|${y}`]?.eligible);
  const atlasComplete = atlasMembers.length === 10;
  const atlasTotal = REPS.reduce((a, r) => a + (val(bq(r), r, "WORLD", "TOTAL", "exports", y) ?? 0), 0);
  const atlasCh = Object.fromEntries(HS_CHAPTERS.map((c) => [c, REPS.reduce((a, r) => a + (val(bq(r), r, "WORLD", c, "exports", y) ?? 0), 0)]));
  for (const rep of REPS) {
    const g = gate[`${rep}|exports|${y}`];
    if (!g) continue;
    if (EU27.includes(rep)) {
      for (const c of [...HS_CHAPTERS, "TOTAL"]) {
        const a = val(bq(rep), rep, "WORLD", c, "exports", y); const b = val(refQ, rep, "WORLD", c, "exports", y);
        if (a !== b) refConsistency.push({ reporter: rep, year: y, product: c, bilateral_query_value: a, reference_query_value: b });
      }
    }
    const repShareOfRef = EU27.includes(rep) ? g.total / refTotal : null;
    for (const c of HS_CHAPTERS.filter((x) => x !== "99")) {
      const x = val(bq(rep), rep, "WORLD", c, "exports", y);
      if (x === null) continue;
      const eu = complete && refCh[c] > 0 ? (x / g.total) / (refCh[c] / refTotal) : null;
      const at = atlasComplete && atlasCh[c] > 0 ? (x / g.total) / (atlasCh[c] / atlasTotal) : null;
      rcaRows.push({ reporter: rep, year: y, product: c, export_share_pct: r6(pct(x, g.total)), rca_eu27_reference: r6(eu), rsca_eu27_reference: eu === null ? "" : r6((eu - 1) / (eu + 1)),
        eu27_reference_complete: complete, reporter_in_eu27_reference: EU27.includes(rep), reporter_share_of_eu27_exports_pct: r6(repShareOfRef === null ? null : repShareOfRef * 100),
        specialisation_atlas10_reference: r6(at), atlas10_reference_complete: atlasComplete, reporter_eligible: g.eligible,
        label: "EU27- and Atlas-10-reference Balassa indices; not world RCA" });
    }
  }
}
csv("results/specialisation_rca_reference.csv", ["reporter", "year", "product", "export_share_pct", "rca_eu27_reference", "rsca_eu27_reference", "eu27_reference_complete", "reporter_in_eu27_reference", "reporter_share_of_eu27_exports_pct", "specialisation_atlas10_reference", "atlas10_reference_complete", "reporter_eligible", "label"], rcaRows);
csv("results/reference_query_consistency.csv", ["reporter", "year", "product", "bilateral_query_value", "reference_query_value"], refConsistency);

// ---------- 6. Bilateral exposure (focus chapters + TOTAL, selected years) ----------
/** Partner concept per Eurostat ext_go_detail_sims; Serbia's national metadata does not state its import partner rule. */
function partnerRule(rep, p, flow) {
  if (flow === "exports") return "last known destination";
  if (rep === "XS") return "import partner as transmitted by Serbia (rule not stated in national metadata)";
  if (p === "INT_EU27_2020" || EU27.includes(p)) return "member state of consignment (intra-EU import)";
  return "country of origin (extra-EU import)";
}
const bilRows = [];
const partnerConc = [];
for (const rep of REPS) for (const flow of ["exports", "imports"]) for (const y of YEARS) for (const c of [...FOCUS_CHAPTERS, "TOTAL"]) {
  const q = bq(rep);
  const world = val(q, rep, "WORLD", c, flow, y);
  if (!(world > 0)) continue;
  const parts = COUNTRY_PARTNERS.filter((p) => p !== rep).map((p) => [p, val(q, rep, p, c, flow, y)]);
  const shares = parts.filter(([, v]) => v !== null).map(([p, v]) => [p, v / world]);
  const covered = shares.reduce((a, [, s]) => a + s, 0);
  const resid = Math.max(0, 1 - covered);
  const lower = shares.reduce((a, [, s]) => a + s * s, 0);
  const smax = Math.max(0, ...shares.map(([, s]) => s));
  const g = gate[`${rep}|${flow}|${y}`];
  partnerConc.push({ reporter: rep, year: y, flow, product: c, selected_country_coverage_pct: r2(covered * 100), hhi_lower: r6(lower), hhi_upper: r6(Math.min(1, lower + 2 * smax * resid + resid * resid)),
    point_value_eligible: resid <= PARTNER_RESIDUAL_MAX, hhi_point: resid <= PARTNER_RESIDUAL_MAX ? r6(lower) : "", reporter_gate_eligible: Boolean(g?.eligible) });
  if (!["2010", "2015", "2020", latest].includes(y)) continue;
  for (const p of [...Object.keys(PARTNER_AGGREGATES).filter((a) => a !== "WORLD"), ...COUNTRY_PARTNERS.filter((x) => x !== rep)]) {
    const v = val(q, rep, p, c, flow, y);
    if (v === null) continue;
    bilRows.push({ reporter: rep, year: y, flow, product: c, partner: p, partner_class: PARTNER_AGGREGATES[p] ? "aggregate" : "country", value_eur: v, world_eur: world, share_of_world_pct: r6(pct(v, world)),
      partner_definition: partnerRule(rep, p, flow),
      reporter_gate_eligible: Boolean(g?.eligible), numerator_id: oid(q, rep, p, c, flow, y), denominator_id: oid(q, rep, "WORLD", c, flow, y) });
  }
}
csv("results/bilateral_product_exposure.csv", ["reporter", "year", "flow", "product", "partner", "partner_class", "value_eur", "world_eur", "share_of_world_pct", "partner_definition", "reporter_gate_eligible", "numerator_id", "denominator_id"], bilRows);
csv("results/partner_concentration_bounds.csv", ["reporter", "year", "flow", "product", "selected_country_coverage_pct", "hhi_lower", "hhi_upper", "point_value_eligible", "hhi_point", "reporter_gate_eligible"], partnerConc);

// ---------- 7. Strategic products ----------
const stratRows = [];
const vintage = {};
for (const rep of REPS) for (const flow of ["exports", "imports"]) for (const y of YEARS) {
  const q = sq(rep, flow);
  const total = val(q, rep, "WORLD", "TOTAL", flow, y);
  for (const code of STRATEGIC_CODES) {
    const v = val(q, rep, "WORLD", code, flow, y);
    if (v === null) continue;
    (vintage[code] ??= { years: new Set(), reporters: new Set() }).years.add(y); vintage[code].reporters.add(rep);
    const kg = val(q, rep, "WORLD", code, flow, y, "QUANTITY_KG");
    const partnerShare = (p) => { const pv = val(q, rep, p, code, flow, y); return pv === null ? "" : r2(pct(pv, v)); };
    stratRows.push({ reporter: rep, year: y, flow, hs_edition: hsEdition(Number(y)), code, value_eur: v, net_mass_kg: kg ?? "", unit_value_eur_per_kg: kg > 0 ? r6(v / kg) : "",
      share_of_total_pct: r6(pct(v, total)), intra_eu_pct: partnerShare("INT_EU27_2020"), extra_eu_pct: partnerShare("EXT_EU27_2020"),
      de_pct: partnerShare("DE"), cn_pct: partnerShare("CN"), us_pct: partnerShare("US"), kr_pct: partnerShare("KR"), jp_pct: partnerShare("JP"),
      reporter_gate_eligible: Boolean(gate[`${rep}|${flow}|${y}`]?.eligible), numerator_id: oid(q, rep, "WORLD", code, flow, y), denominator_id: oid(q, rep, "WORLD", "TOTAL", flow, y) });
  }
}
csv("results/strategic_products.csv", ["reporter", "year", "flow", "hs_edition", "code", "value_eur", "net_mass_kg", "unit_value_eur_per_kg", "share_of_total_pct", "intra_eu_pct", "extra_eu_pct", "de_pct", "cn_pct", "us_pct", "kr_pct", "jp_pct", "reporter_gate_eligible", "numerator_id", "denominator_id"], stratRows);
csv("results/strategic_code_vintage.csv", ["code", "first_year", "last_year", "years_with_values", "reporters_with_values", "first_edition"],
  STRATEGIC_CODES.map((code) => { const v = vintage[code]; const ys = v ? [...v.years].sort() : []; return { code, first_year: ys[0] ?? "", last_year: ys.at(-1) ?? "", years_with_values: ys.length, reporters_with_values: v ? v.reporters.size : 0, first_edition: ys[0] ? hsEdition(Number(ys[0])) : "" }; }));

// ---------- 8. BEC Rev. 4 end-use structure ----------
const becRows = [];
const becCodes = ["111", "112", "121", "122", "210", "220", "310", "321", "322", "410", "420", "510", "521", "522", "530", "610", "620", "630", "700", "XXX"];
for (const rep of REPS) for (const flow of ["exports", "imports"]) for (const y of YEARS) {
  const total = val("bec4_enduse", rep, "WORLD", "TOTAL", flow, y);
  if (!(total > 0)) continue;
  const sum = becCodes.reduce((a, c) => a + (val("bec4_enduse", rep, "WORLD", c, flow, y) ?? 0), 0);
  for (const c of becCodes) {
    const v = val("bec4_enduse", rep, "WORLD", c, flow, y);
    if (v === null) continue;
    const cn = val("bec4_enduse", rep, "CN", c, flow, y); const de = val("bec4_enduse", rep, "DE", c, flow, y);
    becRows.push({ reporter: rep, year: y, flow, bec4: c, value_eur: v, share_of_total_pct: r6(pct(v, total)), category_sum_gap_pct: r6(((sum - total) / total) * 100),
      cn_share_of_category_pct: cn === null ? "" : r2(pct(cn, v)), de_share_of_category_pct: de === null || rep === "DE" ? "" : r2(pct(de, v)),
      hs2_gate_eligible: Boolean(gate[`${rep}|${flow}|${y}`]?.eligible) });
  }
}
csv("results/bec4_end_use_shares.csv", ["reporter", "year", "flow", "bec4", "value_eur", "share_of_total_pct", "category_sum_gap_pct", "cn_share_of_category_pct", "de_share_of_category_pct", "hs2_gate_eligible"], becRows);

// ---------- 9. CPA × FATS × FDI side by side (no ratio, no attribution) ----------
const readCsv = (p) => { const [h, ...ls] = fs.readFileSync(rel(p), "utf8").trim().split("\n"); const cols = h.split(","); return ls.map((l) => { const out = []; let cur = ""; let q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return Object.fromEntries(cols.map((c, i) => [c, out[i]])); }); };
const fats = readCsv("docs/research-fats/results/foreign_control_shares.csv");
const geoFats = (rep) => (rep === "XS" ? "RS" : rep);
const fatsIdx = new Map(fats.map((f) => [`${f.geo}|${f.period}|${f.nace}|${f.concept}|${f.layer}`, f]));
const fdi = JSON.parse(fs.readFileSync(rel("src/data/fdi/fdi_observations.json"), "utf8"));
const fdiIdx = new Map(fdi.records.filter((r) => r.query_id === "pos_activity" && r.stk_flow === "NI" && r.counterp === "IMM" && r.entity === "TOTAL").map((r) => [`${r.id.split(":")[1]}|${r.period}|${r.nace_r2}`, r]));
const fatsClass = (f) => (!f ? "" : f.cross_country_eligible === "true" && f.population_check === "matches_sbs" ? "strict" : f.cross_country_eligible === "true" && f.population_check === "matches_sbs_parent_section" ? "qualified_parent_section" : f.share_pct === "" ? "no_share" : "within_country_only");
const BRIDGE = [["20", "C20", "C20"], ["21", "C21", "C21"], ["26", "C26", "C26"], ["27", "C27", "C27"], ["272", "C27", "C27"], ["28", "C28", "C28"], ["29", "C29", "C29_C30"], ["291", "C29", "C29_C30"], ["293", "C29", "C29_C30"], ["30", "C30", "C29_C30"]];
const FDI_NACE = { C20: "C20", C21: "C21", C26: "C26", C28: "C28", C29: "C29", C30: null, C27: null };
const bridgeRows = [];
for (const rep of REPS) for (const y of YEARS.filter((x) => Number(x) >= 2008)) {
  const tx = val("cpa_structure", rep, "WORLD", "TOTAL", "exports", y);
  const tm = val("cpa_structure", rep, "WORLD", "TOTAL", "imports", y);
  for (const [cpa, naceHist, naceEbs] of BRIDGE) {
    const x = val("cpa_structure", rep, "WORLD", cpa, "exports", y);
    const m = val("cpa_structure", rep, "WORLD", cpa, "imports", y);
    const layer = Number(y) >= 2021 ? "ifats_ebs" : "ifats_fats";
    const nace = layer === "ifats_ebs" ? naceEbs : naceHist;
    const fe = fatsIdx.get(`${geoFats(rep)}|${y}|${nace}|persons_employed|${layer}`);
    const fv = fatsIdx.get(`${geoFats(rep)}|${y}|${nace}|value_added|${layer}`);
    const fdiCode = layer === "ifats_ebs" && nace === "C29_C30" ? "C29_C30" : FDI_NACE[naceHist];
    const fd = fdiCode ? fdiIdx.get(`${geoFats(rep)}|${y}|${fdiCode}`) : null;
    if (x === null && m === null && !fe && !fd) continue;
    bridgeRows.push({ reporter: rep, year: y, cpa_product: cpa, exports_eur: x ?? "", export_share_pct: r6(pct(x, tx)), imports_eur: m ?? "", import_share_pct: r6(pct(m, tm)),
      fats_layer: layer, fats_nace: nace, fats_foreign_employment_share_pct: fe?.share_pct ?? "", fats_employment_comparison: fatsClass(fe), fats_foreign_value_added_share_pct: fv?.share_pct ?? "", fats_value_added_comparison: fatsClass(fv),
      fdi_nace: fdiCode ?? "", fdi_inward_position_meur: fd?.value ?? "", fdi_status: fd?.status ?? (fdiCode ? "no_cell" : "no_matching_activity_code"),
      note: "Side by side only: traded products (CPA) vs enterprises under foreign control (FATS NACE) vs financial positions (FDI). No ratio; no attribution of exports to foreign-controlled enterprises.",
      trade_ids: [x !== null ? oid("cpa_structure", rep, "WORLD", cpa, "exports", y) : "", m !== null ? oid("cpa_structure", rep, "WORLD", cpa, "imports", y) : ""].filter(Boolean).join(" "),
      fats_employment_ids: fe ? `${fe.numerator_id} ${fe.denominator_id}` : "", fats_value_added_ids: fv ? `${fv.numerator_id} ${fv.denominator_id}` : "", fdi_id: fd?.id ?? "" });
  }
}
csv("results/cpa_fats_fdi_bridge.csv", ["reporter", "year", "cpa_product", "exports_eur", "export_share_pct", "imports_eur", "import_share_pct", "fats_layer", "fats_nace", "fats_foreign_employment_share_pct", "fats_employment_comparison", "fats_foreign_value_added_share_pct", "fats_value_added_comparison", "fdi_nace", "fdi_inward_position_meur", "fdi_status", "note", "trade_ids", "fats_employment_ids", "fats_value_added_ids", "fdi_id"], bridgeRows);

// ---------- 10. Controlling economies beside trading partners ----------
const cvc = readCsv("docs/research-fats/results/counterpart_vs_controlling_economy.csv");
const ECON = { UK: "GB", CN_X_HK: "CN" };
const ctlRows = [];
for (const r of cvc) {
  const rep = r.geo === "RS" ? "XS" : r.geo;
  const partner = ECON[r.economy] ?? r.economy;
  if (!REPS.includes(rep) || partner === rep) continue;
  const q = bq(rep);
  const xw = val(q, rep, "WORLD", "TOTAL", "exports", r.period); const mw = val(q, rep, "WORLD", "TOTAL", "imports", r.period);
  const xp = val(q, rep, partner, "TOTAL", "exports", r.period); const mp = val(q, rep, partner, "TOTAL", "imports", r.period);
  const inSel = COUNTRY_PARTNERS.includes(partner);
  ctlRows.push({ reporter: rep, year: r.period, economy: r.economy, trade_partner_code: partner, fats_layer: r.fats_layer, fats_employment_share_of_foreign_controlled_pct: r.fats_employment_share_of_foreign_controlled_pct, fats_status: r.fats_status,
    fdi_immediate_share_pct: r.fdi_immediate_share_of_inward_position_pct, fdi_ultimate_share_pct: r.fdi_ultimate_share_of_inward_position_pct,
    export_share_pct: inSel ? r6(pct(xp, xw)) : "", import_share_pct: inSel ? r6(pct(mp, mw)) : "", trade_status: inSel ? (xp === null && mp === null ? "no_cell" : "published") : "partner_not_acquired",
    note: "Four separate relationships: ultimate control of enterprises (FATS), immediate and ultimate FDI counterpart, trade destination/origin. Not comparable magnitudes; no ratio." });
}
csv("results/controller_vs_trade_partner.csv", ["reporter", "year", "economy", "trade_partner_code", "fats_layer", "fats_employment_share_of_foreign_controlled_pct", "fats_status", "fdi_immediate_share_pct", "fdi_ultimate_share_pct", "export_share_pct", "import_share_pct", "trade_status", "note"], ctlRows);

// ---------- 11. Mirror asymmetry inside the Atlas set ----------
const mirRows = [];
for (const a of REPS) for (const b of REPS) {
  if (a === b) continue;
  for (const y of ["2010", "2015", "2020", latest]) for (const c of ["TOTAL", "84", "85", "87"]) {
    const x = val(bq(a), a, b, c, "exports", y); const m = val(bq(b), b, a, c, "imports", y);
    if (x === null || m === null) continue;
    mirRows.push({ exporter: a, importer: b, year: y, product: c, exports_reported_by_exporter_eur: x, imports_reported_by_importer_eur: m, importer_over_exporter: r6(m / x),
      importer_partner_rule: a === "XS" || b === "XS" ? (b === "XS" ? "Serbian import partner rule not stated" : "extra-EU import: origin") : "intra-EU import: member state of consignment",
      note: "Both values kept; never averaged. CIF > FOB, timing, quasi-transit, thresholds and partner rules can explain differences." });
  }
}
csv("results/mirror_asymmetry.csv", ["exporter", "importer", "year", "product", "exports_reported_by_exporter_eur", "imports_reported_by_importer_eur", "importer_over_exporter", "importer_partner_rule", "note"], mirRows);

// ---------- 12. Cross-source checks: existing Comtrade China shares; SORS national totals ----------
const china = JSON.parse(fs.readFileSync(rel("public/research-data/china_trade_historical_series.json"), "utf8")).records;
const slugRep = Object.fromEntries(Object.entries(REPORTERS).map(([k, v]) => [v, k]));
const chinaRows = china.map((c) => {
  const rep = slugRep[c.country_slug]; const y = String(c.year);
  return { reporter: rep, year: y, comtrade_china_export_share_pct: c.china_export_share, comext_cn_export_share_pct: r2(pct(val(bq(rep), rep, "CN", "TOTAL", "exports", y), val(bq(rep), rep, "WORLD", "TOTAL", "exports", y))),
    comtrade_china_import_share_pct: c.china_import_share, comext_cn_import_share_pct: r2(pct(val(bq(rep), rep, "CN", "TOTAL", "imports", y), val(bq(rep), rep, "WORLD", "TOTAL", "imports", y))),
    note: "Existing admitted UN Comtrade (USD, reporter definitions) vs Eurostat Comext (EUR, Community concept). Both kept; differences not reconciled." };
});
csv("results/china_share_cross_source.csv", ["reporter", "year", "comtrade_china_export_share_pct", "comext_cn_export_share_pct", "comtrade_china_import_share_pct", "comext_cn_import_share_pct", "note"], chinaRows);

// SORS publishes 1701IND01 in million USD only; no exchange-rate source is acquired, so levels are not compared. The
// export/import coverage ratio is (approximately) currency-free and is set beside the Comext ratio for the same year.
{
  const recs = JSON.parse(readRaw(manifest.queries.sors_external_trade_totals.raw_file).toString("utf8"));
  const units = [...new Set(recs.map((r) => r.idJedinicaMere))];
  const get = (y, k) => recs.find((r) => r.god === y && r.mes === "00" && r.nVrPod === k)?.vrednost ?? null;
  const sorsCheck = YEARS.map((y) => {
    const sx = get(y, "Exports"); const sm = get(y, "Imports");
    const cx = val(bq("XS"), "XS", "WORLD", "TOTAL", "exports", y); const cm = val(bq("XS"), "XS", "WORLD", "TOTAL", "imports", y);
    if (sx === null && cx === null) return null;
    return { year: y, sors_exports_musd: sx ?? "", sors_imports_musd: sm ?? "", sors_export_import_ratio: sx && sm ? r6(sx / sm) : "", comext_exports_eur: cx ?? "", comext_imports_eur: cm ?? "",
      comext_export_import_ratio: cx && cm ? r6(cx / cm) : "", trade_system: Number(y) >= 2010 ? "SORS general (national) vs special (Comext)" : "SORS general vs Comext as transmitted before the special-trade change",
      note: "Ratios are approximately currency-free (annual vs monthly conversion differs); levels are in different currencies and are not compared." };
  }).filter(Boolean);
  csv("results/serbia_national_vs_comext.csv", ["year", "sors_exports_musd", "sors_imports_musd", "sors_export_import_ratio", "comext_exports_eur", "comext_imports_eur", "comext_export_import_ratio", "trade_system", "note"], sorsCheck);
  json("staged/sors_reference_fields.json", { dataset: "1701IND01", record_count: recs.length, fields: Object.keys(recs[0] ?? {}), units, years: [...new Set(recs.map((r) => r.god))].sort() });
}

// ---------- 13. Coverage matrix and common periods ----------
const GROUPS = { all_ten: REPS, eu_nine: REPS.filter((r) => r !== "XS"), visegrad_four: ["PL", "CZ", "SK", "HU"], visegrad_four_plus_austria_germany: ["PL", "CZ", "SK", "HU", "AT", "DE"],
  central_east_eu_seven: ["PL", "CZ", "SK", "HU", "SI", "HR", "RO"], visegrad_four_plus_serbia: ["PL", "CZ", "SK", "HU", "XS"], western_balkans_and_neighbours: ["HR", "SI", "HU", "RO", "XS"] };
const eligibleYears = (rep, flow) => YEARS.filter((y) => gate[`${rep}|${flow}|${y}`]?.eligible);
const publishedYears = (rep, flow) => YEARS.filter((y) => gate[`${rep}|${flow}|${y}`]);
const common = {};
for (const [g, mem] of Object.entries(GROUPS)) {
  common[g] = { members: mem };
  for (const flow of ["exports", "imports"]) {
    common[g][`hs2_product_shares_${flow}_published`] = YEARS.filter((y) => mem.every((r) => gate[`${r}|${flow}|${y}`]));
    common[g][`hs2_product_shares_${flow}_eligible`] = YEARS.filter((y) => mem.every((r) => gate[`${r}|${flow}|${y}`]?.eligible));
    common[g][`blocking_members_${flow}`] = Object.fromEntries(YEARS.map((y) => [y, mem.filter((r) => !gate[`${r}|${flow}|${y}`]?.eligible)]).filter(([, v]) => v.length));
  }
  common[g].rca_eu27_reference_eligible = common[g].hs2_product_shares_exports_eligible.filter((y) => refCompleteYears.includes(y));
}
json("results/common_periods.json", { rule: "A year is common when every member's reporter-year-flow passes the HS2 gate (identity ≤ 0.5 %, chapter 99 ≤ 5 %, comparable trade system). Overlapping calendar years alone are not sufficient.", eu27_reference_complete_years: refCompleteYears, groups: common });

const covRows = [];
for (const rep of REPS) for (const flow of ["exports", "imports"]) {
  const pub = publishedYears(rep, flow); const el = eligibleYears(rep, flow);
  const strat = YEARS.filter((y) => val(sq(rep, flow), rep, "WORLD", "TOTAL", flow, y) !== null);
  const cpa = YEARS.filter((y) => val("cpa_structure", rep, "WORLD", "TOTAL", flow, y) !== null);
  const bec = YEARS.filter((y) => val("bec4_enduse", rep, "WORLD", "TOTAL", flow, y) !== null);
  const span = (a) => (a.length ? `${a[0]}–${a.at(-1)} (${a.length})` : "none");
  covRows.push({ reporter: rep, reporter_slug: REPORTERS[rep], flow, hs2_published: span(pub), hs2_eligible: span(el), hs2_ineligible_years: pub.filter((y) => !el.includes(y)).map((y) => `${y}:${gate[`${rep}|${flow}|${y}`].reasons.join("+")}`).join(" "),
    strategic_hs46: span(strat), cpa_2_2: span(cpa), bec_rev4: span(bec), not_acquired: "monthly data; CN8; quantities for HS2; partners outside the selection; SITC; BEC Rev. 5",
    serbia_note: rep === "XS" ? "Comext reporter XS from 2005; special trade system transmitted from January 2010; national SORS publication uses the general trade system" : "" });
}
csv("coverage_matrix.csv", ["reporter", "reporter_slug", "flow", "hs2_published", "hs2_eligible", "hs2_ineligible_years", "strategic_hs46", "cpa_2_2", "bec_rev4", "not_acquired", "serbia_note"], covRows);
const md = ["# Ten-country coverage matrix — product-level merchandise trade (Eurostat Comext)", "",
  "Generated by `scripts/trade-structure-research/analyze-trade.mjs` from the archived responses. Years are annual reference years; counts in brackets. *Eligible* = passes the HS2 gate (chapter sum within 0.5 % of TOTAL, chapter 99 ≤ 5 %, comparable trade system).", "",
  "| Reporter | Flow | HS2 published | HS2 eligible | Ineligible years | Strategic HS4/6 | CPA 2.2 | BEC Rev.4 |", "|---|---|---|---|---|---|---|---|",
  ...covRows.map((r) => `| ${r.reporter_slug} (${r.reporter}) | ${r.flow} | ${r.hs2_published} | ${r.hs2_eligible} | ${r.hs2_ineligible_years || "—"} | ${r.strategic_hs46} | ${r.cpa_2_2} | ${r.bec_rev4} |`), "",
  "Serbia: Comext reporter code XS. Values exist from 2005; Serbia transmits the special trade system from January 2010 (Eurostat national metadata ext_go_detail_esms_rs), so 2005–2009 are kept but are not cross-country eligible. Serbia remains in every table.", "",
  `Distinctions: absent cell = no recorded or no disseminated trade (not zero); confidential trade = inside not-elsewhere-specified codes only (no cell-level flag in Comext); provisional = none (all years ≤ 2025 are final under Eurostat's revision policy, data final by October of the following year); genuine zero = a published 0, kept as published (${rows.filter((r) => r[7] === 0 && r[5] === "QUANTITY_KG").length} net-mass and ${rows.filter((r) => r[7] === 0 && r[5] === "VALUE_EUR").length} value cells in the staged acquisition); not applicable = HS chapter 77, codes outside their edition, and BEC Rev. 4 for Serbia (DS-059328 has EU reporters only).`, "",
  "## Common eligible years", "", "| Group | Members | Exports | Imports | EU27-reference RCA |", "|---|---|---|---|---|",
  ...Object.entries(common).map(([g, c]) => { const sp = (a) => (a.length ? `${a[0]}–${a.at(-1)} (${a.length})` : "none"); return `| ${g} | ${c.members.join(", ")} | ${sp(c.hs2_product_shares_exports_eligible)} | ${sp(c.hs2_product_shares_imports_eligible)} | ${sp(c.rca_eu27_reference_eligible)} |`; }), ""];
outputs["coverage_matrix_ten_country.md"] = `${md.join("\n")}`;

// ---------- 14. Dataset metadata (from the archived SDMX structures and response annotations) ----------
{
  const meta = {};
  for (const [d, s] of Object.entries(manifest.structures)) {
    const lists = parseCodelists(readRaw(s.raw_file).toString("utf8"));
    meta[d] = { name: s.name, layer: s.layer, structure_url: s.url, structure_sha256: s.raw_sha256, retrieved_at: s.retrieved_at, dissemination_timestamp_data: s.update_data,
      codelists: Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, v.length])),
      queries: manifest.query_order.filter((q) => manifest.queries[q].dataset === d).map((q) => ({ id: q, cells: manifest.queries[q].cells, raw_sha256: manifest.queries[q].raw_sha256, update_data: manifest.queries[q].update_data, metadata_url: manifest.queries[q].metadata_url })) };
  }
  meta["1701IND01"] = { name: "SORS External trade of goods", layer: "sors_national (reference)", url: manifest.queries.sors_external_trade_totals.url, raw_sha256: manifest.queries.sors_external_trade_totals.raw_sha256, retrieved_at: manifest.queries.sors_external_trade_totals.retrieved_at };
  json("dataset_metadata.json", { note: "Generated from docs/research-trade-structure/raw/ (archived structures and responses).", datasets: meta });
}

// ---------- 15. Summary ----------
const countBy = (arr, f) => arr.reduce((m, x) => { const k = f(x); m[k] = (m[k] ?? 0) + 1; return m; }, {});
json("results/summary.json", {
  staged_rows: rows.length, rows_by_query: countBy(rows, (r) => r[0]), rows_by_indicator: countBy(rows, (r) => r[5]),
  null_values: rows.filter((r) => r[7] === null).length,
  hs2_gates: { reporter_year_flows: Object.keys(gate).length, eligible: Object.values(gate).filter((g) => g.eligible).length, reasons: countBy(Object.values(gate).flatMap((g) => g.reasons), (x) => x) },
  product_share_rows: shareRows.length, rca_rows: rcaRows.length, eu27_reference_complete_years: refCompleteYears, reference_query_inconsistencies: refConsistency.length,
  bilateral_rows: bilRows.length, partner_concentration_rows: partnerConc.length, partner_point_eligible: partnerConc.filter((r) => r.point_value_eligible).length,
  strategic_rows: stratRows.length, bec_rows: becRows.length, bridge_rows: bridgeRows.length, controller_rows: ctlRows.length, mirror_rows: mirRows.length,
});

// ---------- write / check ----------
let failed = false;
for (const [name, text] of Object.entries(outputs)) {
  if (text === null) continue;
  const p = rel(`${OUT}/${name}`);
  if (check) { if (!fs.existsSync(p) || fs.readFileSync(p, "utf8") !== text) { console.error(`differs: ${name}`); failed = true; } continue; }
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text);
}
if (check) { if (failed) process.exit(1); console.log(JSON.stringify({ status: "pass", files: Object.values(outputs).filter(Boolean).length })); }
else console.log(JSON.stringify({ files: Object.keys(outputs).length, digest: sha(Buffer.from(Object.values(outputs).filter(Boolean).join(""))) }));
