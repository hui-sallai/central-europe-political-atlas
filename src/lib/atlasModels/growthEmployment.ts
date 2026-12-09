import { WORKSPACE_MODELS_APPROVED } from "./catalog";
import { analyzeExploratoryPanel, type ExploratoryPanelRow } from "../exploratoryPanel";

export interface GrowthEmploymentInput {
  countries: string[];
  startYear: number;
  endYear: number;
}

export interface GrowthEmploymentObservation {
  observation_id: string;
  country: string;
  year: number;
  indicator: string;
  value: number | null;
  unit: string;
  source: string;
  source_url: string;
  source_indicator: string;
  definition_version: string;
  comparability_status: string;
  data_status: string;
  updated_at: string;
}

const GROWTH = "real_gdp_growth";
const UNEMPLOYMENT = "unemployment_rate";
const CHANGE = "unemployment_rate_change_pp";
const series = {
  [GROWTH]: { code: "NY.GDP.MKTP.KD.ZG", unit: "%" },
  [UNEMPLOYMENT]: { code: "SL.UEM.TOTL.ZS", unit: "% labour force" },
} as const;

function admitted(row: GrowthEmploymentObservation | undefined): row is GrowthEmploymentObservation & {value: number} {
  if (!row || !(row.indicator === GROWTH || row.indicator === UNEMPLOYMENT)) return false;
  const definition = series[row.indicator];
  return Number.isFinite(row.value) && row.comparability_status === "comparable"
    && (row.data_status === "official" || row.data_status === "verified")
    && row.source === "World Bank Data API" && row.source_indicator === definition.code && row.unit === definition.unit
    && row.definition_version === `world-bank-${definition.code}-v1`
    && !!row.observation_id && !!row.updated_at && !!row.source_url;
}

/** Atlas difference specification. One national observation per year and equal weight per matched country-year. */
export function runGrowthEmployment(records: readonly GrowthEmploymentObservation[], input: GrowthEmploymentInput) {
  const { countries, startYear, endYear } = input;
  if (!Array.isArray(countries) || countries.length === 0 || countries.some(country => typeof country !== "string")
    || new Set(countries).size !== countries.length) {
    throw new RangeError("Select distinct countries from the annual panel.");
  }
  if (!Number.isSafeInteger(startYear) || !Number.isSafeInteger(endYear) || startYear > endYear) {
    throw new RangeError("Select an ordered range of annual observation years.");
  }
  const requested = new Set(countries);
  const availableCountries = new Set<string>();
  let earliest = Infinity;
  let latest = -Infinity;
  const lookup = new Map<string, GrowthEmploymentObservation>();
  for (const row of records) {
    if (!requested.has(row.country) || (row.indicator !== GROWTH && row.indicator !== UNEMPLOYMENT)) continue;
    availableCountries.add(row.country);
    earliest = Math.min(earliest, row.year);
    latest = Math.max(latest, row.year);
    if (row.year < startYear - 1 || row.year > endYear) continue;
    const key = `${row.country}:${row.indicator}:${row.year}`;
    if (lookup.has(key)) throw new Error(`Duplicate annual panel cell: ${key}`);
    lookup.set(key, row);
  }
  if (availableCountries.size !== requested.size) throw new RangeError("Unknown country in annual panel.");
  if (startYear < earliest || endYear > latest) throw new RangeError("Selected years exceed the annual panel coverage.");

  const sourceUrls = new Set<string>();
  const points = [];
  const rows: ExploratoryPanelRow[] = [];
  const orderedCountries = [...requested].sort();
  for (const country of orderedCountries) {
    for (let year = startYear; year <= endYear; year++) {
      const growth = lookup.get(`${country}:${GROWTH}:${year}`);
      const current = lookup.get(`${country}:${UNEMPLOYMENT}:${year}`);
      const previous = lookup.get(`${country}:${UNEMPLOYMENT}:${year - 1}`);
      const change = admitted(current) && admitted(previous) && current.updated_at === previous.updated_at
        ? current.value - previous.value : null;
      rows.push({ country, year, values: { [CHANGE]: change, [GROWTH]: admitted(growth) ? growth.value : null } });
      if (change === null || !current || !previous || !admitted(growth)) continue;
      for (const row of [growth, current, previous]) sourceUrls.add(row.source_url);
      points.push({ country, year, growthPercent: growth.value, unemploymentChangePp: change, observationIds: {
        growth: growth.observation_id, unemployment: current.observation_id, previousUnemployment: previous.observation_id,
      } });
    }
  }

  const analysis = analyzeExploratoryPanel(rows, {
    outcome: CHANGE, explanatory_variables: [GROWTH], countries: orderedCountries,
    start_year: startYear, end_year: endYear, fixed_effects: "country_year", standard_errors: "cluster_country",
  }, WORKSPACE_MODELS_APPROVED);
  if (!analysis.result) throw new Error(`Growth and unemployment regression unavailable: ${analysis.reason}`);
  const term = analysis.result.coefficients[0];
  if (term.standard_error <= 0) throw new Error("No variation for country-clustered inference.");
  return {
    coefficient: term.coefficient, standardError: term.standard_error,
    confidenceInterval95: { lower: term.ci_95_low, upper: term.ci_95_high },
    unit: "percentage points of annual unemployment-rate change per percentage point of real GDP growth",
    sample: analysis.sample, diagnostics: analysis.result.diagnostics, points, sources: [...sourceUrls].sort(),
    interpretation: "Contemporaneous historical association with country and year fixed effects and a shared slope. Country-clustered intervals are approximate with few countries.",
  };
}
