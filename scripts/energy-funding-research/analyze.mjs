#!/usr/bin/env node
// Descriptive findings from the candidate energy and EU-funding stores (no model, no regression). Every ratio is an Atlas
// calculation from published cells of one table, one unit and one stage. Writes docs/research-energy-funding/results/findings.json.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const rel = (p) => path.join(root, p);
const load = (p) => JSON.parse(fs.readFileSync(rel(p), "utf8"));
const energy = load(".tmp-energy/candidate/energy_observations.json");
const funding = load(".tmp-energy/candidate/eu_funding_observations.json");
const gvc = load("src/data/gvc/gvc_figaro_observations.json");
const GEOS = ["DE", "AT", "PL", "CZ", "SK", "HU", "SI", "HR", "RO", "RS"];
const MS = GEOS.slice(0, 9);
const r1 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);

function index(store) {
  const m = new Map();
  for (const row of store.rows) {
    const key = row.slice(0, store.columns.length - 1).map((v, i) => store.dictionaries[store.columns[i]][v]);
    m.set(key.join("|"), Object.fromEntries(store.periods.map((p, j) => [String(p), row.at(-1)[j]])));
  }
  return m;
}
const E = index(energy), F = index(funding), G = index(gvc);
const e = (table, geo, measure, product, partner, unit, year) => E.get([table, geo, measure, product, partner, unit].join("|"))?.[year] ?? null;
const share = (a, b) => (a === null || b === null || b === 0 ? null : (100 * a) / b);

