#!/usr/bin/env node
// Descriptive analysis of the staged inward FATS layer (owner brief 2026-11-30). Reads the staged store rebuilt by
// acquire-eurostat-fats.mjs (--offline) and, read-only, the admitted FDI store src/data/fdi/fdi_observations.json.
// Writes only docs/research-fats/results/* and docs/research-fats/staged/*. No ranking, score, forecast or causal estimate.
//
// Share rule: a foreign-controlled share is computed only as foreign-controlled / all enterprises from the SAME Eurostat
// table, query, country, year, NACE code and additive variable (same unit, population, framework, publication). It is
// eligible for cross-country comparison only when (a) both cells carry a value, (b) neither carries Eurostat flag 'd'
// (definition differs), and (c) the table's all-enterprise total equals the SBS total for the same code, variable and year
// within 2 %. Shares are never computed across tables, frameworks or years, never against GDP or national accounts.
//   node scripts/fats-research/analyze-fats.mjs           write results
//   node scripts/fats-research/analyze-fats.mjs --check   fail if the versioned results differ from a rebuild
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GEOS, LAYERS, STORE_PATH, loadManifest, sha } from "./acquire-eurostat-fats.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const rel = (p) => path.join(root, p);
const OUT = "docs/research-fats/results";
const STAGED = "docs/research-fats/staged";
const FDI_STORE = "src/data/fdi/fdi_observations.json";
const check = process.argv.includes("--check");
const ORDER = ["DE", "AT", "PL", "CZ", "SK", "HU", "SI", "HR", "RO", "RS"];
export const GROUPS = {
  all_ten: ORDER, eu_nine: ORDER.filter((g) => g !== "RS"), eu_eight_excluding_poland: ORDER.filter((g) => !["RS", "PL"].includes(g)), visegrad_four: ["PL", "CZ", "SK", "HU"],
  visegrad_four_plus_austria_germany: ["PL", "CZ", "SK", "HU", "AT", "DE"], central_east_eu_seven: ["PL", "CZ", "SK", "HU", "SI", "HR", "RO"],
  visegrad_four_plus_serbia: ["PL", "CZ", "SK", "HU", "RS"],
};
const POP_TOLERANCE = 0.02;
// Layer → which control codes mean "all enterprises", "foreign-controlled", "domestic-controlled".
// WRL_REST in fats_activ/fats_ctrl is labelled "Rest of the world"; it equals WORLD − DOM in every published triple (checked
// below and recorded in summary.json), i.e. all foreign controllers.
const CODES = {
  ifats_ebs: { all: "WORLD", foreign: "WRL_REST", domestic: "DOM", total: "B-S_X_O_S94" },
  ifats_fats: { all: "WORLD", foreign: "WRL_X_REP", domestic: "CONTROL", total: "B-N_S95_X_K" },
  ifats_pre2008: { all: "WORLD", foreign: "WRL_X_REP", domestic: "CONTROL", total: "C-K_X_J" },
};
const ADDITIVE = new Set(["ENT_NR", "EMP_NR", "AV_MEUR", "NETTUR_MEUR", "VAL_OUT_MEUR", "EXPN_SAL_BEN_MEUR", "GRSINV_TNCA_MEUR", "PUR_MEUR",
  "V11110", "V16110", "V16130", "V12150", "V12110", "V12120", "V13310", "V15110"]);
const SBS_QUERY = { ifats_ebs: "sbs_ebs_totals", ifats_fats: "sbs_hist_totals" };
const CORE = { ifats_ebs: ["ENT_NR", "EMP_NR", "AV_MEUR", "NETTUR_MEUR"], ifats_fats: ["V11110", "V16110", "V12150", "V12110"], ifats_pre2008: ["V11110", "V16110", "V12150", "V12110"] };
const CONCEPT = { ENT_NR: "enterprises", V11110: "enterprises", EMP_NR: "persons_employed", V16110: "persons_employed", AV_MEUR: "value_added", V12150: "value_added",
  NETTUR_MEUR: "turnover", V12110: "turnover" };
// Industries examined (preserved separately; overlapping codes are never summed).
const INDUSTRY = {
  ifats_ebs: ["B-S_X_O_S94", "B", "C", "C10-C12", "C13-C15", "C16-C18", "C19", "C20", "C21", "C22_C23", "C24_C25", "C26", "C27", "C28", "C29_C30", "C31_C32", "C33", "D", "E", "F",
    "G-S_X_O_S94", "G", "H", "I", "J", "J62_J63", "K", "L", "M", "M69-M71", "M72", "N", "P", "Q", "R", "S95_S96"],
  ifats_fats: ["B-N_S95_X_K", "B", "C", "C10", "C11", "C12", "C13", "C14", "C15", "C16", "C17", "C18", "C19", "C20", "C21", "C22", "C23", "C24", "C25", "C26", "C27", "C28", "C29", "C30",
    "C31", "C32", "C33", "D", "E", "F", "G", "G45", "G46", "G47", "H", "I", "J", "J62", "K", "K64", "L", "M", "M70", "M72", "N", "S95"],
  ifats_pre2008: ["C-K_X_J", "C", "D", "DA", "DB", "DG", "DK", "DL", "DM", "E", "F", "G", "H", "I", "J", "K"],
};
const PRIORITY_ECONOMIES = ["DE", "AT", "NL", "LU", "US", "CN_X_HK", "KR", "JP", "FR", "IT", "CH", "UK"];

