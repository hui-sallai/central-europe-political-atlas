// Adapter proposed for the official refresh comparison. A query and all its non-time dimensions
// identify the series. Keeping the source flags in the comparison surfaces revisions to those flags.
import assert from "node:assert/strict";
import { INDICATOR } from "./acquire-eurostat-fats.mjs";

const columns = ["query_id","geo","period","nace","indicator_code","c_ctrl","value","obs_flag","status"];
export function fatsRefreshRecords(doc) {
  // This sentinel is passed by the existing official planner only when a canonical store does not yet exist.
  if (Object.keys(doc).length === 1 && Array.isArray(doc.records) && !doc.records.length) return [];
  assert.equal(doc.schema_version,"atlas-fats-store-v1");
  assert.deepEqual(doc.columns,columns);
  assert.deepEqual(Object.keys(doc.dictionaries).sort(),columns.filter(c => c !== "value").sort());
  assert.equal(doc.record_count,doc.rows.length);
  for (const [name,dictionary] of Object.entries(doc.dictionaries)) {
    assert(Array.isArray(dictionary) && new Set(dictionary).size === dictionary.length, "invalid dictionary " + name);
    assert(dictionary.every(v => typeof v === "string" && v.length || (v === null && ["c_ctrl","obs_flag"].includes(name))), "invalid label in " + name);
  }
  const ids = new Set();
  return doc.rows.map(row => {
    assert(Array.isArray(row) && row.length === columns.length, "invalid FATS row length");
    const [query,geo,period,nace,indicator,control,value,flag,status] = row.map((v,i) => {
      if (columns[i] === "value") { assert(v === null || Number.isFinite(v), "invalid FATS value"); return v; }
      const dict = doc.dictionaries[columns[i]];
      assert(Number.isInteger(v) && v >= 0 && v < dict.length, "invalid FATS dictionary index");
      return dict[v];
    });
    const table = doc.queries[query];
    const country = doc.countries[geo];
    const definition = doc.layers[table?.layer];
    assert(table && country && definition && INDICATOR[indicator], "unknown FATS source dimension");
    assert(!String(flag).toUpperCase().includes("C") || value === null, "confidential value must be null");
    const selection = [query,geo,nace,indicator,control ?? "NA"];
    const key = [query,geo,period,nace,indicator,control ?? "NA"].join(":");
    assert(!ids.has(key), "duplicate FATS identity"); ids.add(key);
    return {key, series:"fats:" + selection.join(":"), country, indicator, dataset:table.table, source:"eurostat",
      period,value,unit:INDICATOR[indicator][1],definition:JSON.stringify([table.table,table.layer,definition.classification,nace,control,indicator]),
      territory:country,comparability:JSON.stringify([flag,status]),cross_country:null};
  });
}
