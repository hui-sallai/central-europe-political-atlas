// Only read the admitted Eurostat mirror. Atlas shares use cells from one table, country, year and unit.
type Column = "table" | "geo" | "measure" | "product" | "partner" | "unit";
interface EnergyFile {
  schema_version: string;
  periods: number[];
  dictionaries: Record<Column, string[]>;
  rows: [number, number, number, number, number, number, (number | null)[]][];
  flags: Record<string, string>;
  labels: Record<"product" | "measure" | "partner" | "unit", Record<string, string>>;
  tables: Record<string, { label: string; definition: string }>;
  queries: { table: string; geo: string; url: string; retrieved_at: string }[];
}

export function decodeEnergy(file: EnergyFile) {
  if (file.schema_version !== "atlas-energy-eurostat-store-v1") throw new Error("Unsupported energy store");
  const d = file.dictionaries;
  const index = new Map<string, number>();
  file.rows.forEach(([t, g, m, p, c, u], i) =>
    index.set([d.table[t], d.geo[g], d.measure[m], d.product[p], d.partner[c], d.unit[u]].join(":"), i));
  return { ...file, index };
}

export type EnergyStore = ReturnType<typeof decodeEnergy>;

let request: Promise<EnergyStore> | undefined;
export function loadEnergy() {
  return request ??= fetch("/research-data/energy_observations.json").then(async response => {
    if (!response.ok) throw new Error("Energy data unavailable");
    return decodeEnergy(await response.json());
  }).catch(error => {
    request = undefined;
    throw error;
  });
}

type Slice = [measure: string, product: string, partner?: string];
type Dimension = "product" | "measure" | "partner";
interface SeriesSpec {
  label: [string, string];
  table: string;
  unit: string;
  dimension?: Dimension;
  initial: string;
  numerator: Slice;
  denominator?: Slice;
}

function renewables(zh: string, en: string, measure: string): SeriesSpec {
  return {label: [zh, en], table: "nrg_ind_ren", unit: "PC", initial: measure, numerator: [measure, "-"]};
}

const balance = {table: "nrg_bal_c", unit: "KTOE"};
const dependency = {table: "nrg_ind_id", unit: "PC"};
const industry: Slice = ["FC_IND_E", "TOTAL"];
const consumption: Slice = ["GIC", "TOTAL"];

export const energySeries = {
  energy_import_dependency_total: {label: ["能源进口依赖度", "Energy import dependency"], ...dependency, initial: "TOTAL", numerator: ["VALUE", "TOTAL"]},
  energy_import_dependency_gas: {label: ["天然气进口依赖度", "Gas import dependency"], ...dependency, initial: "G3000", numerator: ["VALUE", "G3000"]},
  energy_gic_mix: {label: ["国内能源消费总量构成", "Gross inland consumption by fuel"], ...balance, dimension: "product", initial: "G3000", numerator: consumption, denominator: consumption},
  energy_self_sufficiency: {label: ["一次能源生产占国内消费总量", "Primary production as a share of gross inland consumption"], ...balance, initial: "TOTAL", numerator: ["PPRD", "TOTAL"], denominator: consumption},
  electricity_mix: {label: ["发电量构成", "Gross electricity generation by fuel"], table: "nrg_bal_peh", unit: "GWH", dimension: "product", initial: "RA000", numerator: ["GEP", "TOTAL"], denominator: ["GEP", "TOTAL"]},
  renewable_share_overall: renewables("可再生能源占比 · 总体", "Renewable share · overall", "REN"),
  renewable_share_electricity: renewables("可再生能源占比 · 电力", "Renewable share · electricity", "REN_ELC"),
  renewable_share_heating: renewables("可再生能源占比 · 供热与制冷", "Renewable share · heating and cooling", "REN_HEAT_CL"),
  renewable_share_transport: renewables("可再生能源占比 · 交通", "Renewable share · transport", "REN_TRA"),
  gas_supplier_share: {label: ["天然气进口来源占比", "Gas imports by reported origin"], table: "nrg_ti_gas", unit: "TJ_GCV", dimension: "partner", initial: "NSP", numerator: ["VALUE", "G3000"], denominator: ["VALUE", "G3000", "TOTAL"]},
  industry_gas_share: {label: ["天然气占工业终端用能比重", "Gas share of industrial final energy use"], ...balance, initial: "G3000", numerator: ["FC_IND_E", "G3000"], denominator: industry},
  industry_electricity_share: {label: ["电力占工业终端用能比重", "Electricity share of industrial final energy use"], ...balance, initial: "E7000", numerator: ["FC_IND_E", "E7000"], denominator: industry},
  industry_energy_by_branch: {label: ["工业终端用能分行业占比", "Industrial final energy use by branch"], ...balance, dimension: "measure", initial: "FC_IND_CPC_E", numerator: industry, denominator: industry},
  energy_intensity: {label: ["能源强度", "Energy intensity"], table: "nrg_ind_ei", unit: "KGOE_TEUR", dimension: "measure", initial: "EI_GDP_CLV15", numerator: ["EI_GDP_CLV15", "-"]},
} satisfies Record<string, SeriesSpec>;
export type EnergySeries = keyof typeof energySeries;

