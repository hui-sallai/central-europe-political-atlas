import { tradeUnavailable, type TradeGroup } from "../tradeNetworkPresentation";

export type GermanTradeGroup = TradeGroup;
export type HicpRows = readonly (readonly unknown[])[];
export interface SerbiaHicpInput {
  period: string;
  shockPercentagePoints: number;
}
export interface GermanExportInput {
  year: number;
  partner: string;
  shockPercent: number;
}

const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const hicpDefinition = 'prc_hicp_minr:{"coicop18":"TOTAL","unit":"I15"}';
const priorYearMonth = (period: string) => String(Number(period.slice(0, 4)) - 1) + period.slice(4);

function serbiaIndices(rows: HicpRows) {
  const values = new Map<string, number | null>();
  for (const [id, country, period, indicator, value, transformation, unit, semantics, adjustment, definition, source, status] of rows) {
    if (country !== "serbia" || indicator !== "hicp_monthly_index" ||
        typeof period !== "string" || !monthPattern.test(period)) continue;
    const valid = id === `hf:serbia:hicp_monthly_index:${period}` &&
      transformation === "level" && unit === "I15" && semantics === "index_level" &&
      adjustment === "NSA" && definition === hicpDefinition && source === "Eurostat prc_hicp_minr" &&
      status === "official" && typeof value === "number" && Number.isFinite(value) && value > 0;
    values.set(period, valid && !values.has(period) ? value : null);
  }
  return values;
}

export function serbiaHicpPeriods(rows: HicpRows): string[] {
  const values = serbiaIndices(rows);
  return [...values.keys()].filter(period => values.get(period) != null && values.get(priorYearMonth(period)) != null).sort();
}

/** Change in the selected month's index if its index-implied year-on-year rate rises by s percentage points. */
export function runSerbiaHicp(rows: HicpRows, period: string, shockPercentagePoints: number) {
  if (!monthPattern.test(period) || !Number.isFinite(shockPercentagePoints) ||
      shockPercentagePoints < 0 || shockPercentagePoints > 5) {
    throw new Error("Select a month and an inflation increment between 0 and 5 percentage points.");
  }
  const values = serbiaIndices(rows);
  const baseline = values.get(period);
  const priorPeriod = priorYearMonth(period);
  const priorIndex = values.get(priorPeriod);
  if (baseline == null || priorIndex == null) {
    throw new Error("Both months require one official Serbian all-items HICP index with 2015 = 100.");
  }
  const baselineYoyPercent = (baseline / priorIndex - 1) * 100;
  const change = priorIndex * (shockPercentagePoints / 100);
  return {
    period, priorPeriod, priorIndex, baselineYoyPercent, scenarioYoyPercent: baselineYoyPercent + shockPercentagePoints,
    baseline, scenario: baseline + change, change,
    unit: "index (2015=100)", changeUnit: "index points", observationIds: [
      `hf:serbia:hicp_monthly_index:${priorPeriod}`, `hf:serbia:hicp_monthly_index:${period}`,
    ],
  };
}

function germanExportGroup(rows: readonly TradeGroup[], year: number) {
  const groups = rows.filter(row => row.reporter === "germany" && row.year === year && row.flow === "exports");
  const group = groups[0];
  if (groups.length !== 1 || tradeUnavailable(group, "trade-network-ui-pack-v1.3")) return null;
  const coverage = group.coverage;
  if (!coverage || coverage.reporter_country !== "germany" || coverage.year !== year || coverage.flow !== "exports" ||
      coverage.world_total == null || !Number.isFinite(coverage.world_total) || coverage.world_total <= 0) return null;
  return { partners: group.top_partners, worldExportsUsd: coverage.world_total };
}

function externalDestinations(group: NonNullable<ReturnType<typeof germanExportGroup>>) {
  return group.partners.filter(({ partner, value, iso3 }) =>
    partner !== "germany" && partner !== "world" && !!iso3 && /^[A-Z]{3}$/.test(iso3) && iso3 !== "DEU" &&
    Number.isFinite(value) && value >= 0 && value <= group.worldExportsUsd &&
    group.partners.filter(p => p.partner === partner || p.iso3 === iso3).length === 1);
}

export function germanExportYears(rows: readonly TradeGroup[]): number[] {
  const years = new Set(rows.filter(r => r.reporter === "germany" && r.flow === "exports").map(r => r.year));
  return [...years].filter(year => germanExportPartners(rows, year).length > 0).sort((a, b) => a - b);
}

export function germanExportPartners(rows: readonly TradeGroup[], year: number) {
  const group = germanExportGroup(rows, year);
  return group ? externalDestinations(group) : [];
}

/** Conditional total goods exports when the selected destination buys a given percentage less at fixed prices. */
export function runGermanExportExposure(rows: readonly TradeGroup[], year: number, partner: string, shockPercent: number) {
  if (!Number.isInteger(year) || !Number.isFinite(shockPercent) || shockPercent < -20 || shockPercent > 0) {
    throw new Error("Select a year and a destination purchase change between −20% and 0%.");
  }
  const group = germanExportGroup(rows, year);
  const destination = group && externalDestinations(group).find(p => p.partner === partner);
  if (!group || !destination) {
    throw new Error("Select a published German export destination with a matched world export total for this year.");
  }
  const { worldExportsUsd } = group;
  const partnerExportsUsd = destination.value;
  const change = partnerExportsUsd === 0 || shockPercent === 0 ? 0 : partnerExportsUsd * (shockPercent / 100);
  return {
    year, partner, worldExportsUsd, partnerExportsUsd, exposurePercent: partnerExportsUsd / worldExportsUsd * 100,
    baseline: worldExportsUsd, scenario: worldExportsUsd + change, change, worldChangePercent: change / worldExportsUsd * 100,
    unit: "current USD", partnerIso3: destination.iso3, observationIds: [
      `germany:${partner}:${year}:exports`, `germany:world:${year}:exports`,
    ],
  };
}
