import { readFileSync } from "node:fs";
import { join } from "node:path";
import decision from "../../docs/research-extended-panel/approval.json";
import { countries } from "./data";
import { decodeEnergy, energyValue } from "./energyResearch";
import { monthlyEligible, type MonthlyPayload } from "./monthlyComparison";
import { monthlyComparisonData } from "./monthlyComparisonData.server";
import { structureSeries } from "./exploratoryStructure.server";
import { panelRunnableIndicators } from "./panelData";
import type { AnnualExploration, AnnualSeries } from "./exploratoryAnnualData";

function readStore(name: string) {
  return JSON.parse(readFileSync(join(process.cwd(), "src/data", name), "utf8"));
}

function energyDependency(): AnnualSeries {
  const store = decodeEnergy(readStore("energy/energy_observations.json"));
  const observations: AnnualSeries["observations"] = [];
  for (const country of countries) {
    for (const year of store.periods) {
      if (year < 2008 || year > 2025) continue;
      const cell = energyValue(store, country.iso2, "energy_import_dependency_total", "TOTAL", year);
      const flag = cell.inputs[0].flag;
      if (cell.value !== null && Number.isFinite(cell.value) && (!flag || flag === "p")) {
        observations.push({ country: country.slug, year, value: cell.value, ...(flag ? {flag} : {}) });
      }
    }
  }
  return {
    id: "energy_dependency", label: { en: "Energy import dependency", zh: "能源进口依赖度" }, unit: "%",
    definition: {
      en: "All fuels. Net energy imports divided by gross available energy. Negative values indicate net exports.",
      zh: "全部能源产品的净进口量占国内可用能源总量的比重；负值表示净出口。",
    },
    source: "Eurostat · nrg_ind_id · " + store.queries.find(q => q.table === "nrg_ind_id")!.retrieved_at.slice(0, 10) + " (2026-07-16 vintage)",
    url: "https://ec.europa.eu/eurostat/databrowser/view/nrg_ind_id/default/table", observations,
  };
}

export function industrialOutputGrowth(payload: MonthlyPayload): AnnualSeries {
  const groups = new Map<string, Map<number, Map<string, number>>>();
  for (const row of payload.rows) {
    if (row[2] !== "industrial_production_index" || row[4] === null || !monthlyEligible(row, payload)) continue;
    const [, country,, period, value] = row;
    const year = Number(period.slice(0, 4));
    // Poland switched statistical units in 2021. Use only annual means under the KAU definition.
    if (country === "poland" && year < 2021) continue;
    const years = groups.get(country) ?? new Map<number, Map<string, number>>();
    const months = years.get(year) ?? new Map<string, number>();
    if (months.has(period)) throw new Error("Duplicate eligible country-month for industrial production");
    months.set(period, value);
    years.set(year, months);
    groups.set(country, years);
  }
  const observations: AnnualSeries["observations"] = [];
  for (const [country, years] of groups) {
    const means = new Map<number, number>();
    for (const [year, months] of years) {
      if (months.size === 12) means.set(year, [...months.values()].reduce((sum, n) => sum + n, 0) / 12);
    }
    for (const [year, mean] of means) {
      const previous = means.get(year - 1);
      if (year <= 2025 && previous !== undefined && previous > 0) {
        observations.push({ country, year, value: 100 * (mean / previous - 1) });
      }
    }
  }
  return {
    id: "industrial_output_growth", label: { en: "Industrial production growth", zh: "工业生产增长率" }, unit: "%",
    definition: {
      en: "Atlas calculation for NACE B–D. Percentage change between two consecutive calendar-year means of 12 eligible monthly indices each, adjusted for seasonal and calendar effects (2021 = 100). Polish growth starts in 2022 after the 2021 change of statistical unit.",
      zh: "Atlas 按 NACE B–D 工业范围计算。取连续两个日历年各 12 个合格月度指数的均值，再计算同比变化率。指数已作季节和日历调整（2021 = 100）。波兰于 2021 年变更统计单位，增长率从 2022 年起纳入。",
    },
    source: "Eurostat · sts_inpr_m · 2026-10-19",
    url: "https://ec.europa.eu/eurostat/databrowser/view/sts_inpr_m/default/table", observations,
  };
}

type MacroObservation = {
  country: string; year: number; indicator: string; value: number | null; source_indicator: string;
  source_url: string; updated_at: string; data_status: string; comparability_status: string;
  source_reliability: string; definition_version: string; unit: string;
};

