import { attributionsFor, BIS_TRANSLATION_NOTICE_EN, BIS_TRANSLATION_NOTICE_ZH } from "../sourceAttribution";

// Travel with the selected inputs and exports, independently of the website footer.
const [eurostat] = attributionsFor("Eurostat");
export const eurostatTerms = eurostat.licenceUrl;
export const atlasCalculation = {
  en: "Atlas calculation. Eurostat is not responsible for the result or its interpretation.",
  "zh-CN": "由 Atlas 计算，Eurostat 不对结果及其解释负责。",
};
export const worldBankTerms = "https://www.worldbank.org/ext/en/legal/terms-conditions/datasets";
const ccBy40 = "https://creativecommons.org/licenses/by/4.0/";
export const growthCredit = {
  source: "The World Bank: World Development Indicators",
  providers: {
    "NY.GDP.MKTP.KD.ZG": "National statistical offices and central banks, OECD national accounts, World Bank staff estimates",
    "SL.UEM.TOTL.ZS": "International Labour Organization (ILO), ILOSTAT, ILO Modelled Estimates (ILOEST)",
  },
  licence: "CC BY 4.0",
  licence_url: ccBy40,
  terms_url: worldBankTerms,
  changes: {
    en: "Atlas aligned country-years. Its regression uses annual changes in unemployment and real GDP growth as the predictor.",
    "zh-CN": "Atlas 对齐各国年份，以失业率年度变化为因变量、实际 GDP 增速为解释变量进行回归。",
  },
};

export function electricityCredit(tables: string[]) {
  return {
    source: "Source: Eurostat",
    datasets: tables.map(table => "https://doi.org/10.2908/" + table.toUpperCase()),
    accessed: "2026-12-08",
    terms_url: eurostatTerms,
    changes: {
      en: "Atlas uses semester prices to calculate annual averages and scenarios.",
      "zh-CN": "Atlas 根据半年电价计算年度均价与情景结果。",
    },
    disclaimer: atlasCalculation,
  };
}

const monthlyTables: Record<string, string> = {
  hicp_annual_rate: "prc_hicp_minr",
  hicp_monthly_index: "prc_hicp_minr",
  industrial_production_index: "sts_inpr_m",
  unemployment_rate_monthly: "une_rt_m",
};

export function varCredit(series: { indicator: string }[]) {
  const datasets = [...new Set(series.map(item => monthlyTables[item.indicator]).filter(Boolean))];
  return {
    source: "Source: Eurostat",
    datasets: datasets.map(table => "https://ec.europa.eu/eurostat/databrowser/view/" + table + "/default/table"),
    terms_url: eurostatTerms,
    changes: {
      en: "Atlas matches monthly observations and applies each variable’s specified transformation for its VAR estimates.",
      "zh-CN": "Atlas 按月匹配观测，按各项输入指定的口径转换并估计 VAR。",
    },
    disclaimer: atlasCalculation,
  };
}

export function eventWindowCredit(trace: string[], rows: { observation_id: string; source: string; source_url?: string }[]) {
  const selected = new Set(trace);
  const sources = new Map<string, { source: string; source_url?: string }>();
  for (const { observation_id, source, source_url } of rows) {
    if (selected.has(observation_id)) sources.set(JSON.stringify([source, source_url]), { source, source_url });
  }
  const datasets = [...sources.values()];
  const entries = attributionsFor(...datasets.map(row => row.source));
  return {
    datasets,
    credits: entries.map(({ id, en, zh, licenceUrl }) => ({
      en, "zh-CN": zh, terms_url: licenceUrl,
      ...(id === "bis" && { translation_notice: { en: BIS_TRANSLATION_NOTICE_EN, "zh-CN": BIS_TRANSLATION_NOTICE_ZH } }),
      ...(id === "eurostat" && { disclaimer: atlasCalculation }),
      ...(id === "worldbank" && { downstream_terms: worldBankTerms, licence_url: ccBy40 }),
    })),
    changes: {
      en: "Atlas selected monthly observations and calculated descriptive averages and changes around the event.",
      "zh-CN": "Atlas 选取月度观测，计算事件前后的描述性均值及变化。",
    },
  };
}
