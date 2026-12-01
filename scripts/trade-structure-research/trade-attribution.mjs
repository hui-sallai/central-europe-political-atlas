// Builds the public attribution file for the product-trade mirror from the admitted manifest and store bytes.
// Pure function: no file I/O. The exporter writes the result only when its hash equals the approved pin.
import path from "node:path";

export function buildTradeAttribution({ storeBytes, manifestBytes, storeSha256, mirrorPath }) {
  const manifest = JSON.parse(manifestBytes);
  const store = JSON.parse(storeBytes);
  const conditions = manifest.source_conditions;
  const doc = {
    schema_version: "atlas-trade-attribution-v1",
    describes: { file: path.posix.basename(mirrorPath), sha256: storeSha256, bytes: storeBytes.length, records: store.record_count },
    admitted_run: manifest.first_run,
    status_note: {
      en: "The store's internal status field keeps its research-stage value 'candidate_not_admitted'. The store was admitted on 2026-12-01 as refresh run eurostat-comext-products-20261201.",
      "zh-CN": "数据文件内部的 status 字段保留研究阶段的取值 candidate_not_admitted；该数据库已于 2026-12-01 以 eurostat-comext-products-20261201 刷新批次纳入。",
    },
    descriptive_only: true,
    publisher: conditions.publisher,
    terms_url: conditions.terms_url,
    attribution: conditions.attribution,
    modifications: conditions.modifications,
    exceptions: conditions.exceptions,
    disclosure: manifest.disclosure,
    datasets: [...new Set(manifest.sources.map((s) => s.dataset.split(":")[0]))].sort(),
    extracts: manifest.sources.map((s) => ({ extract: s.dataset, retrieved_at: s.retrieved_at, dataset_updated_at: s.dataset_updated_at, url: s.url })),
  };
  return Buffer.from(JSON.stringify(doc, null, 1) + "\n");
}
