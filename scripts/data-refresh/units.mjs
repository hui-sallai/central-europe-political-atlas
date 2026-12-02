// Registered official descriptive-data refresh units. A unit = one existing acquisition script, the canonical stores it
// maintains, and its write-set (companion files and raw archives that must be applied together so the offline-rebuild
// validators keep matching). Anything a staged run changes outside its unit's write-set is an unregistered side effect.
//
// Only sources already registered in the pipeline appear here (Eurostat, ECB/BIS via the macro-driver pipeline, SORS via
// the Serbia audit + mapping registry). Adding a source family is a separate, owner-approved change.

import { firstIngestionPaths } from "../fats-research/refresh-admission.mjs";
import { firstIngestionPaths as tradeFirstIngestionPaths } from "../trade-structure-research/refresh-admission.mjs";
import { firstIngestionPaths as gvcFirstIngestionPaths } from "../gvc-research/refresh-admission.mjs";
import { firstIngestionPaths as energyFirstIngestionPaths } from "../energy-funding-research/refresh-admission-energy.mjs";
import { firstIngestionPaths as fundingFirstIngestionPaths } from "../energy-funding-research/refresh-admission-funding.mjs";

export const UNITS = {
  // Owner approval 2026-12-02 ("批准纳入候选数据库", docs/research-energy-funding/admission_proposal.json item A): the bounded
  // energy and EU-funding candidates as two new descriptive stores. One offline first ingestion each from the hash-pinned archive.
  "eurostat-energy": {
    label: "Eurostat energy statistics (balances, electricity mix, renewables, import dependency, gas imports by origin, intensity), annual", family: "Eurostat",
    command: ["node", "scripts/energy-funding-research/refresh-admission-energy.mjs"], offline: { flag: "--offline" },
    stores: [{ path: "src/data/energy/energy_observations.json", kind: "energy_balance" }],
    manifest: "src/data/energy/energy_manifest.json", writeSet: energyFirstIngestionPaths, modelLinked: [],
    validators: ["node scripts/energy-funding-research/refresh-admission-energy.mjs --check-present"],
    note: "One bounded, offline first ingestion. No live or automatic refresh, public mirror or presentation is authorized.",
  },
  "eu-funding": {
    label: "EU funding stages (cohesion allocations, selection, expenditure and payments; Eurostat RRF receipts and uses; Serbia IPA II)", family: "European Commission / Eurostat",
    command: ["node", "scripts/energy-funding-research/refresh-admission-funding.mjs"], offline: { flag: "--offline" },
    stores: [{ path: "src/data/eu-funding/eu_funding_observations.json", kind: "eu_funding_stages" }],
    manifest: "src/data/eu-funding/eu_funding_manifest.json", writeSet: fundingFirstIngestionPaths, modelLinked: [],
    validators: ["node scripts/energy-funding-research/refresh-admission-funding.mjs --check-present"],
    note: "One bounded, offline first ingestion. No live or automatic refresh, public mirror or presentation is authorized.",
  },
  // Owner approval 2026-12-02 ("批准纳入候选数据库", docs/research-gvc/admission_proposal.json item A): the bounded FIGARO
  // value-added candidate as a new descriptive store. One offline first ingestion from the hash-pinned research archive.
  "eurostat-figaro-gvc": {
    label: "Eurostat FIGARO application tables (value added in exports, GVC participation, partner exposure), annual", family: "Eurostat",
    command: ["node", "scripts/gvc-research/refresh-admission.mjs"], offline: { flag: "--offline" },
    stores: [{ path: "src/data/gvc/gvc_figaro_observations.json", kind: "gvc_value_added" }],
    manifest: "src/data/gvc/gvc_manifest.json", writeSet: gvcFirstIngestionPaths, modelLinked: [],
    validators: ["node scripts/gvc-research/refresh-admission.mjs --check-present"],
    note: "One bounded, offline first ingestion. No live or automatic annual refresh, public mirror or presentation is authorized.",
  },
  // Owner approval 2026-12-01 ("批准纳入候选数据库", docs/research-trade-structure/admission_proposal.json): the bounded Comext
  // product-trade candidate as a new descriptive store. One offline first ingestion from the hash-pinned research archive.
  "eurostat-comext-products": {
    label: "Eurostat Comext merchandise trade by product (HS chapters and reviewed subheadings, CPA 2.2, BEC Rev.4), annual", family: "Eurostat",
    command: ["node", "scripts/trade-structure-research/refresh-admission.mjs"], offline: { flag: "--offline" },
    stores: [{ path: "src/data/trade/trade_product_observations.json", kind: "trade_products" }],
    manifest: "src/data/trade/trade_manifest.json", writeSet: tradeFirstIngestionPaths, modelLinked: [],
    validators: ["node scripts/trade-structure-research/refresh-admission.mjs --check-present"],
    note: "One bounded, offline first ingestion. No live or automatic annual refresh, public mirror or presentation is authorized.",
  },
  "eurostat-fats": {
    label: "Eurostat inward FATS, annual descriptive enterprise activity", family: "Eurostat",
    command: ["node", "scripts/fats-research/refresh-admission.mjs"], offline: { flag: "--offline" },
    stores: [{ path: "src/data/fats/fats_observations.json", kind: "fats" }],
    manifest: "src/data/fats/fats_manifest.json", writeSet: firstIngestionPaths, modelLinked: [],
    validators: ["node scripts/fats-research/refresh-admission.mjs --check-present", "pnpm data-coverage:validate"],
    note: "One bounded, offline first ingestion. No live or automatic annual refresh is authorized.",
  },
  "eurostat-high-frequency": {
    label: "Eurostat monthly high-frequency series (HICP, industrial production, unemployment, yields, …)",
    family: "Eurostat",
    command: ["node", "scripts/acquire-eurostat-monthly.mjs"],
    offline: { cacheDir: ".tmp-eurostat" }, // offline = replay the local Eurostat response cache, if one exists
    stores: [{ path: "src/data/high-frequency/high_frequency_observations.json", kind: "hf" }],
    writeSet: ["src/data/high-frequency/high_frequency_observations.json", "src/data/high-frequency/high_frequency_coverage.json", "src/data/high-frequency/series_dictionary.json", "public/research-data/high_frequency_runtime.json", "public/research-data/high_frequency_coverage.json", "public/research-data/series_dictionary.json"],
    // Written by the same script but belongs to the model layer: any substantive change = model readiness change → STOP.
    modelLinked: ["src/data/analysis/var_readiness.json"],
    validators: ["pnpm data-coverage:validate", "pnpm var:readiness-validate", "pnpm baseline-definition:validate", "pnpm historical-extension:validate", "pnpm historical-monthly:validate"],
    note: "The live file is refreshable because published LP/VAR uses are frozen to src/data/high-frequency/snapshots/ (snapshot_manifest.json).",
  },
  "macro-drivers": {
    label: "Macro drivers: BIS policy rates, exchange rates and effective exchange rates; energy and commodity prices",
    family: "ECB / BIS",
    command: ["python", "scripts/acquisition/acquire-macro-drivers.py"],
    offline: null,
    // Owner decision 2026-09-30: not refreshable by this workflow. The only registered acquisition is the v1.51 builder;
    // it rewrites lp_readiness_registry (v1.72 → v1.51), shock_identification_registry (v1.62 → v1.51) and
    // v16_identification_readiness, and the observations are hash-pinned by frozen LP/panel-LP outputs without a snapshot.
    // Refreshing macro drivers needs a deliberate release (observations-only acquisition + research snapshot).
    blocked: "not refreshable by routine refresh: the v1.51 acquisition would roll back LP/identification registries and the observations are pinned by frozen LP/panel-LP outputs (owner decision 2026-09-30)",
    stores: [{ path: "src/data/macro-drivers/macro_driver_observations.json", kind: "md" }],
    writeSet: ["src/data/macro-drivers/"],
    modelLinked: ["src/data/macro-drivers/lp_readiness_registry.json", "src/data/macro-drivers/v16_identification_readiness.json", "src/data/macro-drivers/driver_applicability_registry.json", "src/data/macro-drivers/shock_identification_registry.json"],
    validators: ["pnpm data-coverage:validate", "pnpm lp:validate", "pnpm panel-lp:validate"],
    note: "macro_driver_observations.json is hash-pinned by the frozen LP and panel-LP outputs and has no research snapshot, so any change is a formal-model-input change (STOP) until a snapshot is registered in a deliberate release.",
  },
  "serbia-sors": {
    label: "Serbia SORS/RZS descriptive series (annual, monthly/quarterly, regional) with BIS EUR conversion",
    family: "SORS",
    command: ["node", "scripts/serbia-sors/ingest.mjs"],
    offline: { flag: "--offline" },
    stores: [
      { path: "src/data/serbia/serbia_descriptive_history_annual.json", kind: "serbia" },
      { path: "src/data/serbia/serbia_descriptive_history_monthly.json", kind: "serbia" },
      { path: "src/data/serbia/serbia_descriptive_history_regional.json", kind: "serbia" },
    ],
    writeSet: ["src/data/serbia/serbia_descriptive_history_annual.json", "src/data/serbia/serbia_descriptive_history_monthly.json", "src/data/serbia/serbia_descriptive_history_regional.json", "src/data/serbia/serbia_ingestion_manifest.json", "src/data/serbia/raw/"],
    modelLinked: [],
    registries: ["src/data/serbia/serbia_indicator_mapping.json", "src/data/serbia/serbia_official_data_source_audit.json", "src/data/serbia/serbia_regional_classification_registry.json"],
    validators: ["pnpm serbia-audit:validate", "pnpm data-coverage:validate"],
    note: "Applied as one unit: serbia-audit:validate rebuilds all three stores offline from the raw extracts.",
  },
  // Owner decision D, 2026-11-15 ("选 b，两个都做，先 D"): Ministry of Finance of Serbia added as a source family.
  // www.mfin.gov.rs is registered for manual reading only, so this unit never fetches: it transcribes the locally kept,
  // hash-checked bulletin PDF (MFIN_BULLETIN_PDF) and builds a descriptive national store.
  "serbia-mfin": {
    label: "Serbia Ministry of Finance public finance bulletin: consolidated balance, central government debt, current account (national definitions)",
    family: "Serbian Ministry of Finance",
    command: ["node", "scripts/serbia-sors/acquire-mfin-bulletin.mjs"],
    offline: { flag: "--offline" },
    stores: [{ path: "src/data/serbia/serbia_public_finance_mfin.json", kind: "mfin" }],
    writeSet: ["src/data/serbia/serbia_public_finance_mfin.json", "src/data/serbia/raw/mfin_bilten_2026_08_table1.extract.json", "public/research-data/serbia/serbia_public_finance_mfin.json"],
    modelLinked: [],
    validators: ["pnpm serbia-audit:validate", "pnpm data-coverage:validate"],
    note: "Manual-reading source: offline only. National definitions, cross_country_comparable=false; never merged into the canonical EU observations.",
  },
  // Owner decision 2026-11-16 ("Single-vintage layer"): the vintage-held indicators as an unspliced reference layer for all
  // countries, built offline from the archived Phase R full-history extracts (hash-checked); never merged into
  // observations.json or the annual history. Runs after annual-history so a new archived vintage flows through together.
  "single-vintage-reference": {
    label: "Eurostat single-vintage reference layer: current account, real GDP growth, GDP per capita EUR, FDI inflows (all countries, unspliced)",
    family: "Eurostat",
    command: ["node", "scripts/historical-annual/build-single-vintage-reference.mjs"],
    offline: { flag: "--offline" },
    stores: [{ path: "src/data/historical/annual_single_vintage_reference.json", kind: "single_vintage" }],
    writeSet: ["src/data/historical/annual_single_vintage_reference.json", "public/research-data/annual_single_vintage_reference.json"],
    modelLinked: [],
    validators: ["node scripts/historical-annual/build-single-vintage-reference.mjs --check", "pnpm historical-annual:validate"],
    note: "Offline only (archived extracts). Descriptive reference; the 2026-11-11 vintage hold on the spliced series stays in force.",
  },
  // Owner approval 2026-11-28 ("Proceed every step you listed", docs/research-fdi/admission_proposal.json): Eurostat FDI
  // positions, flows and ratios as a new descriptive store; the first ingestion seeds the approved staged bytes offline.
  "eurostat-fdi": {
    label: "Eurostat FDI positions, flows and ratios (BPM6 2013+; BPM5/BD3 2008–2012 reference layer, never spliced)",
    family: "Eurostat",
    command: ["node", "scripts/fdi-research/build-fdi-store.mjs"],
    offline: { flag: "--offline" },
    stores: [{ path: "src/data/fdi/fdi_observations.json", kind: "fdi" }],
    writeSet: ["src/data/fdi/fdi_observations.json", "src/data/fdi/fdi_manifest.json", "src/data/fdi/raw/"],
    modelLinked: [],
    validators: ["node scripts/fdi-research/build-fdi-store.mjs --check", "pnpm data-coverage:validate"],
    note: "Descriptive only; observations.json fdi_inflow and the single-vintage layer are not touched (vintage hold of 2026-11-11 stays).",
  },
  "annual-history": {
    label: "Eurostat annual descriptive history (2000 → first stored year) + source-ahead check of observations.json",
    family: "Eurostat",
    command: ["node", "scripts/historical-annual/acquire.mjs"],
    offline: { flag: "--offline" },
    stores: [{ path: "src/data/historical/annual_descriptive_history.json", kind: "annual" }],
    writeSet: ["src/data/historical/annual_descriptive_history.json", "src/data/historical/annual_history_manifest.json", "src/data/historical/raw/annual/"],
    manifest: "src/data/historical/annual_history_manifest.json",
    modelLinked: [],
    validators: ["pnpm historical-annual:validate", "pnpm data-coverage:validate"],
    sourceAheadCheck: true,
  },
  "monthly-history": {
    label: "Monthly descriptive history (2000-01 → first stored month): revision audit only",
    family: "Eurostat / BIS",
    command: ["node", "scripts/historical-monthly-descriptive/acquire.mjs"],
    offline: { flag: "--offline" },
    stores: [{ path: "src/data/historical/monthly_descriptive_history.json", kind: "monthly_history" }],
    writeSet: ["src/data/historical/monthly_descriptive_history.json", "src/data/historical/monthly_history_manifest.json", "src/data/historical/raw/monthly/"],
    manifest: "src/data/historical/monthly_history_manifest.json",
    modelLinked: [],
    // Its overlap gate compares against the live 2015+ high-frequency file: when both run, the staged high-frequency
    // data decides admission, so it can only be applied together with that unit.
    dependsOn: ["eurostat-high-frequency"],
    validators: ["pnpm historical-monthly:validate", "pnpm data-coverage:validate"],
  },
  "regional-history": {
    label: "Eurostat regional descriptive history (NUTS 2024 dissemination, GISCO code lists)",
    family: "Eurostat",
    command: ["node", "scripts/historical-regional/acquire.mjs"],
    offline: { flag: "--offline" },
    stores: [{ path: "src/data/historical/regional_descriptive_history.json", kind: "regional" }],
    writeSet: ["src/data/historical/regional_descriptive_history.json", "src/data/historical/regional_history_manifest.json", "src/data/historical/raw/regional/"],
    manifest: "src/data/historical/regional_history_manifest.json",
    modelLinked: [],
    validators: ["pnpm historical-regional:validate", "pnpm data-coverage:validate"],
    note: "The v0.86/v0.89 regional map files are a separate vintage and are not refreshed by this workflow.",
  },
};

