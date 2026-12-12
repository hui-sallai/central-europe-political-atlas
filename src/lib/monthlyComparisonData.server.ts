import sors from "../../public/research-data/serbia_sors_runtime.json";
import data from "@/data/high-frequency/high_frequency_observations.json";
import registry from "@/data/high-frequency/high_frequency_definition_registry.json";
import { monthlyEligible, monthlyIndicators, type MonthlyPayload, type MonthlySource } from "./monthlyComparison";
import type { MonthlyComparisonCoverage } from "./monthlyComparisonHandoff";

// A compact presentation projection of canonical records, not a second registry or acquisition pipeline.
export function monthlyComparisonData(): MonthlyPayload {
  const sources: MonthlySource[] = [], keys = new Map<string, number>();
  const rows: MonthlyPayload["rows"] = [];
  for (const r of data.records) {
    if (r.frequency !== "monthly" || !(r.indicator in monthlyIndicators)) continue;
    const rule = registry.records.find(entry => entry.country === r.country && entry.indicator === r.indicator);
    const source: MonthlySource = { unit: r.unit, dataset: r.source_dataset, url: r.source_url, institution: r.source, definition: r.definition_version, semantics: r.value_semantics, adjustment: r.seasonal_adjustment, classification: r.classification_version, base: r.index_reference, vintage: r.vintage_status, updated: r.updated_at, breakStatus: rule?.series_break_status ?? r.series_break_status, eligible: rule?.analysis_eligible ?? true, warning: rule?.notes ?? "" };
    const key = JSON.stringify(source); let index = keys.get(key);
    if (index === undefined) { index = sources.length; keys.set(key, index); sources.push(source); }
    rows.push([r.observation_id, r.country, r.indicator, r.period, r.value, r.data_status, index]);
  }
  return { schema: data.schema_version, sources, rows };
}

export function monthlyComparisonCoverage(): MonthlyComparisonCoverage {
  const payload = monthlyComparisonData(), coverage: MonthlyComparisonCoverage = {};
  for (const row of payload.rows) {
    if (!monthlyEligible(row, payload)) continue;
    const country = coverage[row[1]] ??= {};
    (country[row[2]] ??= []).push(row[3]);
  }
  return coverage;
}

// Static option labels only. Observations load when a researcher chooses the corresponding series.
export const comparisonCatalog = {
  monthly: [...new Set(data.records.filter(row => row.frequency === "monthly").map(row => row.indicator))],
  sors: sors.series.map(({ key, display_indicator, label, store, points }) => ({
    key, display_indicator, label,
    frequency: store === "annual" ? "annual" as const : points.some(p => /^\d{4}-Q[1-4]$/.test(String(p[0]))) ? "quarterly" as const : "monthly" as const,
  })),
};
