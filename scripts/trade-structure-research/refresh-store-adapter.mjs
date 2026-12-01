// Adapter for the official refresh comparison (scripts/data-refresh/lib.mjs ADAPTERS.trade_products).
// A series is one query, reporter, partner, product, flow and indicator; the period completes the observation identity.
import assert from "node:assert/strict";

const columns = ["query_id", "reporter", "partner", "product", "flow", "indicator", "period", "value", "source_flag"];
const UNIT = { VALUE_EUR: "EUR", QUANTITY_KG: "KG" };

export function tradeRefreshRecords(doc) {
  // The existing official planner passes this sentinel only when no canonical store exists yet.
  if (Object.keys(doc).length === 1 && Array.isArray(doc.records) && !doc.records.length) return [];
  assert.equal(doc.schema_version, "atlas-trade-structure-store-v1");
  assert.deepEqual(doc.columns, columns);
  assert.deepEqual(Object.keys(doc.dictionaries).sort(), columns.filter((c) => c !== "value").sort());
  assert.equal(doc.record_count, doc.rows.length);
  for (const [name, dictionary] of Object.entries(doc.dictionaries)) {
    assert(Array.isArray(dictionary) && new Set(dictionary).size === dictionary.length, "invalid dictionary " + name);
    assert(dictionary.every((v) => (typeof v === "string" && v.length) || (v === null && name === "source_flag")), "invalid label in " + name);
  }
  const ids = new Set();
  return doc.rows.map((row) => {
    assert(Array.isArray(row) && row.length === columns.length, "invalid trade row length");
    const [query, reporter, partner, product, flow, indicator, period, value, flag] = row.map((v, i) => {
      if (columns[i] === "value") { assert(Number.isFinite(v), "trade values are never null or non-finite"); return v; }
      const dict = doc.dictionaries[columns[i]];
      assert(Number.isInteger(v) && v >= 0 && v < dict.length, "invalid trade dictionary index");
      return dict[v];
    });
    const q = doc.queries[query];
    assert(q && UNIT[indicator] && ["exports", "imports"].includes(flow) && /^\d{4}$/.test(period), "unknown trade source dimension");
    assert(flag === null, "Comext carries no observation flags");
    const selection = [query, reporter, partner, product, flow, indicator];
    const key = [...selection, period].join(":");
    assert(!ids.has(key), "duplicate trade identity"); ids.add(key);
    return {
      key, series: "trade:" + selection.join(":"), country: doc.reporters[reporter] ?? reporter, indicator, dataset: q.dataset, source: "eurostat",
      period, value, unit: UNIT[indicator], definition: JSON.stringify([q.dataset, q.layer, q.classification, product, partner, flow]),
      territory: reporter, comparability: JSON.stringify([flag]), cross_country: null,
    };
  });
}