const csvCell = (v) => (v === null || v === undefined ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const toCsv = (header, rows) => [header, ...rows.map((r) => header.map((h) => r[h]))].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
const round = (x, d = 4) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
const flags = (r) => String(r?.obs_flag ?? "");

function load() {
  const store = JSON.parse(fs.readFileSync(rel(STORE_PATH), "utf8"));
  const idx = new Map();
  for (const r of store.records) idx.set(`${r.query_id}|${r.geo}|${r.period}|${r.nace}|${r.indicator_code}|${r.c_ctrl ?? "NA"}`, r);
  return { store, idx };
}

// Find a cell for a layer regardless of which split query carries it.
function finder(store, idx) {
  const byLayer = {};
  for (const [qid, q] of Object.entries(store.queries)) (byLayer[q.layer] ??= []).push(qid);
  return (layer, geo, period, nace, indic, ctrl) => {
    for (const qid of byLayer[layer] ?? []) {
      const r = idx.get(`${qid}|${geo}|${period}|${nace}|${indic}|${ctrl ?? "NA"}`);
      if (r) return r;
    }
    return null;
  };
}

const periodCache = new Map();
function periodsOf(store, layer) {
  if (!periodCache.has(layer)) periodCache.set(layer, [...new Set(store.records.filter((r) => r.layer === layer).map((r) => r.period))].sort());
  return periodCache.get(layer);
}
// Queries whose WORLD cells are the canonical all-enterprise totals of a layer (the detail tables repeat them).
const TOTAL_QUERIES = new Set(["activ_aggregate", "g1a08_totals_a", "g1a08_totals_b", "g1a03_aggregate"]);

export function analyze() {
  const { store, idx } = load();
  const get = finder(store, idx);
  const out = {};
  const summary = { generated_from: { staged_store_records: store.record_count, raw_manifest_sha256: sha(fs.readFileSync(rel("docs/research-fats/raw/manifest.json"))),
    fdi_store_sha256: sha(fs.readFileSync(rel(FDI_STORE))) }, identity_checks: {} };

  // ---- identities (reported, never corrected) ----
  for (const [layer, c] of Object.entries(CODES)) {
    let pass = 0; const fail = [];
    for (const r of store.records) {
      if (r.layer !== layer || !TOTAL_QUERIES.has(r.query_id) || r.c_ctrl !== c.all || r.value === null || !ADDITIVE.has(r.indicator_code)) continue;
      const f = get(layer, r.geo, r.period, r.nace, r.indicator_code, c.foreign); const d = get(layer, r.geo, r.period, r.nace, r.indicator_code, c.domestic);
      if (f?.value == null || d?.value == null) continue;
      if (Math.abs(f.value + d.value - r.value) <= Math.max(1, Math.abs(r.value) * 1e-6)) pass++; else fail.push(`${r.id}: ${r.value} vs ${f.value}+${d.value}`);
    }
    summary.identity_checks[`${layer}: ${c.all} = ${c.domestic} + ${c.foreign} (additive variables)`] = { pass, fail: fail.length, examples: fail.slice(0, 5) };
  }

  // ---- the same cell published in two tables of one layer (fats_ctrl vs fats_activ, fats_g1b_08 vs fats_g1a_08) ----
  for (const [detail, layer] of [["ctrl_detail", "ifats_ebs"], ["g1b08_detail", "ifats_fats"]]) {
    let same = 0; const diff = [];
    const others = Object.entries(store.queries).filter(([q, v]) => v.layer === layer && q !== detail).map(([q]) => q);
    for (const r of store.records) {
      if (r.query_id !== detail || r.value === null) continue;
      const o = others.map((q) => idx.get(`${q}|${r.geo}|${r.period}|${r.nace}|${r.indicator_code}|${r.c_ctrl}`)).find(Boolean);
      if (!o || o.value === null) continue;
      if (Math.abs(o.value - r.value) <= Math.max(0.5, Math.abs(r.value) * 1e-9)) same++; else diff.push(`${r.id}: ${r.value} vs ${o.id}: ${o.value}`);
    }
    summary.identity_checks[`${detail} cells equal the same cells in the other ${layer} tables`] = { pass: same, fail: diff.length, examples: diff.slice(0, 5) };
  }

  // ---- population check against SBS (same code, variable, year) ----
  const popRows = [];
  const popStatus = new Map();
  for (const [layer, sq] of Object.entries(SBS_QUERY)) {
    for (const r of store.records) {
      if (r.layer !== layer || !TOTAL_QUERIES.has(r.query_id) || r.c_ctrl !== "WORLD" || !CORE[layer].includes(r.indicator_code)) continue;
      const s = idx.get(`${sq}|${r.geo}|${r.period}|${r.nace}|${r.indicator_code}|NA`) ?? null;
      const ratio = r.value !== null && s?.value ? r.value / s.value : null;
      const status = r.value === null ? "fats_total_withheld" : !s ? "sbs_code_not_published" : s.value === null ? "sbs_withheld" : Math.abs(ratio - 1) <= POP_TOLERANCE ? "matches_sbs" : "differs_from_sbs";
      popStatus.set(`${layer}|${r.geo}|${r.period}|${r.nace}|${r.indicator_code}`, { status, ratio });
      if (INDUSTRY[layer].slice(0, 3).includes(r.nace) || r.nace === "C") popRows.push({ layer, country: GEOS[r.geo], geo: r.geo, period: r.period, nace: r.nace, indicator: r.indicator_code,
        fats_all_enterprises: r.value, fats_flag: r.obs_flag, sbs_total: s?.value ?? null, sbs_flag: s?.obs_flag ?? null, ratio: round(ratio), status, fats_id: r.id, sbs_id: s?.id ?? null });
    }
  }
  popRows.sort((a, b) => (a.layer + a.geo + a.nace + a.indicator + a.period < b.layer + b.geo + b.nace + b.indicator + b.period ? -1 : 1));
  out[`${OUT}/fats_sbs_population_check.csv`] = toCsv(["layer", "country", "geo", "period", "nace", "indicator", "fats_all_enterprises", "fats_flag", "sbs_total", "sbs_flag", "ratio", "status", "fats_id", "sbs_id"], popRows);
  summary.population_check = Object.fromEntries(Object.entries(Object.groupBy(popRows.filter((r) => ["B-S_X_O_S94", "B-N_S95_X_K"].includes(r.nace) && ["EMP_NR", "V16110"].includes(r.indicator)), (r) => `${r.layer}|${r.geo}`))
    .map(([k, rows]) => [k, rows.filter((r) => r.status !== "matches_sbs").map((r) => `${r.period}:${r.status}${r.ratio !== null ? `(${r.ratio})` : ""}`)]).filter(([, v]) => v.length));

  // ---- foreign-controlled shares ----
  const shareRows = [];
  for (const layer of Object.keys(CODES)) {
    const c = CODES[layer];
    for (const geo of ORDER) for (const period of periodsOf(store, layer)) for (const nace of INDUSTRY[layer]) for (const indic of CORE[layer]) {
      const all = get(layer, geo, period, nace, indic, c.all); const f = get(layer, geo, period, nace, indic, c.foreign);
      if (!all && !f) continue;
      const computed = all?.value != null && f?.value != null && all.value > 0;
      let pop = popStatus.get(`${layer}|${geo}|${period}|${nace}|${indic}`) ?? { status: layer === "ifats_pre2008" ? "no_sbs_check_pre2008" : "sbs_code_not_published", ratio: null };
      // SBS does not publish the combined FATS groupings (e.g. C29_C30): use the check of the parent section, labelled as such.
      if (pop.status === "sbs_code_not_published" && /^[B-S]\d/.test(nace)) {
        const parent = popStatus.get(`${layer}|${geo}|${period}|${nace[0]}|${indic}`);
        if (parent) pop = { status: parent.status === "matches_sbs" ? "matches_sbs_parent_section" : `parent_section_${parent.status}`, ratio: parent.ratio };
      }
      const dflag = /d/.test(flags(all)) || /d/.test(flags(f));
      const reason = !computed ? ([all, f].some((x) => x?.status === "confidential") ? "confidential_component" : "component_unavailable")
        : dflag ? "eurostat_flag_d_definition_differs" : !["matches_sbs", "matches_sbs_parent_section"].includes(pop.status) ? `population_${pop.status}` : null;
      shareRows.push({ layer, country: GEOS[geo], geo, period, nace, indicator: indic, concept: CONCEPT[indic],
        foreign_controlled: f?.value ?? null, foreign_flag: f?.obs_flag ?? null, all_enterprises: all?.value ?? null, all_flag: all?.obs_flag ?? null,
        share_pct: computed ? round((100 * f.value) / all.value, 2) : null, break_flag: /b/.test(flags(all)) || /b/.test(flags(f)) ? "b" : null,
        population_check: pop.status, population_ratio: round(pop.ratio), cross_country_eligible: computed && !reason, ineligibility_reason: reason,
        numerator_id: f?.id ?? null, denominator_id: all?.id ?? null });
    }
  }
  out[`${OUT}/foreign_control_shares.csv`] = toCsv(["layer", "country", "geo", "period", "nace", "indicator", "concept", "foreign_controlled", "foreign_flag", "all_enterprises", "all_flag",
    "share_pct", "break_flag", "population_check", "population_ratio", "cross_country_eligible", "ineligibility_reason", "numerator_id", "denominator_id"], shareRows);
  const shareIdx = new Map(shareRows.map((r) => [`${r.layer}|${r.geo}|${r.period}|${r.nace}|${r.indicator}`, r]));

  // ---- common periods (eligible shares only) ----
  const common = {};
  for (const layer of Object.keys(CODES)) for (const nace of INDUSTRY[layer]) for (const indic of CORE[layer]) {
    const per = periodsOf(store, layer);
    const key = `${layer}|${nace}|${indic}`;
    const entry = {};
    const at = (geo, p) => shareIdx.get(`${layer}|${geo}|${p}|${nace}|${indic}`);
    for (const [g, members] of Object.entries(GROUPS)) {
      const published = per.filter((p) => members.every((geo) => at(geo, p)?.share_pct != null));
      const eligible = per.filter((p) => members.every((geo) => at(geo, p)?.cross_country_eligible));
      const blocking = Object.fromEntries(members.map((geo) => [geo, published.filter((p) => !at(geo, p)?.cross_country_eligible).map((p) => `${p}:${at(geo, p)?.ineligibility_reason}`)]).filter(([, v]) => v.length));
      entry[g] = { published_common: published, eligible_common: eligible, blocking_members: blocking };
    }
    entry.per_country = Object.fromEntries(ORDER.map((geo) => [geo, { published: per.filter((p) => at(geo, p)?.share_pct != null), eligible: per.filter((p) => at(geo, p)?.cross_country_eligible) }]));
    if (Object.values(entry.per_country).some((v) => v.published.length)) common[key] = entry;
  }
  out[`${OUT}/common_periods.json`] = `{"rule":${JSON.stringify("published_common: years in which every member of the group has a computed foreign-controlled share for the same layer, NACE code and variable; eligible_common: the subset in which every member's share is cross-country eligible. Layers are never combined.")},\n"groups":${JSON.stringify(GROUPS)},\n"series":{\n${Object.entries(common).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}}\n`;

  // ---- country profile: latest eligible year per layer (headline business-economy and manufacturing) ----
  const profile = [];
  const shareGroups = Object.groupBy(shareRows.filter((r) => r.share_pct !== null), (r) => `${r.layer}|${r.geo}|${r.nace}|${r.indicator}`);
  for (const layer of ["ifats_ebs", "ifats_fats"]) for (const geo of ORDER) for (const nace of [CODES[layer].total, "C"]) for (const indic of CORE[layer]) {
    const rows = shareGroups[`${layer}|${geo}|${nace}|${indic}`] ?? [];
    const latest = rows.at(-1);
    const latestEligible = rows.filter((r) => r.cross_country_eligible).at(-1);
    profile.push({ layer, country: GEOS[geo], geo, nace, indicator: indic, concept: CONCEPT[indic], first_period: rows[0]?.period ?? null, latest_period: latest?.period ?? null,
      latest_share_pct: latest?.share_pct ?? null, latest_reason: latest?.ineligibility_reason ?? null, latest_eligible_period: latestEligible?.period ?? null,
      latest_eligible_share_pct: latestEligible?.share_pct ?? null, published_years: rows.length });
  }
  out[`${OUT}/country_profile_latest.csv`] = toCsv(["layer", "country", "geo", "nace", "indicator", "concept", "first_period", "latest_period", "latest_share_pct", "latest_reason",
    "latest_eligible_period", "latest_eligible_share_pct", "published_years"], profile);

  // ---- industry table: one reference year per layer (the latest year published for all ten / nine countries) ----
  const ind = [];
  for (const [layer, year] of [["ifats_ebs", "2024"], ["ifats_fats", "2020"]]) for (const nace of INDUSTRY[layer]) for (const indic of [CORE[layer][1], CORE[layer][2]]) {
    const row = { layer, period: year, nace, indicator: indic, concept: CONCEPT[indic] };
    for (const geo of ORDER) {
      const r = shareIdx.get(`${layer}|${geo}|${year}|${nace}|${indic}`);
      row[geo] = r?.share_pct ?? null;
      row[`${geo}_note`] = !r ? "unavailable" : r.share_pct === null ? r.ineligibility_reason : r.cross_country_eligible ? null : r.ineligibility_reason;
    }
    ind.push(row);
  }
  out[`${OUT}/industry_foreign_control_reference_years.csv`] = toCsv(["layer", "period", "nace", "indicator", "concept", ...ORDER.flatMap((g) => [g, `${g}_note`])], ind);

  // ---- EGI published shares and their reproduction from fats_g1a_08 / fats_activ ----
  const egi = [];
  for (const r of store.records.filter((x) => x.layer === "egi_ratio" && ["EMP_PC", "AV_PC"].includes(x.indicator_code))) {
    const indic = r.indicator_code === "EMP_PC" ? "V16110" : "V12150";
    const repro = Number(r.period) <= 2020 ? shareIdx.get(`ifats_fats|${r.geo}|${r.period}|B-N_S95_X_K|${indic}`) : null;
    egi.push({ country: GEOS[r.geo], geo: r.geo, period: r.period, indicator: r.indicator_code, egi_published_pct: r.value, egi_flag: r.obs_flag,
      fats_g1a_08_share_pct: repro?.share_pct ?? null, difference_pp: repro?.share_pct != null && r.value != null ? round(repro.share_pct - r.value, 2) : null,
      note: Number(r.period) >= 2021 ? "2021+: fats_activ publishes no B-N_S95_X_K aggregate, so the EGI value is not reproducible from the acquired FATS cells" : null, egi_id: r.id });
  }
  egi.sort((a, b) => (a.indicator + a.geo + a.period < b.indicator + b.geo + b.period ? -1 : 1));
  out[`${OUT}/egi_published_shares.csv`] = toCsv(["country", "geo", "period", "indicator", "egi_published_pct", "egi_flag", "fats_g1a_08_share_pct", "difference_pp", "note", "egi_id"], egi);
  const repro = egi.filter((r) => r.difference_pp !== null);
  summary.egi_reproduction = { compared: repro.length, within_0_5pp: repro.filter((r) => Math.abs(r.difference_pp) <= 0.5).length, max_abs_difference_pp: round(Math.max(...repro.map((r) => Math.abs(r.difference_pp))), 2) };

  // ---- controlling-economy structure (share of the foreign-controlled total, same table/year/variable) ----
  const ctrlRows = [];
  const ctrlSpecs = [
    { layer: "ifats_ebs", query: "ctrl_detail", nace: ["B-S_X_O_S94"], foreign: "WRL_REST" },
    { layer: "ifats_ebs", query: "activ_controlling", nace: ["C", "C26", "C27", "C28", "C29_C30", "C20", "G-S_X_O_S94", "J", "K"], foreign: "WRL_REST", denomQuery: "activ_aggregate" },
    { layer: "ifats_fats", query: "g1b08_detail", nace: ["B-N_S95_X_K"], foreign: "WRL_X_REP" },
  ];
  for (const s of ctrlSpecs) {
    const recs = store.records.filter((r) => r.query_id === s.query && s.nace.includes(r.nace) && ["EMP_NR", "V16110", "AV_MEUR", "V12150"].includes(r.indicator_code) && r.control_group === "single_economy");
    for (const r of recs) {
      const den = idx.get(`${s.denomQuery ?? s.query}|${r.geo}|${r.period}|${r.nace}|${r.indicator_code}|${s.foreign}`);
      const share = r.value != null && den?.value ? round((100 * r.value) / den.value, 2) : null;
      ctrlRows.push({ layer: s.layer, table: r.table, country: GEOS[r.geo], geo: r.geo, period: r.period, nace: r.nace, indicator: r.indicator_code, controlling_economy: r.c_ctrl,
        value: r.value, flag: r.obs_flag, status: r.status, foreign_controlled_total: den?.value ?? null, share_of_foreign_controlled_pct: share, id: r.id, denominator_id: den?.id ?? null });
    }
  }
  // Versioned selection: priority economies, plus every economy reaching ≥ 1 % of the foreign-controlled total in at least one
  // year for that country, table, NACE code and variable. The full detail stays in the staged store.
  const keep = new Set(ctrlRows.filter((r) => r.share_of_foreign_controlled_pct >= 1).map((r) => `${r.layer}|${r.geo}|${r.nace}|${r.indicator}|${r.controlling_economy}`));
  ctrlRows.splice(0, ctrlRows.length, ...ctrlRows.filter((r) => PRIORITY_ECONOMIES.includes(r.controlling_economy) || keep.has(`${r.layer}|${r.geo}|${r.nace}|${r.indicator}|${r.controlling_economy}`)));
  ctrlRows.sort((a, b) => (a.layer + a.geo + a.nace + a.indicator + a.period + a.controlling_economy < b.layer + b.geo + b.nace + b.indicator + b.period + b.controlling_economy ? -1 : 1));
  out[`${OUT}/controlling_economy_structure.csv`] = toCsv(["layer", "table", "country", "geo", "period", "nace", "indicator", "controlling_economy", "value", "flag", "status",
    "foreign_controlled_total", "share_of_foreign_controlled_pct", "id", "denominator_id"], ctrlRows);
  // Priority-economy coverage summary (employment, business-economy total)
  const ctrlCov = [];
  for (const [layer, nace, indic] of [["ifats_ebs", "B-S_X_O_S94", "EMP_NR"], ["ifats_fats", "B-N_S95_X_K", "V16110"]]) for (const geo of ORDER) for (const e of PRIORITY_ECONOMIES) {
    const rows = ctrlRows.filter((r) => r.layer === layer && r.geo === geo && r.nace === nace && r.indicator === indic && r.controlling_economy === e);
    if (!rows.length && !(layer === "ifats_fats" && geo === "RS")) { ctrlCov.push({ layer, geo, nace, indicator: indic, controlling_economy: e, published: "", confidential: "", unavailable_note: "no cell in the response" }); continue; }
    ctrlCov.push({ layer, geo, nace, indicator: indic, controlling_economy: e, published: rows.filter((r) => r.value !== null).map((r) => r.period).join(" "),
      confidential: rows.filter((r) => r.status === "confidential").map((r) => r.period).join(" "), unavailable_note: layer === "ifats_fats" && geo === "RS" ? "Serbia not in fats_g1b_08" : null });
  }
  out[`${OUT}/controlling_economy_coverage.csv`] = toCsv(["layer", "geo", "nace", "indicator", "controlling_economy", "published", "confidential", "unavailable_note"], ctrlCov);

  // ---- FDI (admitted store, read-only) beside FATS ----
  const fdi = JSON.parse(fs.readFileSync(rel(FDI_STORE), "utf8"));
  const fidx = new Map(fdi.records.map((r) => [r.id, r]));
  const fv = (id) => fidx.get(id) ?? null;
  const recon = [];
  for (const geo of ORDER) {
    const years = [...new Set([...periodsOf(store, "ifats_fats"), ...periodsOf(store, "ifats_ebs")])].filter((y) => Number(y) >= 2013);
    for (const y of years) {
      const layer = Number(y) <= 2020 ? "ifats_fats" : "ifats_ebs";
      const tot = CODES[layer].total; const emp = layer === "ifats_fats" ? "V16110" : "EMP_NR"; const va = layer === "ifats_fats" ? "V12150" : "AV_MEUR";
      const se = shareIdx.get(`${layer}|${geo}|${y}|${tot}|${emp}`); const sv = shareIdx.get(`${layer}|${geo}|${y}|${tot}|${va}`); const sm = shareIdx.get(`${layer}|${geo}|${y}|C|${va}`);
      const pos = fv(`indicators:${geo}:${y}:TOTAL:SGDP:DI__D__F:WRL_REST`); const posN = fv(`indicators:${geo}:${y}:NSPE:SGDP:DI__D__F:WRL_REST`);
      const posC = fv(`pos_activity:${geo}:${y}:IMM:C:NI:TOTAL:DI__D__F:WRL_REST`); const posAll = fv(`pos_activity:${geo}:${y}:IMM:FDI:NI:TOTAL:DI__D__F:WRL_REST`);
      const fcC = get(layer, geo, y, "C", va, CODES[layer].foreign);
      if (!se && !pos) continue;
      recon.push({ country: GEOS[geo], geo, period: y, fats_layer: layer, fats_total_code: tot,
        fats_foreign_employment_share_pct: se?.share_pct ?? null, fats_employment_eligible: se?.cross_country_eligible ?? null,
        fats_foreign_value_added_share_pct: sv?.share_pct ?? null, fats_value_added_eligible: sv?.cross_country_eligible ?? null,
        fats_foreign_manufacturing_value_added_share_pct: sm?.share_pct ?? null,
        fats_foreign_manufacturing_value_added_meur: fcC?.value ?? null, fats_foreign_manufacturing_value_added_flag: fcC?.obs_flag ?? null,
        fdi_inward_position_pct_gdp: pos?.value ?? null, fdi_inward_position_pct_gdp_status: pos?.status ?? (pos ? null : "not_in_store"),
        fdi_inward_position_excl_spe_pct_gdp: posN?.value ?? null, fdi_inward_position_excl_spe_status: posN?.status ?? (posN ? null : "not_in_store"),
        fdi_inward_position_manufacturing_meur: posC?.value ?? null, fdi_inward_position_manufacturing_status: posC?.status ?? (posC ? null : "not_in_store"),
        fdi_inward_position_all_activities_meur: posAll?.value ?? null,
        note: "Side by side only. FATS counts enterprise activity under ultimate foreign control (>50 % of votes); FDI positions are cross-border financial claims (≥10 % of votes) at the immediate counterpart. No ratio between the two is computed.",
        fats_ids: [se?.numerator_id, se?.denominator_id, sv?.numerator_id, sm?.numerator_id].filter(Boolean).join(" "),
        fdi_ids: [pos?.id, posN?.id, posC?.id, posAll?.id].filter(Boolean).join(" ") });
    }
  }
  out[`${OUT}/fdi_fats_side_by_side.csv`] = toCsv(["country", "geo", "period", "fats_layer", "fats_total_code", "fats_foreign_employment_share_pct", "fats_employment_eligible",
    "fats_foreign_value_added_share_pct", "fats_value_added_eligible", "fats_foreign_manufacturing_value_added_share_pct", "fats_foreign_manufacturing_value_added_meur",
    "fats_foreign_manufacturing_value_added_flag", "fdi_inward_position_pct_gdp", "fdi_inward_position_pct_gdp_status", "fdi_inward_position_excl_spe_pct_gdp",
    "fdi_inward_position_excl_spe_status", "fdi_inward_position_manufacturing_meur", "fdi_inward_position_manufacturing_status", "fdi_inward_position_all_activities_meur",
    "note", "fats_ids", "fdi_ids"], recon);

  // ---- FDI counterpart economy (immediate / ultimate investor) beside FATS controlling economy, same year ----
  const cp = [];
  for (const geo of ORDER) for (const y of periodsOf(store, "ifats_ebs").concat(periodsOf(store, "ifats_fats"))) {
    const layer = Number(y) <= 2020 ? "ifats_fats" : "ifats_ebs";
    if (Number(y) < 2013) continue;
    const ctrlQ = layer === "ifats_ebs" ? "ctrl_detail" : "g1b08_detail"; const tot = CODES[layer].total; const emp = layer === "ifats_fats" ? "V16110" : "EMP_NR";
    const den = idx.get(`${ctrlQ}|${geo}|${y}|${tot}|${emp}|${CODES[layer].foreign}`);
    const imm = fv(`pos_partner:${geo}:${y}:IMM:FDI:NI:TOTAL:DI__D__F:WRL_REST`); const ult = fv(`pos_partner:${geo}:${y}:ULT:FDI:NI:TOTAL:DI__D__F:WRL_REST`);
    for (const e of PRIORITY_ECONOMIES) {
      const c = idx.get(`${ctrlQ}|${geo}|${y}|${tot}|${emp}|${e}`);
      const pi = fv(`pos_partner:${geo}:${y}:IMM:FDI:NI:TOTAL:DI__D__F:${e}`); const pu = fv(`pos_partner:${geo}:${y}:ULT:FDI:NI:TOTAL:DI__D__F:${e}`);
      if (!c && !pi && !pu) continue;
      const pct = (a, b) => (a?.value != null && b?.value ? round((100 * a.value) / b.value, 2) : null);
      cp.push({ country: GEOS[geo], geo, period: y, economy: e, fats_layer: layer,
        fats_employment_share_of_foreign_controlled_pct: pct(c, den), fats_status: c?.status ?? "no_cell",
        fdi_immediate_share_of_inward_position_pct: pct(pi, imm), fdi_immediate_status: pi?.status ?? "no_cell",
        fdi_ultimate_share_of_inward_position_pct: pct(pu, ult), fdi_ultimate_status: pu?.status ?? "no_cell",
        fdi_immediate_total_status: imm?.status ?? "no_cell", fdi_ultimate_total_status: ult?.status ?? "no_cell", fats_total_status: den?.status ?? "no_cell",
        fats_id: c?.id ?? null, fdi_ids: [pi?.id, pu?.id].filter(Boolean).join(" ") });
    }
  }
  out[`${OUT}/counterpart_vs_controlling_economy.csv`] = toCsv(["country", "geo", "period", "economy", "fats_layer", "fats_employment_share_of_foreign_controlled_pct", "fats_status",
    "fdi_immediate_share_of_inward_position_pct", "fdi_immediate_status", "fdi_ultimate_share_of_inward_position_pct", "fdi_ultimate_status",
    "fdi_immediate_total_status", "fdi_ultimate_total_status", "fats_total_status", "fats_id", "fdi_ids"], cp);

  // ---- framework break: last FATS-Regulation year next to first EBS year (never joined) ----
  const brk = [];
  for (const geo of ORDER) for (const [n20, n21] of [["B-N_S95_X_K", "B-S_X_O_S94"], ["C", "C"], ["C26", "C26"], ["C27", "C27"], ["C28", "C28"]]) for (const [i20, i21] of [["V16110", "EMP_NR"], ["V12150", "AV_MEUR"]]) {
    const a = shareIdx.get(`ifats_fats|${geo}|2020|${n20}|${i20}`); const b = shareIdx.get(`ifats_ebs|${geo}|2021|${n21}|${i21}`);
    brk.push({ country: GEOS[geo], geo, concept: CONCEPT[i21], nace_2020: n20, share_2020_pct: a?.share_pct ?? null, flag_2020: [a?.all_flag, a?.foreign_flag].filter(Boolean).join("/") || null,
      nace_2021: n21, share_2021_pct: b?.share_pct ?? null, flag_2021: [b?.all_flag, b?.foreign_flag].filter(Boolean).join("/") || null,
      note: n20 === n21 ? "same NACE code, different legal framework (Reg. 716/2007 → EBS 2019/2152)" : "different population: B-N_S95_X_K (excl. K) vs B-S_X_O_S94 (incl. K, L, P–R, S96)" });
  }
  out[`${OUT}/framework_break_2020_2021.csv`] = toCsv(["country", "geo", "concept", "nace_2020", "share_2020_pct", "flag_2020", "nace_2021", "share_2021_pct", "flag_2021", "note"], brk);

  // ---- coverage matrix: country × layer × indicator × NACE × control group × year ----
  const cov = [];
  const layerTables = { ifats_ebs: ["fats_activ", "fats_ctrl"], ifats_fats: ["fats_g1a_08", "fats_g1b_08"], ifats_pre2008: ["fats_g1a_03"] };
  const geoInDataset = loadGeoCoverage();
  const covNace = { ifats_ebs: ["B-S_X_O_S94", "C", "C20", "C26", "C27", "C28", "C29_C30", "G-S_X_O_S94", "K"], ifats_fats: ["B-N_S95_X_K", "C", "C20", "C26", "C27", "C28", "C29", "C30", "G", "K"],
    ifats_pre2008: ["C-K_X_J", "D", "DL", "DM"] };
  for (const layer of Object.keys(CODES)) for (const geo of ORDER) for (const nace of covNace[layer]) for (const indic of CORE[layer]) for (const grp of ["all", "foreign", "domestic"]) for (const y of periodsOf(store, layer)) {
    const r = get(layer, geo, y, nace, indic, CODES[layer][grp]);
    const inDs = layerTables[layer].some((t) => geoInDataset[t]?.includes(geo));
    const state = r ? (r.value === null ? (r.status === "confidential" ? "confidential" : r.status === "not_applicable" ? "not_applicable" : r.status === "not_for_publication" ? "not_for_publication" : "unavailable")
      : /p/.test(flags(r)) ? "provisional" : /r/.test(flags(r)) ? "revised" : "published") : "unavailable";
    const sh = grp === "foreign" ? shareIdx.get(`${layer}|${geo}|${y}|${nace}|${indic}`) : null;
    cov.push({ country: GEOS[geo], geo, layer, framework: LAYERS[layer].framework, period: y, indicator: indic, concept: CONCEPT[indic], nace, control_group: grp,
      state, flag: r?.obs_flag ?? null, reason: r ? null : inDs ? "cell absent from the published table" : "country not covered by the dataset",
      comparability: grp === "foreign" ? (sh?.cross_country_eligible ? "eligible" : sh?.ineligibility_reason ?? "no_share") : null });
  }
  out[`docs/research-fats/coverage_matrix.csv`] = toCsv(["country", "geo", "layer", "framework", "period", "indicator", "concept", "nace", "control_group", "state", "flag", "reason", "comparability"], cov);
  summary.coverage_state_counts = Object.fromEntries(Object.entries(Object.groupBy(cov, (r) => r.state)).map(([k, v]) => [k, v.length]));

  // ---- markdown ten-country matrix (business-economy employment share and manufacturing value-added share) ----
  out[`docs/research-fats/coverage_matrix_ten_country.md`] = markdownMatrix(shareRows, store, ctrlCov, common);

  // ---- summary ----
  summary.record_counts = { total: store.record_count, by_layer: Object.fromEntries(Object.entries(Object.groupBy(store.records, (r) => r.layer)).map(([k, v]) => [k, v.length])),
    by_status: Object.fromEntries(Object.entries(Object.groupBy(store.records, (r) => r.status)).map(([k, v]) => [k, v.length])),
    with_value: store.records.filter((r) => r.value !== null).length, by_country_with_value: Object.fromEntries(ORDER.map((g) => [g, store.records.filter((r) => r.geo === g && r.value !== null).length])) };
  summary.shares = { computed: shareRows.filter((r) => r.share_pct !== null).length, cross_country_eligible: shareRows.filter((r) => r.cross_country_eligible).length,
    ineligible_by_reason: Object.fromEntries(Object.entries(Object.groupBy(shareRows.filter((r) => !r.cross_country_eligible), (r) => r.ineligibility_reason)).map(([k, v]) => [k, v.length])) };
  const headline = (layer, nace, indic) => Object.fromEntries(Object.entries(common[`${layer}|${nace}|${indic}`] ?? {}).filter(([k]) => k !== "per_country").map(([g, v]) => [g, { published_common: v.published_common, eligible_common: v.eligible_common }]));
  summary.common_periods_headline = { "ifats_ebs|B-S_X_O_S94|EMP_NR": headline("ifats_ebs", "B-S_X_O_S94", "EMP_NR"), "ifats_ebs|C|AV_MEUR": headline("ifats_ebs", "C", "AV_MEUR"),
    "ifats_fats|B-N_S95_X_K|V16110": headline("ifats_fats", "B-N_S95_X_K", "V16110"), "ifats_fats|C|V12150": headline("ifats_fats", "C", "V12150") };
  out[`${OUT}/summary.json`] = JSON.stringify(summary, null, 1) + "\n";

  // ---- dataset metadata (from the archived dataflows and content constraints) ----
  const manifest = loadManifest();
  const TABLE_INFO = {
    fats_activ: ["ifats_ebs", "Eurostat inward FATS; source data: national SBS surveys/administrative sources, UCI attribution from business registers, FDI registers, surveys and the EuroGroups Register"],
    fats_ctrl: ["ifats_ebs", "as fats_activ; business-economy total by detailed country of control"],
    fats_g1a_08: ["ifats_fats", "Eurostat inward FATS (historical, Reg. 716/2007)"], fats_g1b_08: ["ifats_fats", "as fats_g1a_08; business-economy total by detailed country of control"],
    fats_g1a_03: ["ifats_pre2008", "Eurostat inward FATS (historical, NACE Rev. 1.1)"],
    egi_em1: ["egi_ratio", "Eurostat economic globalisation indicator: share of persons employed in foreign-controlled enterprises"],
    egi_va1: ["egi_ratio", "Eurostat economic globalisation indicator: share of value added of foreign-controlled enterprises"],
    sbs_ovw_act: ["sbs_ebs", "Eurostat SBS (EBS), used only for the population check"], sbs_na_sca_r2: ["sbs_hist", "Eurostat SBS (historical), used only for the population check"],
  };
  const meta = Object.entries(manifest.tables).map(([t, info]) => {
    const recs = store.records.filter((r) => r.table === t);
    const flagsSeen = Object.fromEntries(Object.entries(Object.groupBy(recs.filter((r) => r.obs_flag), (r) => r.obs_flag)).map(([k, v]) => [k, v.length]).sort());
    const [layer, note] = TABLE_INFO[t];
    const c = manifest.constraints[t];
    return { dataset_id: t, title: info.name, doi: info.doi, doi_url: info.doi ? `https://doi.org/${info.doi}` : null, institution: "Eurostat (European Commission); national data compiled by the national statistical institutes",
      layer, ...LAYERS[layer], note, reference_periods_in_dataset: `${info.oldest}–${info.latest}`, update_data: info.update_data, update_structure: info.update_structure,
      atlas_countries_in_dataset: ORDER.filter((g) => c.geo.includes(g)), atlas_countries_not_in_dataset: ORDER.filter((g) => !c.geo.includes(g)), dimension_sizes: c.dimension_sizes,
      acquired_queries: Object.entries(manifest.queries).filter(([, q]) => q.table === t).map(([q]) => q), records_acquired: recs.length,
      records_with_value: recs.filter((r) => r.value !== null).length, flags_observed: flagsSeen,
      flag_legend: { C: "confidential (published empty)", d: "definition differs", b: "break in time series", p: "provisional", u: "low reliability", e: "estimated" },
      dataflow_sha256: info.dataflow_sha256, constraint_sha256: c.sha256, retrieved_at: info.retrieved_at };
  });
  out[`docs/research-fats/dataset_metadata.json`] = JSON.stringify({ schema_version: "atlas-fats-dataset-metadata-v1", generated_by: "scripts/fats-research/analyze-fats.mjs", datasets: meta }, null, 1) + "\n";

  // ---- staged coverage (per series family) ----
  const fam = Object.groupBy(store.records, (r) => `${r.layer}|${r.table}|${r.indicator_code}|${r.nace}|${r.control_group ?? "NA"}|${r.geo}`);
  const famRows = Object.entries(fam).filter(([k]) => /\|(all_enterprises|foreign_controlled|rest_of_world|domestic_controlled|NA)\|/.test(k)).map(([k, rows]) => {
    const [layer, table, indicator, nace, group, geo] = k.split("|");
    const vals = rows.filter((r) => r.value !== null).map((r) => r.period).sort();
    return { layer, table, indicator, nace, control_group: group, geo, first: vals[0] ?? null, last: vals.at(-1) ?? null, published: vals.length,
      confidential: rows.filter((r) => r.status === "confidential").map((r) => r.period).sort().join(" "), flagged_d: rows.filter((r) => /d/.test(flags(r))).map((r) => r.period).sort().join(" ") };
  }).sort((a, b) => (Object.values(a).join("|") < Object.values(b).join("|") ? -1 : 1));
  out[`${STAGED}/fats_series_coverage.csv`] = toCsv(["layer", "table", "indicator", "nace", "control_group", "geo", "first", "last", "published", "confidential", "flagged_d"], famRows);
  return out;
}

function loadGeoCoverage() {
  // Geo lists from the archived dataflow content constraints (docs/research-fats/raw/constraint_*.xml).
  const m = loadManifest();
  const res = {};
  for (const [t, info] of Object.entries(m.constraints ?? {})) res[t] = info.geo;
  return res;
}

function markdownMatrix(shareRows, store, ctrlCov, common) {
  const L = [];
  const cell = (r) => (!r ? "—" : r.share_pct === null ? (r.ineligibility_reason === "confidential_component" ? "C" : "—") : `${r.share_pct.toFixed(1)}${r.cross_country_eligible ? "" : "*"}`);
  const idx = new Map(shareRows.map((r) => [`${r.layer}|${r.geo}|${r.period}|${r.nace}|${r.indicator}`, r]));
  L.push("# Ten-country coverage: foreign-controlled enterprises (inward FATS)", "",
    "Generated by `scripts/fats-research/analyze-fats.mjs` from the staged Eurostat responses. Values are foreign-controlled shares (%) of the same table's all-enterprise total, same year, NACE code and variable.",
    "`*` = published but not eligible for cross-country comparison (Eurostat flag `d`, or the table's all-enterprise total differs from SBS by more than 2 % — for groupings SBS does not publish, the parent NACE section is checked). `C` = a component is confidential. `—` = unavailable (not published, or country not covered by the dataset). Missing values are never zero.", "",
    "The three framework layers are separate tables and are never joined into one line.", "");
  const block = (title, layer, nace, indic) => {
    const per = periodsOf(store, layer);
    L.push(`## ${title}`, "", `Layer \`${layer}\` (${LAYERS[layer].framework}); NACE \`${nace}\`; variable \`${indic}\`.`, "");
    L.push(`| Country | ${per.join(" | ")} |`, `|---|${per.map(() => "---:").join("|")}|`);
    for (const geo of ORDER) L.push(`| ${GEOS[geo]} | ${per.map((p) => cell(idx.get(`${layer}|${geo}|${p}|${nace}|${indic}`))).join(" | ")} |`);
    const c = common[`${layer}|${nace}|${indic}`];
    if (c) {
      const fmt = (v) => v.join(", ") || "none";
      L.push("", "| Group | Common published years | Common eligible years |", "|---|---|---|");
      for (const g of Object.keys(GROUPS)) L.push(`| ${g} | ${fmt(c[g].published_common)} | ${fmt(c[g].eligible_common)} |`);
    }
    L.push("");
  };
  block("Persons employed in foreign-controlled enterprises, business economy, 2021+", "ifats_ebs", "B-S_X_O_S94", "EMP_NR");
  block("Value added of foreign-controlled enterprises, business economy, 2021+", "ifats_ebs", "B-S_X_O_S94", "AV_MEUR");
  block("Value added of foreign-controlled enterprises, manufacturing (C), 2021+", "ifats_ebs", "C", "AV_MEUR");
  block("Value added of foreign-controlled enterprises, motor vehicles and other transport (C29_C30), 2021+", "ifats_ebs", "C29_C30", "AV_MEUR");
  block("Persons employed in foreign-controlled enterprises, business economy excl. K, 2008–2020", "ifats_fats", "B-N_S95_X_K", "V16110");
  block("Value added of foreign-controlled enterprises, business economy excl. K, 2008–2020", "ifats_fats", "B-N_S95_X_K", "V12150");
  block("Value added of foreign-controlled enterprises, manufacturing (C), 2008–2020", "ifats_fats", "C", "V12150");
  block("Value added of foreign-controlled enterprises, motor vehicles (C29), 2008–2020", "ifats_fats", "C29", "V12150");
  block("Persons employed in foreign-controlled enterprises, C–K excl. J (NACE Rev. 1.1), 2003–2007 (reference layer)", "ifats_pre2008", "C-K_X_J", "V16110");
  L.push("## Controlling-economy coverage (persons employed, business-economy total)", "", "Years with a published cell. EBS layer from `fats_ctrl`, 2008–2020 layer from `fats_g1b_08`.", "");
  const econ = [...new Set(ctrlCov.map((r) => r.controlling_economy))];
  for (const layer of ["ifats_ebs", "ifats_fats"]) {
    L.push(`### ${layer}`, "", `| Country | ${econ.join(" | ")} |`, `|---|${econ.map(() => "---").join("|")}|`);
    for (const geo of ORDER) L.push(`| ${GEOS[geo]} | ${econ.map((e) => { const r = ctrlCov.find((x) => x.layer === layer && x.geo === geo && x.controlling_economy === e); if (!r || r.unavailable_note === "Serbia not in fats_g1b_08") return "—"; const y = r.published.split(" ").filter(Boolean); return y.length ? `${y[0]}–${y.at(-1)} (${y.length})${r.confidential ? " C" : ""}` : r.confidential ? "C" : "—"; }).join(" | ")} |`);
    L.push("");
  }
  return L.join("\n") + "\n";
}

function main() {
  const out = analyze();
  if (check) {
    const stale = Object.entries(out).filter(([p, c]) => !fs.existsSync(rel(p)) || fs.readFileSync(rel(p), "utf8") !== c).map(([p]) => p);
    if (stale.length) { console.error(`stale FATS results: ${stale.join(", ")}`); process.exit(1); }
    console.log(`fats results reproducible: ${Object.keys(out).length} files`);
    return;
  }
  for (const [p, c] of Object.entries(out)) { fs.mkdirSync(path.dirname(rel(p)), { recursive: true }); fs.writeFileSync(rel(p), c); }
  console.log(`wrote ${Object.keys(out).length} FATS result files`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
