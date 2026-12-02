// Builds the public attribution file for the energy and EU-funding mirror from the two admitted manifests and store bytes.
// Pure function: no file I/O. The exporter writes the result only when its hash equals the approved pin.
import crypto from "node:crypto";
import path from "node:path";

const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

export function buildEnergyFundingAttribution({ energy, funding }) {
  const describe = ({ storeBytes, manifestBytes, mirrorPath }) => {
    const store = JSON.parse(storeBytes), manifest = JSON.parse(manifestBytes);
    return { manifest, file: { file: path.posix.basename(mirrorPath), sha256: sha(storeBytes), bytes: storeBytes.length, cells: store.cell_count, series: store.series_count, admitted_run: manifest.first_run } };
  };
  const e = describe(energy), f = describe(funding);
  const fc = f.manifest.source_conditions;
  const doc = {
    schema_version: "atlas-energy-funding-attribution-v1",
    describes: [e.file, f.file],
    status_note: {
      en: "Each store's internal status field keeps its research-stage value 'candidate_not_admitted'. Both stores were admitted on 2026-12-02 as refresh runs eurostat-energy-20261202 and eu-funding-20261202.",
      "zh-CN": "两个数据文件内部的 status 字段保留研究阶段的取值 candidate_not_admitted；两者已于 2026-12-02 分别以 eurostat-energy-20261202 和 eu-funding-20261202 刷新批次纳入。",
    },
    descriptive_only: true,
    disclosure: e.manifest.disclosure,
    publishers: [
      { scope: "energy statistics and RRF tables", publisher: e.manifest.source_conditions.publisher, terms_url: e.manifest.source_conditions.terms_url, attribution: e.manifest.source_conditions.attribution },
      { scope: "cohesion funding", publisher: fc.cohesion.publisher, licence: fc.cohesion.licence },
      { scope: "Serbia IPA II indicative allocations", publisher: fc.ipa.publisher, terms_url: fc.ipa.terms_url },
    ],
    modifications: { energy: e.manifest.source_conditions.modifications, eu_funding: fc.modifications },
    energy_semantics: e.manifest.semantics,
    funding_semantics: f.manifest.semantics,
    energy_tables: Object.fromEntries(Object.entries(e.manifest.tables).map(([t, v]) => [t, { label: v.label, dataset_updated_at: v.dataset_updated_at }])),
    extracts: [
      ...e.manifest.sources.map((s) => ({ store: e.file.file, extract: s.dataset, retrieved_at: s.retrieved_at, dataset_updated_at: s.dataset_updated_at, url: s.url })),
      ...f.manifest.sources.map((s) => ({ store: f.file.file, extract: s.dataset, retrieved_at: s.retrieved_at, dataset_updated_at: s.dataset_updated_at, url: s.url })),
    ],
  };
  return Buffer.from(JSON.stringify(doc, null, 1) + "\n");
}