// 1. Import dependency (published %) and gross inland consumption mix (Atlas shares of KTOE).
const FUEL = { "C0000X0350-0370": "solid_fossil", G3000: "gas", O4000XBIO: "oil", N900H: "nuclear", RA000: "renewables_biofuels" };
const dependency = {}, gicMix = {}, production = {};
for (const g of GEOS) {
  dependency[g] = Object.fromEntries(["2000", "2010", "2019", "2022", "2024"].map((y) => [y, { total: r1(e("nrg_ind_id", g, "VALUE", "TOTAL", "-", "PC", y)), gas: r1(e("nrg_ind_id", g, "VALUE", "G3000", "-", "PC", y)) }]));
  gicMix[g] = Object.fromEntries(["2000", "2024"].map((y) => [y, Object.fromEntries(Object.entries(FUEL).map(([c, n]) => [n, r1(share(e("nrg_bal_c", g, "GIC", c, "-", "KTOE", y), e("nrg_bal_c", g, "GIC", "TOTAL", "-", "KTOE", y)))]))]));
  production[g] = Object.fromEntries(["2000", "2024"].map((y) => [y, r1(share(e("nrg_bal_c", g, "PPRD", "TOTAL", "-", "KTOE", y), e("nrg_bal_c", g, "GIC", "TOTAL", "-", "KTOE", y)))]));
}
// 2. Electricity generation mix (GWh shares of gross electricity production).
const POWER = { "C0000X0350-0370": "solid_fossil", G3000: "gas", N900H: "nuclear", RA100: "hydro", RA300: "wind", RA420: "solar_pv", "R5110-5150_W6000RI": "solid_biofuels" };
const power = {};
for (const g of GEOS) power[g] = Object.fromEntries(["2010", "2024"].map((y) => [y, Object.fromEntries(Object.entries(POWER).map(([c, n]) => [n, r1(share(e("nrg_bal_peh", g, "GEP", c, "-", "GWH", y), e("nrg_bal_peh", g, "GEP", "TOTAL", "-", "GWH", y)))]))]));
// 3. Renewable shares (published %).
const ren = {};
for (const g of GEOS) ren[g] = Object.fromEntries(["2005", "2015", "2024", "2025"].map((y) => [y, { overall: r1(e("nrg_ind_ren", g, "REN", "-", "-", "PC", y)), electricity: r1(e("nrg_ind_ren", g, "REN_ELC", "-", "-", "PC", y)) }]));
// 4. Gas supplier composition (TJ GCV, partner = country of ultimate origin as reported; NSP = not specified; *_OTH =
// regional aggregates some reporters use instead of named origins, so a zero Russia share there means "not identified", not "none").
const gas = {};
for (const g of GEOS) {
  gas[g] = {};
  for (const y of ["2010", "2015", "2020", "2021", "2022", "2023", "2024"]) {
    const total = e("nrg_ti_gas", g, "VALUE", "G3000", "TOTAL", "TJ_GCV", y);
    const parts = [];
    for (const [k, v] of E) {
      const [t, geo, , prod, partner, unit] = k.split("|");
      if (t === "nrg_ti_gas" && geo === g && prod === "G3000" && unit === "TJ_GCV" && partner !== "TOTAL" && v[y] > 0 && /^[A-Z]{2}$|^NSP$|_OTH$/.test(partner)) parts.push([partner, v[y]]);
    }
    parts.sort((a, b) => b[1] - a[1]);
    gas[g][y] = { total_tj: total, russia_pc: r1(share(e("nrg_ti_gas", g, "VALUE", "G3000", "RU", "TJ_GCV", y) ?? 0, total)), not_specified_pc: r1(share(e("nrg_ti_gas", g, "VALUE", "G3000", "NSP", "TJ_GCV", y) ?? 0, total)),
      aggregated_or_not_specified_pc: r1(share(parts.filter(([p]) => p === "NSP" || p.endsWith("_OTH")).reduce((a, [, v]) => a + v, 0), total)),
      top3: parts.slice(0, 3).map(([p, v]) => [p, r1(share(v, total))]) };
  }
}
// 5. Industrial energy exposure: industry share of final energy use, gas share of industrial energy, energy-intensive branches.
const INTENSIVE = ["FC_IND_IS_E", "FC_IND_CPC_E", "FC_IND_NMM_E", "FC_IND_NFM_E", "FC_IND_PPP_E"];
const industry = {};
for (const g of GEOS) industry[g] = Object.fromEntries(["2010", "2024"].map((y) => {
  const ind = e("nrg_bal_c", g, "FC_IND_E", "TOTAL", "-", "KTOE", y);
  const intensive = INTENSIVE.map((b) => e("nrg_bal_c", g, b, "TOTAL", "-", "KTOE", y));
  return [y, { industry_share_of_final_energy: r1(share(ind, e("nrg_bal_c", g, "FC_E", "TOTAL", "-", "KTOE", y))),
    gas_share_of_industry_energy: r1(share(e("nrg_bal_c", g, "FC_IND_E", "G3000", "-", "KTOE", y), ind)),
    electricity_share_of_industry_energy: r1(share(e("nrg_bal_c", g, "FC_IND_E", "E7000", "-", "KTOE", y), ind)),
    energy_intensive_branches_share: intensive.includes(null) ? null : r1(share(intensive.reduce((a, b) => a + b, 0), ind)),
    chemical_non_energy_use_ktoe: e("nrg_bal_c", g, "FC_IND_NE", "TOTAL", "-", "KTOE", y) }];
}));
// 6. Link to FIGARO: energy-intensive industries (C17, C19, C20, C23, C24) in gross exports at basic prices (fgte, MIO_EUR) — gross, not value added.
const gk = (geo, nace) => G.get(["naio_10_fgte", geo, "VALUE", nace, "TOTAL", "MIO_EUR"].join("|"))?.["2024"] ?? null;
const figaroLink = {};
for (const g of MS) { const tot = gk(g, "TOTAL"); const parts = ["C17", "C19", "C20", "C23", "C24"].map((n) => gk(g, n)); figaroLink[g] = parts.includes(null) ? null : r1(share(parts.reduce((a, b) => a + b, 0), tot)); }

