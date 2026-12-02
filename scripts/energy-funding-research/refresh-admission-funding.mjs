// Bounded first-ingestion writer for the EU-funding stage layer (owner approval 2026-12-02, "批准纳入候选数据库", item A of
// docs/research-energy-funding/admission_proposal.json). See refresh-admission-lib.mjs for the shared, read-only-by-default
// modes; the offline write runs only inside the official planner's stage.
import { fileURLToPath } from "node:url";
import { admission } from "./refresh-admission-lib.mjs";
import { buildFundingStore } from "./build-funding-store.mjs";

export const unitId = "eu-funding";
export const runId = "eu-funding-20261202";
export const storeFile = "src/data/eu-funding/eu_funding_observations.json";
export const manifestFile = "src/data/eu-funding/eu_funding_manifest.json";

const funding = admission({
  unitId, runId, label: "EU-funding", entry: "scripts/energy-funding-research/refresh-admission-funding.mjs",
  dir: "src/data/eu-funding", storeFile, manifestFile, manifestSchema: "atlas-eu-funding-manifest-v1",
  rawManifests: {
    "docs/research-energy-funding/raw/cohesion/manifest.json": "a2ea2c24edb4a57fc9d8f79af415604cb9a97a52b9e2273c5a439e7606b65562",
    "docs/research-energy-funding/raw/eurostat/manifest.json": "655dd07de1fe93adf0f5dacf176621afcd8732e517e2a1e2fcac28942f29967e",
    "docs/research-energy-funding/ipa_serbia_records.json": "3f05ebdba9ba1f33ebc3857f9d2603a03fc71025290739ec1db2b8e71c91d9af",
  },
  expected: { sha256: "9f270f675fa6692e98811f094044cf825c397bad441afca70e709ac770118c38", bytes: 664444, cells: 16281, series: 2277 },
  build: buildFundingStore,
  manifest: (store, proposal) => ({
    data_type: "eu_funding_stages",
    excluded_from_admission: [
      "the 27 document-level funding-stage records of the thematic layer: unchanged, separate layer",
      "Commission RRF payment decisions, pre-accession funds before accession, IPA III envelopes and Serbia's IPA payments: not acquired",
      "all derived results (payment, selection and declared rates): computed, never stored as observations",
    ],
    source_conditions: {
      cohesion: { publisher: "European Commission (Cohesion Open Data Platform)", registry_record: proposal.rights_assessment.cohesion.registry_record, licence: "CC0 1.0 / public domain per dataset metadata", evidence: proposal.rights_assessment.cohesion.evidence },
      eurostat: { publisher: "Eurostat", registry_record: proposal.rights_assessment.eurostat.registry_record, terms_url: "https://ec.europa.eu/eurostat/help/copyright-notice" },
      ipa: { publisher: "European Commission", registry_record: proposal.rights_assessment.ipa.registry_record, terms_url: "https://commission.europa.eu/legal-notice_en", raw_retention: proposal.rights_assessment.ipa.raw_retention },
      modifications: "The Atlas aggregated published cohesion rows by country, fund, programme period and year (server-side sums), selected published Eurostat cells and transcribed one published table. The publishers bear no responsibility for the Atlas calculations or translations.",
    },
    semantics: {
      stages: store.stage_boundary,
      serbia: store.serbia_boundary,
      comparison_rule: "Compare or sum series only when stage, basis, programme_period, unit and source are all equal; funds may be summed within that key.",
      bases: "annual_flow, cumulative_at_year_end, position_at_reporting_cycle (YYYY-MM), stock_at_year_end, ratio, period_total (2014-2020).",
      eligible_cost: "2014-2020 implementation decided and spent amounts are total eligible cost (EU plus national); the planned amount is EU only.",
      historic_payments: "Annual payments 1989-2022 are regionalised programme payments and include EAFRD, EMFF and FEAD; they are a different basis from the cumulative 2014-2020 payments and are never spliced.",
      missing: "Unpublished cells are null and stay absent; nothing is zero-filled. Published zeros are kept as zeros.",
    },
    // One flat provenance list (the official planner reads `sources` as an array): cohesion extracts, Eurostat RRF queries
    // and the manually read IPA document.
    sources: [
      ...store.sources.cohesion.map((s) => ({ layer: "cohesion", dataset: "cohesion:" + s.dataset, query_id: s.id, title: s.title, url: s.url, retrieved_at: s.retrieved_at, dataset_updated_at: s.last_modified, sha256: s.raw_sha256, rows: s.rows })),
      ...store.sources.eurostat_rrf.map((q) => ({ layer: "eurostat_rrf", dataset: q.table + ":" + q.geo, url: q.url, retrieved_at: q.retrieved_at, dataset_updated_at: q.dataset_updated_at, sha256: q.raw_sha256, cells: q.cells })),
      { layer: "ipa_serbia", dataset: "commission:ipa2-isp-serbia", title: store.sources.ipa_serbia.document, table: store.sources.ipa_serbia.table, url: store.sources.ipa_serbia.url,
        retrieved_at: store.sources.ipa_serbia.read_at, dataset_updated_at: null, sha256: store.sources.ipa_serbia.sha256, note: store.sources.ipa_serbia.access_note },
    ],
  }),
});

export const { firstIngestionPaths, planFile, authorizeFirstIngestion } = funding;
if (process.argv[1] === fileURLToPath(import.meta.url)) funding.run(process.argv.slice(2));
