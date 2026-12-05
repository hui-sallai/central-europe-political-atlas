// Accounting decomposition of the annual change in the general-government debt ratio.
//   Δd_t = −b_t + (other factors)
// where d is gross debt (% GDP) and b the overall balance (% GDP, surplus positive). Where nominal GDP
// growth in the debt's own currency is known (euro used in both years), "other factors" splits into
//   growth effect = −d_{t−1} · g_t / (1 + g_t)   and   stock-flow and other = the remainder.
// The split is an identity applied to published ratios; it does not explain why debt changed.

export type LayeredValue = { value: number; layer: string };
export type DebtInputs = {
  debt: Map<number, LayeredValue>;
  balance: Map<number, LayeredValue>;
  /** Nominal GDP in euro; used only for years in which the country used the euro in both t−1 and t. */
  gdpEuro: Map<number, LayeredValue>;
  euroSince: number | null;
};
export type DebtRow = {
  year: number;
  debt: number;
  change: number;
  deficit: number;
  other: number;
  growth: number | null;
  stockFlow: number | null;
};
export type DebtGap = { year: number; reason: "missing" | "vintage_seam" };

/** Both years of a difference must come from the same published layer; a seam between layers is not differenced. */
export function debtDecomposition({ debt, balance, gdpEuro, euroSince }: DebtInputs): { rows: DebtRow[]; gaps: DebtGap[] } {
  const years = [...debt.keys()].sort((a, b) => a - b);
  const rows: DebtRow[] = [], gaps: DebtGap[] = [];
  for (const year of years.slice(1)) {
    const current = debt.get(year), previous = debt.get(year - 1), surplus = balance.get(year);
    if (!current || !previous || !surplus) { gaps.push({ year, reason: "missing" }); continue; }
    if (current.layer !== previous.layer || surplus.layer !== current.layer) { gaps.push({ year, reason: "vintage_seam" }); continue; }
    const change = current.value - previous.value;
    const deficit = -surplus.value;
    const other = change - deficit;
    const gdpNow = gdpEuro.get(year), gdpBefore = gdpEuro.get(year - 1);
    const euroBothYears = euroSince !== null && year - 1 >= euroSince;
    const growthKnown = euroBothYears && gdpNow && gdpBefore && gdpNow.layer === gdpBefore.layer && gdpBefore.value > 0;
    const growthRate = growthKnown ? gdpNow.value / gdpBefore.value - 1 : null;
    const growth = growthRate === null ? null : -previous.value * growthRate / (1 + growthRate);
    rows.push({ year, debt: current.value, change, deficit, other, growth, stockFlow: growth === null ? null : other - growth });
  }
  return { rows, gaps };
}

/** Year each country first used the euro (Atlas countries only); null where it never has. */
export const EURO_SINCE: Record<string, number | null> = {
  austria: 1999, germany: 1999, slovenia: 2007, slovakia: 2009, croatia: 2023,
  czechia: null, hungary: null, poland: null, romania: null, serbia: null,
};