// 7. EU funding stages (Atlas ratios within one stage family and programme period).
const f = (source, geo, pp, fund, stage, measure, basis, unit, period) => F.get([source, geo, pp, fund, stage, measure, basis, unit].join("|"))?.[period] ?? null;
const sumFunds = (funds, ...args) => { const v = funds.map((fd) => f(args[0], args[1], args[2], fd, ...args.slice(3))); return v.every((x) => x === null) ? null : v.reduce((a, b) => a + (b ?? 0), 0); };
const COH14 = ["ERDF", "CF", "ESF", "YEI", "YEI ESF Matching Component", "YEI Specific Allocation"], COH21 = ["ERDF", "CF", "ESF+", "JTF"];
const funds = {};
for (const g of MS) {
  const plan14 = sumFunds(COH14, "cohesion:gayr-92qh", g, "2014-2020", "allocation", "net_planned_eu_amount", "cumulative_at_year_end", "EUR", "2026");
  const paid14 = sumFunds(COH14, "cohesion:gayr-92qh", g, "2014-2020", "payment", "total_net_payments", "cumulative_at_year_end", "EUR", "2026");
  const plan21 = sumFunds(COH21, "cohesion:pbbz-hmfu", g, "2021-2027", "allocation", "actual_plan_eu_amt_latest_adop", "cumulative_at_year_end", "EUR", "2026");
  const paid21 = sumFunds(COH21, "cohesion:pbbz-hmfu", g, "2021-2027", "payment", "total_net_payments", "cumulative_at_year_end", "EUR", "2026");
  const eu21 = sumFunds(COH21, "cohesion:3git-md5z", g, "2021-2027", "allocation", "eu_amount", "position_at_reporting_cycle", "EUR", "2026-08");
  const dec21 = sumFunds(COH21, "cohesion:3git-md5z", g, "2021-2027", "project_selection", "decided_eu_notional", "position_at_reporting_cycle", "EUR", "2026-08");
  const spent21 = sumFunds(COH21, "cohesion:3git-md5z", g, "2021-2027", "declared_expenditure", "spent_eu_notional", "position_at_reporting_cycle", "EUR", "2026-08");
  const hist = {};
  for (const y of ["1995", "2000", "2005", "2010", "2015", "2020", "2022"]) {
    let s = null;
    for (const [k, v] of F) { const p = k.split("|"); if (p[0] === "cohesion:tc55-7ysv" && p[1] === g && v[y] !== null && v[y] !== undefined) s = (s ?? 0) + v[y]; }
    hist[y] = s === null ? null : r1(s / 1e6);
  }
  const rrf = (fin, y) => f("eurostat:gov_rrf_fa", g, "2021-2026", fin, "rrf_receipt", "NET:F2R_F4R:STK", "ratio", "PC_ALLOC", y);
  funds[g] = {
    cohesion_2014_2020: { planned_eu_bn: r1(plan14 / 1e9), paid_eu_bn: r1(paid14 / 1e9), payment_rate_pc: r1(share(paid14, plan14)) },
    cohesion_2021_2027: { planned_eu_bn: r1(plan21 / 1e9), paid_eu_bn: r1(paid21 / 1e9), payment_rate_pc: r1(share(paid21, plan21)),
      selected_eu_notional_rate_pc_2026_08: r1(share(dec21, eu21)), declared_eu_notional_rate_pc_2026_08: r1(share(spent21, eu21)) },
    historic_annual_payments_all_funds_mio_eur: hist,
    rrf_received_pc_of_allocation_end_2025: { grants: rrf("GRNT", "2025"), loans: rrf("LOAN", "2025") },
  };
}
const ipa = load("docs/research-energy-funding/ipa_serbia_records.json");
funds.RS = { ipa2_indicative_2014_2020_mio_eur: ipa.records.find((r) => r.id === "rs-ipa2-2014-2020-total").value_mio_eur,
  interreg_ipa_2021_2027_programmes: Object.values(funding.labels.interreg), cohesion: "not_applicable", rrf: "not_applicable" };

const out = { schema_version: "atlas-energy-funding-findings-v1", generated_from: { energy_store_sha256: load("docs/research-energy-funding/store_summary.json").energy.sha256, funding_store_sha256: load("docs/research-energy-funding/store_summary.json").eu_funding.sha256 },
  note: "Descriptive only. Shares other than nrg_ind_id and nrg_ind_ren percentages and Eurostat PC_ALLOC are Atlas calculations.",
  import_dependency_pc: dependency, primary_production_pc_of_gic: production, gross_inland_consumption_mix_pc: gicMix, electricity_mix_pc: power, renewable_share_pc: ren,
  gas_imports_by_origin: gas, industrial_energy_exposure: industry, figaro_energy_intensive_gross_export_share_2024_pc: figaroLink, eu_funding: funds };
fs.mkdirSync(rel("docs/research-energy-funding/results"), { recursive: true });
fs.writeFileSync(rel("docs/research-energy-funding/results/findings.json"), JSON.stringify(out, null, 1) + "\n");
console.log("findings written");
