import countries from "../../data/countries/countries.json" with { type: "json" };

const tariffs = {
  household: {
    indicator: "household_electricity_price", table: "nrg_pc_204", band: "KWH2500-4999",
    minKwh: 2_500, maxKwhExclusive: 5_000,
  },
  non_household: {
    indicator: "industrial_electricity_price", table: "nrg_pc_205", band: "MWH500-1999",
    minKwh: 500_000, maxKwhExclusive: 2_000_000,
  },
} as const;

export interface ElectricityInput {
  country: string;
  year: number;
  sector: keyof typeof tariffs;
  shockPercent: number;
  annualKwh?: number;
  firstHalfShare?: number;
}

/** Fields used from the canonical observation schema. The acquisition stores S1/S2
 * prices in numerator/denominator for these two indicators, with a URL for each. */
export interface ElectricityObservation {
  id: string;
  country: string;
  country_slug: string;
  year: number;
  indicator: string;
  value: number | null;
  unit: string;
  source: string;
  source_dataset?: string;
  status: string;
  applicability_status?: string;
  comparability_status?: string;
  review_required?: boolean;
  calculation_year?: number;
  calculation_formula?: string;
  numerator?: number | null;
  denominator?: number | null;
  numerator_source_url?: string;
  denominator_source_url?: string;
}

function semesterObservation(price: number | null | undefined, source: string | undefined,
  table: string, geo: string, band: string, period: string) {
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0 || !source) {
    throw new Error(`Missing or invalid observed electricity price for ${period}.`);
  }
  const url = new URL(source);
  const expected = {
    geo, freq: "S", currency: "EUR", tax: "I_TAX", unit: "KWH", nrg_cons: band,
    sinceTimePeriod: period, untilTimePeriod: period,
  };
  const exact = Object.entries(expected).every(([key, value]) =>
    url.searchParams.getAll(key).length === 1 && url.searchParams.get(key) === value);
  const products = url.searchParams.getAll("siec");
  const isElectricity = products.length === 0 || (products.length === 1 && products[0] === "E7000");
  if (!isElectricity || url.origin !== "https://ec.europa.eu" ||
      url.pathname !== `/eurostat/api/dissemination/statistics/1.0/data/${table}` || !exact) {
    throw new Error(`Electricity source does not identify the selected tariff and semester ${period}.`);
  }
  return { period, priceEurPerKwh: price, source };
}

function values(baseline: number, shockPercent: number) {
  const change = baseline * (shockPercent / 100);
  const scenario = baseline + change;
  if (!Number.isFinite(scenario) || !Number.isFinite(change)) {
    throw new Error("The electricity scenario exceeds the supported numeric range.");
  }
  return { baseline, scenario, change };
}

/** Conditional expenditure at fixed use for a customer in one Eurostat consumption band. */
export function runElectricity(records: readonly ElectricityObservation[], input: ElectricityInput) {
  const { country, year, sector, shockPercent, annualKwh } = input;
  const geo = countries.records.find(row => row.slug === country);
  if (!geo || !Number.isInteger(year) || (sector !== "household" && sector !== "non_household")) {
    throw new Error("Select an Atlas country, a year, and a household or non-household tariff.");
  }
  if (!Number.isFinite(shockPercent) || shockPercent < -100) {
    throw new Error("The change in the tax-inclusive price must be finite and at least −100%.");
  }
  const firstHalfShare = input.firstHalfShare === undefined ? 0.5 : input.firstHalfShare;
  if (!Number.isFinite(firstHalfShare) || firstHalfShare < 0 || firstHalfShare > 1) {
    throw new Error("The first-half share of annual consumption must be between 0 and 1.");
  }
  const tariff = tariffs[sector];
  if (annualKwh !== undefined && (!Number.isFinite(annualKwh) ||
      annualKwh < tariff.minKwh || annualKwh >= tariff.maxKwhExclusive)) {
    throw new Error(`Annual consumption must be at least ${tariff.minKwh} and below ${tariff.maxKwhExclusive} kWh for this tariff.`);
  }

  const matches = records.filter(r => r.country_slug === country && r.year === year && r.indicator === tariff.indicator);
  if (matches.length !== 1) throw new Error("Expected one canonical electricity price for the country, year, and sector.");
  const row = matches[0];
  if (!row.id || row.country !== geo.iso3 || row.source !== "eurostat" ||
      row.source_dataset !== `Eurostat ${tariff.table}` || row.unit !== "欧元/kWh" ||
      row.status !== "calculated" || row.applicability_status !== "applicable" ||
      row.comparability_status !== "comparable" || row.review_required === true ||
      row.calculation_year !== year || row.calculation_formula !== "(semester_1 + semester_2) / 2") {
    throw new Error("Electricity price metadata are incompatible with this tariff calculation.");
  }
  const s1 = semesterObservation(row.numerator, row.numerator_source_url, tariff.table, geo.iso2, tariff.band, `${year}-S1`);
  const s2 = semesterObservation(row.denominator, row.denominator_source_url, tariff.table, geo.iso2, tariff.band, `${year}-S2`);
  const average = (s1.priceEurPerKwh + s2.priceEurPerKwh) / 2;
  if (row.value === null || !Number.isFinite(row.value) || Math.abs(row.value - average) > 1e-9) {
    throw new Error("The canonical annual price must agree with the average of its semester observations.");
  }
  const price = firstHalfShare * s1.priceEurPerKwh + (1 - firstHalfShare) * s2.priceEurPerKwh;
  return {
    country, year, sector, shockPercent, annualKwh: annualKwh ?? null, firstHalfShare,
    unitPriceEurPerKwh: values(price, shockPercent),
    unitPriceEurPerMwh: values(price * 1_000, shockPercent),
    annualCostEur: annualKwh === undefined ? null : values(price * annualKwh, shockPercent),
    trace: {
      observationId: row.id, dataset: tariff.table, geo: geo.iso2, band: tariff.band, tax: "I_TAX",
      sourceAnnualMeanEurPerKwh: row.value, semesters: [s1, s2],
    },
    assumptions: {
      firstHalfShareSource: input.firstHalfShare === undefined ? "equal_half_year_use" : "user_supplied",
      priceBasis: "tax_inclusive_band_average", shockBasis: "same_proportional_retail_price_change_in_both_semesters",
      consumption: "held_fixed", annualUsageBandKwh: { minimum: tariff.minKwh, exclusiveMaximum: tariff.maxKwhExclusive },
    },
  };
}
