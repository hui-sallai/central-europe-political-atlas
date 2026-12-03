import { panelGate } from "./panelData";
import { runPanelEconometrics } from "./panelEngine";
import type { PanelAnalysisOutput, PanelRuntimeObservation, PanelSpecification } from "@/types/PanelAnalysis";

export interface ExploratoryPanelRow {
  country: string;
  year: number;
  values: Record<string, number | null>;
}

export interface ExploratorySample {
  expected: number;
  included: number;
  byCountry: { country: string; years: number[]; missingYears: number[] }[];
  missingByVariable: Record<string, number>;
}

export type ExploratoryBlockReason =
  | "approval" | "selection" | "coverage" | "rank" | "outcome_variation" | "sample_size";

export interface ExploratoryAnalysis {
  result: Pick<PanelAnalysisOutput, "model" | "coefficients" | "diagnostics"> | null;
  reason: ExploratoryBlockReason | null;
  sample: ExploratorySample;
}

/** All variables in a regression must be finite and observed in the same country and year. */
export function analyzeExploratoryPanel(
  rows: ExploratoryPanelRow[], spec: PanelSpecification, enabled: boolean,
): ExploratoryAnalysis {
  const variables = [spec.outcome, ...spec.explanatory_variables];
  const sample: ExploratorySample = {
    expected: 0, included: 0, byCountry: [],
    missingByVariable: Object.fromEntries(variables.map(id => [id, 0])),
  };
  const block = (reason: ExploratoryBlockReason): ExploratoryAnalysis => ({ sample, result: null, reason });
  if (!spec.countries.length || new Set(spec.countries).size !== spec.countries.length
    || !spec.explanatory_variables.length || new Set(variables).size !== variables.length
    || !Number.isInteger(spec.start_year) || !Number.isInteger(spec.end_year)
    || spec.start_year > spec.end_year) return block("selection");

  const byCountryYear = new Map<string, ExploratoryPanelRow>();
  for (const row of rows) {
    if (!spec.countries.includes(row.country) || row.year < spec.start_year || row.year > spec.end_year) continue;
    const key = row.country + ":" + row.year;
    if (byCountryYear.has(key)) return block("selection");
    byCountryYear.set(key, row);
  }
  const complete: ExploratoryPanelRow[] = [];
  for (const country of spec.countries) {
    const years: number[] = [];
    const missingYears: number[] = [];
    for (let year = spec.start_year; year <= spec.end_year; year++) {
      const row = byCountryYear.get(country + ":" + year);
      const missing = variables.filter(id => !Number.isFinite(row?.values[id]));
      for (const id of missing) sample.missingByVariable[id]++;
      if (row && !missing.length) {
        complete.push(row);
        years.push(year);
      } else {
        missingYears.push(year);
      }
    }
    sample.byCountry.push({ country, years, missingYears });
  }
  sample.expected = spec.countries.length * (spec.end_year - spec.start_year + 1);
  sample.included = complete.length;
  if (!enabled) return block("approval");

  const countries = sample.byCountry.filter(item => item.years.length).length;
  const years = new Set(complete.map(row => row.year)).size;
  if (countries < panelGate.minimum_countries || years < panelGate.minimum_years) return block("coverage");
  if (complete.length <= spec.explanatory_variables.length + countries + years) return block("sample_size");
  if (new Set(complete.map(row => row.values[spec.outcome])).size < 2) return block("outcome_variation");

  // A transient adapter for the existing solver. The source layer admits comparable cells;
  // the formal observation registry and its dataset/version identifiers are never exported here.
  const observations: PanelRuntimeObservation[] = complete.flatMap(row => variables.map(indicator => ({
    observation_id: [row.country, row.year, indicator].join(":"),
    country: row.country, year: row.year, indicator, value: row.values[indicator],
    data_status: "verified", comparability_status: "comparable",
  })));
  try {
    const { model, coefficients, diagnostics } = runPanelEconometrics(observations, spec);
    if (!Number.isFinite(diagnostics.r_squared) || !Number.isFinite(diagnostics.within_r_squared)) {
      return block("outcome_variation");
    }
    const finite = coefficients.every(term => [
      term.coefficient, term.standard_error, term.t_stat, term.p_value, term.ci_95_low, term.ci_95_high,
    ].every(Number.isFinite));
    if (!finite) return block("rank");
    return { result: { model, coefficients, diagnostics }, reason: null, sample };
  } catch (error) {
    if (error instanceof Error && (error.message.includes("奇异") || error.message.includes("非有限"))) return block("rank");
    throw error;
  }
}
