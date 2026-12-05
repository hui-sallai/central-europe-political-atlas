// Descriptive convergence measures. No interpolation: a country or region enters a window only
// when it has a value in every year of that window, so the set compared never changes inside it.

export type CountryYearValue = { country: string; year: number; value: number };
export type SigmaPoint = { year: number; countries: number; mean: number; cv: number; maxMinRatio: number };
export type BetaPoint = { country: string; initial: number; final: number; averageGrowth: number };
export type BetaResult = { slope: number; intercept: number; points: BetaPoint[] };
export type RegionYearValue = { region: string; year: number; value: number; population: number };
export type WilliamsonPoint = { year: number; regions: number; index: number };

const index = (rows: CountryYearValue[]) => new Map(rows.map((row) => [`${row.country}|${row.year}`, row.value]));

/** Countries with a positive value in every year from start to end. */
export function balancedCountries(rows: CountryYearValue[], start: number, end: number): string[] {
  const values = index(rows);
  const countries = [...new Set(rows.map((row) => row.country))].sort();
  return countries.filter((country) => {
    for (let year = start; year <= end; year += 1) if (!((values.get(`${country}|${year}`) ?? 0) > 0)) return false;
    return true;
  });
}

/** Unweighted dispersion across a fixed set of countries: coefficient of variation and highest ÷ lowest. */
export function sigmaSeries(rows: CountryYearValue[], countries: string[], start: number, end: number): SigmaPoint[] {
  const values = index(rows);
  const points: SigmaPoint[] = [];
  for (let year = start; year <= end; year += 1) {
    const observed = countries.map((country) => values.get(`${country}|${year}`)).filter((value): value is number => value !== undefined && value > 0);
    if (observed.length !== countries.length || observed.length < 2) continue;
    const mean = observed.reduce((total, value) => total + value, 0) / observed.length;
    const deviation = Math.sqrt(observed.reduce((total, value) => total + (value - mean) ** 2, 0) / observed.length);
    points.push({ year, countries: observed.length, mean, cv: deviation / mean, maxMinRatio: Math.max(...observed) / Math.min(...observed) });
  }
  return points;
}

/**
 * Average annual log growth (percent) from start to end against the log of the start-year level, with the
 * ordinary least-squares line through the countries. A negative slope means lower starting levels grew faster.
 */
export function betaConvergence(rows: CountryYearValue[], countries: string[], start: number, end: number): BetaResult | null {
  if (end <= start) return null;
  const values = index(rows);
  const points = countries.flatMap((country) => {
    const initial = values.get(`${country}|${start}`), final = values.get(`${country}|${end}`);
    return initial && final && initial > 0 && final > 0 ? [{ country, initial, final, averageGrowth: 100 * (Math.log(final) - Math.log(initial)) / (end - start) }] : [];
  });
  if (points.length < 3) return null;
  const xs = points.map((point) => Math.log(point.initial)), ys = points.map((point) => point.averageGrowth);
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length, meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
  const sxx = xs.reduce((total, x) => total + (x - meanX) ** 2, 0);
  if (sxx === 0) return null;
  const slope = xs.reduce((total, x, i) => total + (x - meanX) * (ys[i] - meanY), 0) / sxx;
  return { slope, intercept: meanY - slope * meanX, points };
}

/**
 * Population-weighted coefficient of variation of regional values (Williamson index) for each year in which
 * every region of the set has a value and a population. Years missing any region are skipped, not filled.
 */
export function williamsonSeries(rows: RegionYearValue[], regions: string[], years: number[]): WilliamsonPoint[] {
  const byKey = new Map(rows.map((row) => [`${row.region}|${row.year}`, row]));
  return years.flatMap((year) => {
    const observed = regions.map((region) => byKey.get(`${region}|${year}`)).filter((row): row is RegionYearValue => Boolean(row && row.value > 0 && row.population > 0));
    if (observed.length !== regions.length || observed.length < 3) return [];
    const population = observed.reduce((total, row) => total + row.population, 0);
    const mean = observed.reduce((total, row) => total + row.population * row.value, 0) / population;
    const variance = observed.reduce((total, row) => total + row.population / population * (row.value - mean) ** 2, 0);
    return [{ year, regions: observed.length, index: Math.sqrt(variance) / mean }];
  });
}
