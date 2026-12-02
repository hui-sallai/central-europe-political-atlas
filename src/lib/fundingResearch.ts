// Read-only projections of the Commission and Eurostat series in the admitted mirror.
type Dimension = "source" | "geo" | "programme_period" | "fund" | "stage" | "measure" | "basis" | "unit";
type Values = (number | null)[];
type RawRow = [number, number, number, number, number, number, number, number, Values];
type Extract = { url: string; retrieved_at?: string; read_at?: string };
interface RawFunding {
  schema_version: string;
  dictionaries: Record<Dimension, string[]>;
  periods: string[];
  rows: RawRow[];
  labels: { interreg: Record<string, string> };
  sources: {
    cohesion: (Extract & {dataset: string})[];
    eurostat_rrf: (Extract & {table: string; geo: string})[];
    ipa_serbia: Extract;
  };
}

type FundingRow = Record<Dimension, string> & { values: Values };

export function decodeFunding(data: RawFunding) {
  if (data.schema_version !== "atlas-eu-funding-store-v1") throw new Error("Unsupported EU funding format");
  const d = data.dictionaries;
  const rows: FundingRow[] = data.rows.map(([source, geo, programme, fund, stage, measure, basis, unit, values]) => ({
    source: d.source[source], geo: d.geo[geo], programme_period: d.programme_period[programme],
    fund: d.fund[fund], stage: d.stage[stage], measure: d.measure[measure], basis: d.basis[basis],
    unit: d.unit[unit], values,
  }));
  return { rows, sources: data.sources, periods: data.periods, labels: data.labels };
}
export type FundingStore = ReturnType<typeof decodeFunding>;

let pending: Promise<FundingStore> | undefined;
export function loadFunding() {
  return pending ??= fetch("/research-data/eu_funding_observations.json").then(async response => {
    if (!response.ok) throw new Error("EU funding data unavailable");
    return decodeFunding(await response.json());
  }).catch(error => {
    pending = undefined;
    throw error;
  });
}

export const fundingLabels = {
  cohesion_allocation: ["现行欧盟计划金额", "Current EU plan"],
  cohesion_initial_allocation: ["初次采纳的欧盟计划金额", "Initial EU plan"],
  cohesion_cycle_allocation: ["实施报告中的欧盟计划金额", "EU allocation in implementation report"],
  cohesion_total_allocation: ["计划总成本", "Planned total cost"],
  cohesion_selection_rate: ["项目入选率（欧盟名义金额）", "Project selection rate (EU notional)"],
  cohesion_selection_eu: ["入选项目的欧盟名义金额", "Selected projects · EU notional amount"],
  cohesion_selection_cost: ["入选项目合格总成本", "Total eligible cost of selected projects"],
  cohesion_declared_rate: ["支出申报率（欧盟名义金额）", "Declared expenditure rate (EU notional)"],
  cohesion_declared_eu: ["已申报支出（欧盟名义金额）", "Declared expenditure · EU notional amount"],
  cohesion_declared_cost: ["已申报合格总支出", "Total eligible expenditure declared"],
  cohesion_payment_rate: ["欧盟累计支付占现行计划的比重", "Cumulative EU payments as a share of the current plan"],
  cohesion_payments: ["欧盟累计净支付", "Cumulative net EU payments"],
  cohesion_prefinancing: ["净预付款", "Net pre-financing"],
  cohesion_interim_payments: ["净中期付款", "Net interim payments"],
  cohesion_annual_payments: ["历史年度欧盟支付（按地区分配）", "Historic annual EU payments (regionalised)"],
  rrf_received_pc_allocation: ["RRF 年末累计到账占分配额比重", "RRF receipts at year end as a share of allocation"],
  rrf_received_mio_eur: ["RRF 年末累计到账金额", "RRF receipts at year end"],
  rrf_annual_receipts: ["RRF 年度到账金额", "Annual RRF receipts"],
  rrf_use_by_type: ["RRF 年度支出类别", "Annual RRF use by type"],
  ipa2_serbia_indicative: ["IPA II 年度指示性分配", "Annual indicative IPA II allocation"],
  ipa2_serbia_total: ["IPA II 规划期指示性分配", "Indicative IPA II programme allocation"],
  interreg_shared: ["Interreg VI-A 共享项目年度分配", "Shared Interreg VI-A annual programme allocation"],
} as const;

export type FundingSeries = keyof typeof fundingLabels;
export type FundingChoice = { series: FundingSeries; programme: string; fund: string; category: string };
export type FundingLine = FundingChoice & { rows: FundingRow[]; denominator?: FundingRow[] };

const measures: Record<string, FundingSeries> = {
  net_planned_eu_amount: "cohesion_allocation", actual_plan_eu_amt_latest_adop: "cohesion_allocation",
  init_plan_eu_amt_1_adoption: "cohesion_initial_allocation",
  eu_amount: "cohesion_cycle_allocation", total_amount: "cohesion_total_allocation",
  decided_eu_notional: "cohesion_selection_eu", decided_total: "cohesion_selection_cost",
  total_eligible_cost: "cohesion_selection_cost", spent_eu_notional: "cohesion_declared_eu",
  spent_total: "cohesion_declared_cost", total_eligible_expenditure: "cohesion_declared_cost",
  total_net_payments: "cohesion_payments", net_pre_financing: "cohesion_prefinancing",
  net_interim_payments: "cohesion_interim_payments", eu_payment_annual: "cohesion_annual_payments",
};
const ratios: Partial<Record<FundingSeries, [FundingSeries, FundingSeries]>> = {
  cohesion_payments: ["cohesion_payment_rate", "cohesion_allocation"],
  cohesion_selection_eu: ["cohesion_selection_rate", "cohesion_cycle_allocation"],
  cohesion_declared_eu: ["cohesion_declared_rate", "cohesion_cycle_allocation"],
};

