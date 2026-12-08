import { localizedRoute, type Locale } from "@/i18n/config";

type TradeMeasure = "china_share" | "germany_share" | "partner_hhi" | "top_partner_share";
type TradeFlow = "imports" | "exports";

interface HeadlineStory {
  country: string;
  topic: "regions" | "elections" | "trade" | "energy";
  zh: string;
  en: string;
  path: string;
}

function trade(country: string, flow: TradeFlow, metric: TradeMeasure, from: number, to: number) {
  const query = new URLSearchParams({
    tab: "run", skill: "network_dependency", country, trade_flow: flow, trade_metric: metric,
    trade_from: String(from), trade_to: String(to), trade_year: String(to),
  });
  return `/models/?${query}#trade-history-title`;
}

function region(country: string, from: number, to: number) {
  return `/workspaces/regional_development/?countries=${country}&from=${from}&to=${to}#convergence-title`;
}

function election(country: string, id: string) {
  return `/politics/${country}/?election=${id}&measure=seats`;
}

function energy(geo: string, series: string, category: string, year: number) {
  const query = new URLSearchParams({tab: "energy", geo, series, category, year: String(year)});
  return `/data/?${query}`;
}

// Pinned to admitted elections, comparable Williamson years, measured energy observations,
// and coverage-qualified trade records. These are entry points to the existing result pages.
const stories: HeadlineStory[] = [
  { country: "hungary", topic: "regions",
    zh: "2018 到 2020 年，匈牙利各地的人均 GDP 差距怎样变化？",
    en: "How did the gap in GDP per capita across Hungary’s regions change from 2018 to 2020?",
    path: region("hungary", 2018, 2020) },
  { country: "czechia", topic: "elections",
    zh: "2025 年捷克众议院选举，哪些名单赢得了席位？",
    en: "Which lists won seats in Czechia’s 2025 Chamber of Deputies election?",
    path: election("czechia", "el-cz-ps-2025-10-03") },
  { country: "austria", topic: "energy",
    zh: "2024 年，奥地利有多少电是水力发的？",
    en: "What share of Austria’s electricity came from hydropower in 2024?",
    path: energy("AT", "electricity_mix", "RA100", 2024) },
  { country: "poland", topic: "trade",
    zh: "2020 到 2025 年，中国在波兰进口商品中的份额变了多少？",
    en: "How much did China’s share of Polish goods imports change from 2020 to 2025?",
    path: trade("poland", "imports", "china_share", 2020, 2025) },
  { country: "croatia", topic: "elections",
    zh: "克罗地亚 2024 年议会选举后，席位如何分布？",
    en: "How were seats distributed after Croatia’s 2024 parliamentary election?",
    path: election("croatia", "el-hr-sabor-2024-04-17") },
  { country: "slovakia", topic: "regions",
    zh: "2016 到 2020 年，斯洛伐克各地的人均 GDP 差距缩小了吗？",
    en: "Did the gap in GDP per capita across Slovakia’s regions narrow from 2016 to 2020?",
    path: region("slovakia", 2016, 2020) },
  { country: "romania", topic: "trade",
    zh: "2019 到 2025 年，罗马尼亚出口商品中销往德国的比例怎样变化？",
    en: "How did Germany’s share of Romanian goods exports change from 2019 to 2025?",
    path: trade("romania", "exports", "germany_share", 2019, 2025) },
  { country: "slovenia", topic: "energy",
    zh: "2024 年，电力占斯洛文尼亚工业终端用能的多少？",
    en: "What share of Slovenia’s industrial energy use came from electricity in 2024?",
    path: energy("SI", "industry_electricity_share", "E7000", 2024) },
  { country: "serbia", topic: "elections",
    zh: "塞尔维亚 2023 年议会选举，哪张名单赢得的席位最多？",
    en: "Which list won the most seats in Serbia’s 2023 parliamentary election?",
    path: election("serbia", "el-rs-nsk-2023-12-17") },
  { country: "germany", topic: "regions",
    zh: "德国各地的人均 GDP 差距，2020 年比 2016 年大还是小？",
    en: "Was the gap in GDP per capita across Germany’s regions wider or narrower in 2020 than in 2016?",
    path: region("germany", 2016, 2020) },
  { country: "czechia", topic: "trade",
    zh: "2020 到 2025 年，捷克出口到德国的商品占比上升了吗？",
    en: "Did Germany’s share of Czech goods exports rise between 2020 and 2025?",
    path: trade("czechia", "exports", "germany_share", 2020, 2025) },
  { country: "hungary", topic: "trade",
    zh: "2019 到 2025 年，匈牙利进口商品中有多大比例来自中国？",
    en: "What share of Hungary’s goods imports came from China between 2019 and 2025?",
    path: trade("hungary", "imports", "china_share", 2019, 2025) },
  { country: "slovenia", topic: "elections",
    zh: "2022 年斯洛文尼亚国民议会选举后，席位如何分布？",
    en: "How were seats distributed after Slovenia’s 2022 National Assembly election?",
    path: election("slovenia", "el-si-dz-2022-04-24") },
  { country: "austria", topic: "regions",
    zh: "2016 到 2020 年，奥地利各地的人均 GDP 差距怎样变化？",
    en: "How did the gap in GDP per capita across Austria’s regions change from 2016 to 2020?",
    path: region("austria", 2016, 2020) },
  { country: "slovakia", topic: "energy",
    zh: "2024 年，斯洛伐克有多少电来自核能？",
    en: "What share of Slovakia’s electricity came from nuclear power in 2024?",
    path: energy("SK", "electricity_mix", "N900H", 2024) },
  { country: "germany", topic: "trade",
    zh: "2019 到 2025 年，德国商品出口是否更集中在少数市场？",
    en: "Did German goods exports become more concentrated in a few markets between 2019 and 2025?",
    path: trade("germany", "exports", "partner_hhi", 2019, 2025) },
  { country: "romania", topic: "elections",
    zh: "罗马尼亚 2024 年参议院选举，有多少席位空缺？",
    en: "How many seats were left unfilled in Romania’s 2024 Senate election?",
    path: election("romania", "el-ro-s-2024-12-01") },
  { country: "croatia", topic: "trade",
    zh: "2020 到 2025 年，克罗地亚最大出口市场的份额变了多少？",
    en: "How much did the largest market’s share of Croatian goods exports change from 2020 to 2025?",
    path: trade("croatia", "exports", "top_partner_share", 2020, 2025) },
  { country: "poland", topic: "elections",
    zh: "波兰 2023 年众议院选举，各名单赢得多少席？",
    en: "How many seats did each list win in Poland’s 2023 Sejm election?",
    path: election("poland", "el-pl-sejm-2023-10-15") },
  { country: "serbia", topic: "trade",
    zh: "2019 到 2025 年，销往中国的商品占塞尔维亚出口的多少？",
    en: "What share of Serbia’s goods exports went to China between 2019 and 2025?",
    path: trade("serbia", "exports", "china_share", 2019, 2025) },
];

export function researchHeadlines(locale: Locale) {
  return stories.map(({country, topic, en, zh, path}) => ({
    country, topic, title: locale === "en" ? en : zh, href: localizedRoute(path, locale),
  }));
}
