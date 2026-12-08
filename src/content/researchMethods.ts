import { localizedRoute, type Locale } from "@/i18n/config";

type Method = {
  "zh-CN": string;
  en: string;
} & ({ skill: string; href?: never } | { href: string; skill?: never });

const methods: Method[] = [
  { "zh-CN": "跨国宏观经济指标比较", en: "Cross-country comparison of macroeconomic indicators", href: "/models/?tab=compare" },
  { "zh-CN": "增长与失业的双向固定效应回归", en: "Two-way fixed effects regression for growth and unemployment", skill: "growth-unemployment" },
  { "zh-CN": "贸易伙伴集中度与市场依赖", en: "Trade partner concentration and market dependence", skill: "network_dependency" },
  { "zh-CN": "历届议会选举结果比较", en: "Parliamentary election results across electoral cycles", href: "/politics/?view=election-comparison" },
  { "zh-CN": "调和消费者价格指数比较", en: "Comparison of harmonised consumer price indices", href: "/models/?tab=compare&compare_frequency=monthly&monthly_indicator=hicp_monthly_index" },
  { "zh-CN": "描述性事件窗口分析", en: "Descriptive event-window analysis", skill: "event_window_analysis" },
  { "zh-CN": "用电支出的价格敏感性", en: "Electricity expenditure sensitivity to price changes", skill: "electricity-cost" },
  { "zh-CN": "产业依赖指数的电价敏感性", en: "Industrial dependency index sensitivity to electricity prices", href: "/scenarios/?scenario=energy_price_shock" },
  { "zh-CN": "欧盟资金分配与支付", en: "EU funding allocations and payments", href: "/data/?tab=eu_funding" },
];

export function researchMethodName(key: string, locale: Locale): string | undefined {
  return methods.find(method => method.skill === key || method.href === key)?.[locale];
}

export function researchMethodLinks(locale: Locale) {
  return methods.map(method => ({
    title: method[locale],
    href: localizedRoute(method.href ?? `/models/?tab=run&skill=${method.skill}`, locale),
  }));
}