function identify(row: FundingRow): FundingSeries | undefined {
  if (row.source === "commission:ipa2-isp-serbia") {
    return row.basis === "annual_flow" ? "ipa2_serbia_indicative" : "ipa2_serbia_total";
  }
  if (row.source === "cohesion:njgb-mwca") return "interreg_shared";
  if (row.source.startsWith("cohesion:")) return measures[row.measure];
  if (row.source === "eurostat:gov_rrf_use" && row.unit === "MIO_EUR") return "rrf_use_by_type";
  if (row.measure === "NET:F2R_F4R:STK") {
    if (row.unit === "PC_ALLOC") return "rrf_received_pc_allocation";
    if (row.unit === "MIO_EUR") return "rrf_received_mio_eur";
  }
  if (row.measure === "NET:F2R_F4R:TRN" && row.unit === "MIO_EUR") return "rrf_annual_receipts";
}

const coreFunds = new Set(["ERDF", "CF", "ESF", "YEI", "ESF+", "JTF"]);

// YEI includes its ESF matching and specific allocations. Both components remain
// individually selectable, but adding them to the published subtotal counts YEI twice.
export function fundingLines(store: FundingStore, geo: string): FundingLine[] {
  const lines: FundingLine[] = [];
  const totals = new Map<string, FundingLine>();
  for (const row of store.rows) {
    if (row.geo !== geo) continue;
    const series = identify(row);
    if (!series) continue;
    const category = ["rrf_use_by_type", "ipa2_serbia_total", "interreg_shared"].includes(series) ? row.measure : "";
    const line = { series, category, programme: row.programme_period, fund: row.fund, rows: [row] };
    lines.push(line);
    const historical = series === "cohesion_annual_payments";
    if (series.startsWith("cohesion_") && (historical || coreFunds.has(row.fund))) {
      const key = series + ":" + line.programme;
      const previous = totals.get(key);
      if (previous) previous.rows.push(row);
      else totals.set(key, { ...line, fund: historical ? "ALL_REPORTED" : "COHESION", rows: [row] });
    }
  }
  lines.unshift(...totals.values());
  const rates: FundingLine[] = [];
  for (const line of lines) {
    const ratio = ratios[line.series];
    if (!ratio) continue;
    const plan = lines.find(other => other.series === ratio[1] && other.programme === line.programme
      && other.fund === line.fund && other.rows[0].source === line.rows[0].source);
    if (plan) rates.push({ ...line, series: ratio[0], denominator: plan.rows });
  }
  return [...lines, ...rates];
}

export function sumFunding(rows: readonly FundingRow[], index: number) {
  const fields = ["source", "geo", "programme_period", "stage", "basis", "unit", "measure"] as const;
  const funds = new Set(rows.map(row => row.fund));
  if (funds.size !== rows.length || rows.some(row => fields.some(key => row[key] !== rows[0][key]))
    || (rows.length > 1 && (rows[0].unit !== "EUR" || (funds.has("YEI") && rows.some(row => row.fund.startsWith("YEI ")))))) {
    throw new Error("Incompatible funding aggregation");
  }
  const observed = rows.filter(row => row.values[index] != null);
  return {
    funds: observed.map(row => row.fund).sort(),
    value: observed.length ? observed.reduce((sum, row) => sum + row.values[index]!, 0) : null,
  };
}

export function fundingHistory(store: FundingStore, line: FundingLine) {
  const { rows, denominator } = line;
  if (denominator) {
    const expected = ratios[identify(rows[0])!];
    if (line.series !== expected?.[0] || identify(denominator[0]) !== expected[1]
      || (["geo", "source", "programme_period", "unit", "basis"] as const).some(field => rows[0][field] !== denominator[0][field])) {
      throw new Error("Incompatible funding ratio");
    }
  }
  return store.periods.flatMap((period, index) => {
    if (!rows.some(row => row.values[index] != null)) return [];
    const amount = sumFunding(rows, index);
    const plan = denominator && sumFunding(denominator, index);
    const value = !plan ? amount.value
      : plan.value && plan.funds.join("|") === amount.funds.join("|") ? 100 * amount.value! / plan.value : null;
    return [{ period, value, amount, plan }];
  });
}

export function fundingExtract(store: FundingStore, line: FundingLine): Extract {
  const { geo, source } = line.rows[0];
  if (source.startsWith("eurostat:")) {
    return store.sources.eurostat_rrf.find(e => e.geo === geo && source === "eurostat:" + e.table)!;
  }
  if (source.startsWith("cohesion:")) return store.sources.cohesion.find(e => source === "cohesion:" + e.dataset)!;
  return store.sources.ipa_serbia;
}
