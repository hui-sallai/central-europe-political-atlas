// Builds the public attribution file for the FIGARO value-added mirror from the admitted manifest and store bytes.
// Pure function: no file I/O. The exporter writes the result only when its hash equals the approved pin.
import path from "node:path";

export function buildGvcAttribution({ storeBytes, manifestBytes, storeSha256, mirrorPath }) {
  const manifest = JSON.parse(manifestBytes);
  const store = JSON.parse(storeBytes);
  const conditions = manifest.source_conditions;
  const doc = {
    schema_version: "atlas-gvc-attribution-v1",
    describes: { file: path.posix.basename(mirrorPath), sha256: storeSha256, bytes: storeBytes.length, cells: store.cell_count, series: store.series_count },
    admitted_run: manifest.first_run,
    status_note: {
      en: "The store's internal status field keeps its research-stage value 'candidate_not_admitted'. The store was admitted on 2026-12-02 as refresh run eurostat-figaro-gvc-20261202.",
      "zh-CN": "数据文件内部的 status 字段保留研究阶段的取值 candidate_not_admitted；该数据库已于 2026-12-02 以 eurostat-figaro-gvc-20261202 刷新批次纳入。",
    },
    descriptive_only: true,
    value_added_vs_gross: manifest.semantics.value_added_vs_gross,
    publisher: conditions.publisher,
    terms_url: conditions.terms_url,
    attribution: conditions.attribution,
    modifications: conditions.modifications,
    exceptions: conditions.exceptions,
    disclosure: manifest.disclosure,
    tables: Object.fromEntries(Object.entries(manifest.tables).map(([t, v]) => [t, { label: v.label, dataset_updated_at: v.dataset_updated_at }])),
    extracts: manifest.sources.map((s) => ({ extract: s.dataset, retrieved_at: s.retrieved_at, dataset_updated_at: s.dataset_updated_at, url: s.url })),
  };
  return Buffer.from(JSON.stringify(doc, null, 1) + "\n");
}
