// Bounded first-ingestion writer for the Eurostat energy layer (owner approval 2026-12-02, "批准纳入候选数据库", item A of
// docs/research-energy-funding/admission_proposal.json). See refresh-admission-lib.mjs for the shared, read-only-by-default
// modes; the offline write runs only inside the official planner's stage.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { admission } from "./refresh-admission-lib.mjs";
import { buildStore, RAW } from "./acquire-eurostat.mjs";

const root = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."));
const rawManifest = `${RAW}/manifest.json`;
export const unitId = "eurostat-energy";
export const runId = "eurostat-energy-20261202";
export const storeFile = "src/data/energy/energy_observations.json";
export const manifestFile = "src/data/energy/energy_manifest.json";

const energy = admission({
  unitId, runId, label: "energy", entry: "scripts/energy-funding-research/refresh-admission-energy.mjs",
  dir: "src/data/energy", storeFile, manifestFile, manifestSchema: "atlas-energy-manifest-v1",
  rawManifests: { [rawManifest]: "655dd07de1fe93adf0f5dacf176621afcd8732e517e2a1e2fcac28942f29967e" },
  expected: { sha256: "71ef601f1e4ac63af7499b0fd8721d7a6309e9f86ebd86668474e24a786f78d0", bytes: 1031443, cells: 212849, series: 6143 },
  build: () => buildStore(JSON.parse(fs.readFileSync(path.join(root, rawManifest), "utf8")), "energy"),
  manifest: (store, proposal) => ({
    data_type: "energy_statistics",
    excluded_from_admission: [
      "Eurostat RRF tables gov_rrf_fa and gov_rrf_use: admitted with the EU-funding unit, not here",
      "oil and coal imports by origin, monthly gas data and energy prices (prices are an earlier admitted layer): not acquired",
      "all derived results (mix shares, supplier shares, self-sufficiency, industry exposure, FIGARO links): computed, never stored as observations",
    ],
    source_conditions: {
      publisher: "Eurostat", registry_record: proposal.rights_assessment.eurostat.registry_record,
      terms_url: "https://ec.europa.eu/eurostat/help/copyright-notice",
      attribution: "Cite Eurostat, the table code (nrg_bal_c, nrg_bal_peh, nrg_ind_ren, nrg_ind_id, nrg_ti_gas or nrg_ind_ei), the dataset update date and the access date of the extract.",
      modifications: "The Atlas selected a subset of published cells and computes descriptive shares. Eurostat bears no responsibility for the Atlas calculations or translations.",
    },
    semantics: {
      units: "Balances in KTOE, electricity in GWh, gas imports in TJ (gross calorific value), intensity in KGOE per thousand euro, published shares in %. A ratio is formed only within one table and one unit.",
      gas_origin: "nrg_ti_gas reports the country of ultimate origin as declared by the reporter. NSP and *_OTH aggregates are origins not identified: Austria reports all imports as not specified; Poland reports regional aggregates from 2023.",
      dependency: "Import dependency is net imports over gross available energy; storage changes and re-exports can push it above 100% or below 0.",
      flags: "flags['row:period'] keeps the Eurostat observation flag (18 cells flagged p, provisional).",
      missing: "Unpublished cells are null and stay absent; nothing is zero-filled. Published zeros are kept as zeros.",
    },
    tables: Object.fromEntries(Object.entries(store.tables).map(([t, v]) => [t, { label: v.label, dataset_updated_at: v.dataset_updated_at, measure_dimensions: v.measure_dimensions, product_dimension: v.product_dimension, partner_dimension: v.partner_dimension }])),
    sources: store.queries.map((q) => ({ dataset: q.table + ":" + q.geo, url: q.url, retrieved_at: q.retrieved_at, dataset_updated_at: q.dataset_updated_at, sha256: q.raw_sha256, cells: q.cells })),
  }),
});

export const { firstIngestionPaths, planFile, authorizeFirstIngestion } = energy;
if (process.argv[1] === fileURLToPath(import.meta.url)) energy.run(process.argv.slice(2));