function macroSeries(): AnnualSeries[] {
  const records = readStore("panel/panel_observations.json").records as MacroObservation[];
  return [
    { id: "manufacturing_share_gdp", code: "NV.IND.MANF.ZS", unit: "% GDP",
      label: {en: "Manufacturing value added / GDP", zh: "制造业增加值占 GDP 比重"},
      definition: {en: "Manufacturing value added as a percentage of GDP, at current prices.", zh: "按现价计算的制造业增加值占 GDP 的比重。"} },
    { id: "real_gdp_growth", code: "NY.GDP.MKTP.KD.ZG", unit: "%",
      label: {en: "Real GDP growth", zh: "实际 GDP 增长率"},
      definition: {en: "Annual growth of GDP at market prices, in constant local currency.", zh: "本币不变价计算的市场价格 GDP 年增长率。"} },
  ].map(spec => {
    const cells = records.filter(r => r.indicator === spec.id && r.source_indicator === spec.code
      && r.definition_version === "world-bank-" + spec.code + "-v1" && r.unit === spec.unit
      && r.source_reliability === "A" && ["official", "verified"].includes(r.data_status)
      && r.comparability_status === "comparable" && r.value !== null && Number.isFinite(r.value));
    if (!panelRunnableIndicators.includes(spec.id) || !cells.length) throw new Error("Unavailable macro series: " + spec.id);
    return { id: spec.id, label: spec.label, unit: spec.unit, definition: spec.definition,
      source: "World Bank · " + spec.code + " · " + cells[0].updated_at, url: cells[0].source_url,
      observations: cells.map(r => ({ country: r.country, year: r.year, value: r.value! })) };
  });
}

export function annualExploration(): AnnualExploration {
  const series = [...structureSeries(), energyDependency(), industrialOutputGrowth(monthlyComparisonData()), ...macroSeries()];
  const ids = series.map(s => s.id);
  if (new Set(ids).size !== decision.variable_ids.length || ids.length !== decision.variable_ids.length ||
      ids.some(id => !decision.variable_ids.includes(id))) throw new Error("Unregistered exploratory variable");
  const rows = new Map<string, AnnualExploration["rows"][number]>();
  const variables = series.map(({ observations, ...metadata }) => {
    for (const cell of observations) {
      const key = cell.country + ":" + cell.year;
      const row = rows.get(key) ?? { country: cell.country, year: cell.year, values: {}, flags: {} };
      if (metadata.id in row.values || !Number.isFinite(cell.value)) throw new Error("Invalid annual research cell " + key + ":" + metadata.id);
      row.values[metadata.id] = cell.value;
      if (cell.flag) row.flags[metadata.id] = cell.flag;
      rows.set(key, row);
    }
    return metadata;
  });
  const terms = "https://ec.europa.eu/eurostat/help/copyright-notice";
  function disclosure(file: string, ids: string[]) {
    const record = JSON.parse(readFileSync(join(process.cwd(), file), "utf8"));
    return {variables: ids, url: record.terms_url ?? record.source_conditions?.terms_url ?? terms,
      text: {en: record.disclosure.en, zh: record.disclosure["zh-CN"]}};
  }
  const disclosures = [
    disclosure("public/research-data/trade_product_attribution.json", ["motor_export_share"]),
    disclosure("public/research-data/gvc_figaro_attribution.json", ["gvc_backward", "gvc_dva_share"]),
    disclosure("src/data/fats/fats_manifest.json", ["fats_manuf_emp_pre2021","fats_manuf_emp_ebs"]),
    disclosure("public/research-data/energy_funding_attribution.json", ["energy_dependency"]),
    {variables: ["industrial_output_growth","fdi_inward_position_gdp"], url: terms,
      text: {en:"Source: Eurostat. Cite the table and vintage shown. Atlas calculations and translations are the Atlas’s responsibility. Third-party rights and statistical confidentiality apply.",
        zh:"来源为欧盟统计局。请注明所列数据表及版本。计算与翻译由 Atlas 负责；第三方权利与统计保密规定适用。"}},
    {variables: ["real_gdp_growth","manufacturing_share_gdp"], url: "https://datacatalog.worldbank.org/public-licenses",
      text: {en:"Source: World Bank, World Development Indicators (CC BY 4.0). Atlas selects observations, translates labels and calculates exploratory associations.",
        zh:"来源为世界银行《世界发展指标》（CC BY 4.0）。Atlas 选取观测、翻译标签并计算探索性关联。"}},
  ];
  return { variables, disclosures, rows: [...rows.values()].sort((a,b) => a.country.localeCompare(b.country) || a.year - b.year),
    presets: {
      production: { outcome: "motor_export_share", predictors: ["fats_manuf_emp_pre2021","gvc_backward"], from: 2010, to: 2020 },
      energy: { outcome: "industrial_output_growth", predictors: ["energy_dependency"], from: 2016, to: 2024 },
    },
  };
}
