// Adapters for the official refresh comparison (scripts/data-refresh/lib.mjs ADAPTERS.energy_balance and
// ADAPTERS.eu_funding_stages). A null entry in a series' values means the cell is not published; it is absent, never zero.
import assert from "node:assert/strict";

function decode(doc, schema, keyColumns, sentinel) {
  // The existing official planner passes this sentinel only when no canonical store exists yet.
  if (Object.keys(doc).length === 1 && Array.isArray(doc.records) && !doc.records.length) return sentinel;
  assert.equal(doc.schema_version, schema);
  assert.deepEqual(doc.columns, [...keyColumns, "values"]);
  assert.deepEqual(Object.keys(doc.dictionaries).sort(), [...keyColumns].sort());
  assert.equal(doc.series_count, doc.rows.length);
  assert(Array.isArray(doc.periods) && new Set(doc.periods).size === doc.periods.length, "invalid periods");
  for (const [name, dictionary] of Object.entries(doc.dictionaries)) {
    assert(Array.isArray(dictionary) && new Set(dictionary).size === dictionary.length, "invalid dictionary " + name);
    assert(dictionary.every((v) => typeof v === "string" && v.length), "invalid label in " + name);
  }
  const ids = new Set();
  return doc.rows.map((row) => {
    assert(Array.isArray(row) && row.length === keyColumns.length + 1, "invalid row length");
    const key = keyColumns.map((c, i) => {
      const dict = doc.dictionaries[c];
      assert(Number.isInteger(row[i]) && row[i] >= 0 && row[i] < dict.length, "invalid dictionary index");
      return dict[row[i]];
    });
    const values = row[keyColumns.length];
    assert(Array.isArray(values) && values.length === doc.periods.length, "invalid values");
    const id = key.join(":");
    assert(!ids.has(id), "duplicate series"); ids.add(id);
    return { key, values };
  });
}

const energyKey = ["table", "geo", "measure", "product", "partner", "unit"];
export function energyRefreshRecords(doc) {
  const rows = decode(doc, "atlas-energy-eurostat-store-v1", energyKey, null);
  if (rows === null) return [];
  assert(doc.periods.every((p) => Number.isInteger(p)), "energy periods are years");
  const flags = doc.flags ?? {};
  for (const [k, f] of Object.entries(flags)) {
    const [i, j] = k.split(":").map(Number);
    assert(Number.isInteger(i) && i < rows.length && Number.isInteger(j) && j < doc.periods.length && rows[i].values[j] !== null && typeof f === "string", "invalid flag " + k);
  }
  const records = [];
  rows.forEach(({ key, values }, i) => {
    const [table, geo, measure, product, partner, unit] = key;
    assert(doc.tables[table], "unknown energy table");
    const series = "energy:" + key.join(":");
    values.forEach((value, j) => {
      if (value === null) return;
      assert(Number.isFinite(value), "energy values are finite or null");
      records.push({
        key: series + ":" + doc.periods[j], series, country: geo, indicator: [table, measure, product, partner].join(":"), dataset: table, source: "eurostat",
        period: String(doc.periods[j]), value, unit, definition: JSON.stringify([table, doc.tables[table].measure_dimensions, doc.tables[table].product_dimension, doc.tables[table].partner_dimension]),
        territory: geo, comparability: flags[`${i}:${j}`] ?? null, cross_country: null,
      });
    });
  });
  assert.equal(records.length, doc.cell_count, "cell count differs from the published cells");
  return records;
}

const fundingKey = ["source", "geo", "programme_period", "fund", "stage", "measure", "basis", "unit"];
const STAGES = new Set(["allocation", "indicative_allocation", "project_selection", "declared_expenditure", "payment", "rrf_receipt", "rrf_use"]);
const BASES = new Set(["annual_flow", "cumulative_at_year_end", "position_at_reporting_cycle", "stock_at_year_end", "ratio", "period_total"]);
export function fundingRefreshRecords(doc) {
  const rows = decode(doc, "atlas-eu-funding-store-v1", fundingKey, null);
  if (rows === null) return [];
  assert(doc.periods.every((p) => typeof p === "string" && /^\d{4}(-\d{2}|-\d{4})?$/.test(p)), "funding periods are years, reporting cycles or a period total");
  const records = [];
  for (const { key, values } of rows) {
    const [source, geo, programmePeriod, fund, stage, measure, basis, unit] = key;
    assert(STAGES.has(stage) && BASES.has(basis), "unknown funding stage or basis");
    const series = "funding:" + key.join(":");
    values.forEach((value, j) => {
      if (value === null) return;
      assert(Number.isFinite(value), "funding values are finite or null");
      records.push({
        key: series + ":" + doc.periods[j], series, country: geo, indicator: [programmePeriod, fund, stage, measure, basis].join(":"), dataset: source, source: source.split(":")[0],
        period: doc.periods[j], value, unit, definition: JSON.stringify([source, programmePeriod, stage, basis]),
        territory: geo, comparability: null, cross_country: null,
      });
    });
  }
  assert.equal(records.length, doc.cell_count, "cell count differs from the published cells");
  return records;
}