// Monthly mode refreshes live series only; historical descriptive stores are preserved (monthly-history runs only in
// all-descriptive, as a revision audit).
export const MODES = {
  monthly: ["eurostat-high-frequency", "macro-drivers", "serbia-sors"],
  annual: ["annual-history", "single-vintage-reference", "eurostat-fdi"],
  regional: ["regional-history"],
  serbia: ["serbia-sors"],
  "serbia-mfin": ["serbia-mfin"],
  "single-vintage-reference": ["single-vintage-reference"],
  "eurostat-fdi": ["eurostat-fdi"],
  "eurostat-fats": ["eurostat-fats"],
  "eurostat-comext-products": ["eurostat-comext-products"],
  "eurostat-figaro-gvc": ["eurostat-figaro-gvc"],
  "eurostat-energy": ["eurostat-energy"],
  "eu-funding": ["eu-funding"],
  "all-descriptive": ["eurostat-high-frequency", "macro-drivers", "serbia-sors", "annual-history", "single-vintage-reference", "eurostat-fdi", "monthly-history", "regional-history"],
};

// Never touched by a data refresh (release metadata stays under the current platform version).
export const FORBIDDEN_TARGETS = ["src/data/release.json", "package.json", "CHANGELOG.md"];

export const inWriteSet = (unit, rel) => unit.writeSet.some((p) => (p.endsWith("/") ? rel.startsWith(p) : rel === p));

// Read-only validators run inside the stage by plan.mjs, whatever the mode (stores are coupled across units).
// Blocked units' model validators (lp:*, panel-lp:*) are not needed: those units never run.
export const STAGE_VALIDATORS = [...new Set(Object.values(UNITS).filter((u) => !u.blocked).flatMap((u) => u.validators))];