function keys(store: EnergyStore, geo: string, series: EnergySeries, category: string) {
  const spec: SeriesSpec = energySeries[series];
  const unit = category === "EI_GDP_PPS" ? "KGOE_TEUR_PPS" : spec.unit;
  const select = ([measure, product, partner = "-"]: Slice) => {
    const key = [spec.table, geo, measure, product, partner, unit].join(":");
    return {key, row: store.index.get(key), unit};
  };
  const [measure, product] = spec.numerator;
  const first = select([
    spec.dimension === "measure" ? category : measure,
    spec.dimension === "product" ? category : product,
    spec.dimension === "partner" ? category : "-",
  ]);
  return spec.denominator ? [first, select(spec.denominator)] : [first];
}

function allowedCategory(series: EnergySeries, category: string) {
  const spec: SeriesSpec = energySeries[series];
  if (!spec.dimension) return category === spec.initial;
  if (series === "industry_energy_by_branch") return /^FC_IND_\w+_E$/.test(category);
  return category !== "TOTAL" && category !== "-";
}

export function energyCategories(store: EnergyStore, geo: string, series: EnergySeries) {
  const spec: SeriesSpec = energySeries[series];
  const choices = spec.dimension ? store.dictionaries[spec.dimension] : [spec.initial];
  return choices.filter(code => allowedCategory(series, code) && keys(store, geo, series, code)[0].row !== undefined);
}

export function energyPeriods(store: EnergyStore, geo: string, series: EnergySeries, category: string) {
  if (!allowedCategory(series, category)) return [];
  const refs = keys(store, geo, series, category);
  return store.periods.filter((_, j) => refs.every(({row}) => row !== undefined && store.rows[row][6][j] != null));
}

export function unidentifiedOrigin(code: string) {
  return code === "NSP" || code.endsWith("_OTH");
}

export type EnergyStatus = "missing" | "unidentified" | "zero-denominator" | "provisional" | "available";

export function energyValue(store: EnergyStore, geo: string, series: EnergySeries, category: string, year: number) {
  const spec: SeriesSpec = energySeries[series];
  const j = store.periods.indexOf(year);
  const inputs = keys(store, geo, series, category).map(({key, unit, row}) => ({
    id: key + ":" + year, unit,
    value: row === undefined ? null : store.rows[row][6][j] ?? null,
    flag: row === undefined ? undefined : store.flags[row + ":" + j],
  }));
  const first = inputs[0].value;
  const denominator = inputs[1]?.value;
  const unit = spec.denominator || spec.unit === "PC" ? "%" : inputs[0].unit;
  function result(value: number | null, status: EnergyStatus) {
    return {value, status, unit, inputs, calculated: !!spec.denominator};
  }
  if (!allowedCategory(series, category) || first === null || denominator === null) return result(null, "missing");
  if (denominator === 0) return result(null, "zero-denominator");
  if (series === "gas_supplier_share" && category === "RU" && first === 0 && denominator) {
    // Regional buckets do not identify individual suppliers. Border reporting also obscures production origin.
    let unidentified = 0;
    for (const code of store.dictionaries.partner.filter(unidentifiedOrigin)) {
      const {row} = keys(store, geo, series, code)[0];
      if (row !== undefined) unidentified += store.rows[row][6][j] ?? 0;
    }
    if (unidentified > denominator * 0.1 || ["HR", "RO", "SI"].includes(geo)) return result(null, "unidentified");
  }
  const value = denominator === undefined ? first : first / denominator * 100;
  return result(value, inputs.some(input => input.flag === "p") ? "provisional" : "available");
}
