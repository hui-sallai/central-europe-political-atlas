// Display data for the descriptive analyses shown in two question-first workspaces. Built at export time from
// the published descriptive layers, like workspaceEvidence.ts; the panels receive only these compact rows.
// Never read by composite indices, scenarios, panel, VAR or LP code.
import annualHistory from "@/data/historical/annual_descriptive_history.json";
import regionalHistory from "@/data/historical/regional_descriptive_history.json";
import observationsJson from "@/data/observations/observations.json";
import { williamsonSeries, type CountryYearValue, type WilliamsonPoint } from "@/lib/convergence";
import { debtDecomposition, EURO_SINCE, type DebtGap, type DebtRow, type LayeredValue } from "@/lib/debtDynamics";

type AnnualRecord = { country_slug: string; indicator: string; year: number; value: number | null };
type RegionalRecord = { region_id: string; indicator: string; statistical_year: number; value: number | null; comparability_status: string };

const annual = (annualHistory as { records: AnnualRecord[] }).records;
const observations = (observationsJson as { records: AnnualRecord[] }).records;

export type RegionalDispersion = { country: string; regions: number; points: WilliamsonPoint[] };
export type ConvergenceInputs = { pps: CountryYearValue[]; regional: RegionalDispersion[]; regionalUnavailable: string[] };
export type DebtCountry = { country: string; euroSince: number | null; rows: DebtRow[]; gaps: DebtGap[] };

/** GDP per capita in PPS (annual layer) and the population-weighted regional dispersion by country. */
export function convergenceInputs(): ConvergenceInputs {
  const pps = annual.filter((row) => row.indicator === "gdp_per_capita_pps" && row.value !== null && row.value > 0)
    .map((row) => ({ country: row.country_slug, year: row.year, value: row.value as number }));
  const { regions, records } = regionalHistory as unknown as { regions: Record<string, { country_id: string }>; records: RegionalRecord[] };
  const byCountry = new Map<string, string[]>();
  for (const [region, meta] of Object.entries(regions)) byCountry.set(meta.country_id, [...(byCountry.get(meta.country_id) ?? []), region]);
  const population = new Map(records.filter((row) => row.indicator === "regional_population" && row.value !== null).map((row) => [`${row.region_id}|${row.statistical_year}`, row.value as number]));
  // Only values whose codes are stable in that year's NUTS version and every later one enter a trend.
  const comparable = records.filter((row) => row.indicator === "regional_gdp_per_capita" && row.value !== null && row.comparability_status === "comparable_stable_code");
  const regional: RegionalDispersion[] = [], regionalUnavailable: string[] = [];
  for (const [country, regionIds] of [...byCountry.entries()].sort()) {
    const rows = comparable.filter((row) => regionIds.includes(row.region_id)).flatMap((row) => {
      const people = population.get(`${row.region_id}|${row.statistical_year}`);
      return people ? [{ region: row.region_id, year: row.statistical_year, value: row.value as number, population: people }] : [];
    });
    const years = [...new Set(rows.map((row) => row.year))].sort((a, b) => a - b);
    const points = williamsonSeries(rows, regionIds, years);
    if (points.length >= 2) regional.push({ country, regions: regionIds.length, points });
    else regionalUnavailable.push(country);
  }
  return { pps, regional, regionalUnavailable };
}

/** Debt-ratio decomposition per country, from the annual layer (to 2020) and the current observations (2021–). */
export function debtInputs(): DebtCountry[] {
  const layered = (indicator: string) => {
    const map = new Map<string, Map<number, LayeredValue>>();
    const add = (rows: AnnualRecord[], layer: string) => {
      for (const row of rows) {
        if (row.indicator !== indicator || row.value === null) continue;
        const series = map.get(row.country_slug) ?? new Map<number, LayeredValue>();
        series.set(row.year, { value: row.value, layer });
        map.set(row.country_slug, series);
      }
    };
    add(annual, "annual_history");
    add(observations, "observations");
    return map;
  };
  const debt = layered("government_debt_gdp"), balance = layered("fiscal_balance_gdp"), gdp = layered("gdp_current_eur");
  return [...debt.keys()].sort().map((country) => ({
    country,
    euroSince: EURO_SINCE[country] ?? null,
    ...debtDecomposition({ debt: debt.get(country)!, balance: balance.get(country) ?? new Map(), gdpEuro: gdp.get(country) ?? new Map(), euroSince: EURO_SINCE[country] ?? null }),
  }));
}
