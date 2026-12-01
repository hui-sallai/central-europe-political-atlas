// Adapter for the official refresh comparison (scripts/data-refresh/lib.mjs ADAPTERS.gvc_value_added).
// A series is one FIGARO table, reporter, indicator, industry, counterpart and unit; the period completes the identity.
// A null entry in a series' values means the cell is not published; it is absent, never zero.
import assert from "node:assert/strict";

const keyColumns = ["table", "geo", "indicator", "nace_r2", "counterpart", "unit"];
const UNITS = new Set(["THS_EUR", "MIO_EUR", "PC_GRSEXP", "PC_GDP", "PC_GVA"]);

export function gvcRefreshRecords(doc) {
  // The existing official planner passes this sentinel only when no canonical store exists yet.
  if (Object.keys(doc).length === 1 && Array.isArray(doc.records) && !doc.records.length) return [];
  assert.equal(doc.schema_version, "atlas-gvc-figaro-store-v1");
  assert.deepEqual(doc.columns, [...keyColumns, "values"]);
  assert.deepEqual(Object.keys(doc.dictionaries).sort(), [...keyColumns].sort());
  assert.equal(doc.series_count, doc.rows.length);
  assert(Array.isArray(doc.periods) && doc.periods.every((p) => Number.isInteger(p)), "invalid GVC periods");
  for (const [name, dictionary] of Object.entries(doc.dictionaries)) {
    assert(Array.isArray(dictionary) && new Set(dictionary).size === dictionary.length, "invalid dictionary " + name);
    assert(dictionary.every((v) => typeof v === "string" && v.length), "invalid label in " + name);
  }
  const ids = new Set();
  const records = [];
  for (const row of doc.rows) {
    assert(Array.isArray(row) && row.length === keyColumns.length + 1, "invalid GVC row length");
    const key = keyColumns.map((c, i) => {
      const dict = doc.dictionaries[c];
      assert(Number.isInteger(row[i]) && row[i] >= 0 && row[i] < dict.length, "invalid GVC dictionary index");
      return dict[row[i]];
    });
    const [table, geo, indicator, nace, counterpart, unit] = key;
    assert(doc.tables[table] && UNITS.has(unit), "unknown GVC source dimension");
    assert(Array.isArray(row[6]) && row[6].length === doc.periods.length, "invalid GVC values");
    const series = "gvc:" + key.join(":");
    assert(!ids.has(series), "duplicate GVC series"); ids.add(series);
    row[6].forEach((value, j) => {
      if (value === null) return;
      assert(Number.isFinite(value), "GVC values are finite or null");
      records.push({
        key: series + ":" + doc.periods[j], series, country: geo, indicator: [table, indicator, nace, counterpart].join(":"), dataset: table, source: "eurostat",
        period: String(doc.periods[j]), value, unit, definition: JSON.stringify([table, doc.tables[table].counterpart_dimension, doc.tables[table].fixed, nace, counterpart]),
        territory: geo, comparability: null, cross_country: null,
      });
    });
  }
  assert.equal(records.length, doc.cell_count, "cell count differs from the published cells");
  return records;
}
