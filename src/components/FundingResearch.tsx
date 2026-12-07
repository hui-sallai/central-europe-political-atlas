"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { localeNumber, localizedRoute, type Locale } from "@/i18n/config";
import {
  fundingExtract, fundingHistory, fundingLabels, fundingLines, loadFunding,
  type FundingChoice, type FundingLine, type FundingSeries, type FundingStore,
} from "@/lib/fundingResearch";
import { useQuestionAnchor } from "./useQuestionAnchor";
import { ResearchTimeSeriesChart } from "./ResearchTimeSeriesChart";

type Props = { geo: string; locale: Locale; view: "explorer" | "country" | "workspace" | "case" };
type Selection = Record<keyof FundingChoice | "period", string>;
const stages = {
  allocation: ["计划分配", "Allocation"], project_selection: ["项目入选", "Project selection"],
  declared_expenditure: ["支出申报", "Declared expenditure"], payment: ["欧盟支付", "EU payment"],
  rrf_receipt: ["RRF 到账", "RRF receipt"], rrf_use: ["RRF 使用", "RRF use"],
  indicative_allocation: ["IPA II 指示性分配", "Indicative IPA II allocation"],
};
const labels: Record<string, readonly string[]> = {
  ...fundingLabels, ...stages,
  GRNT: ["赠款", "Grants"], LOAN: ["贷款", "Loans"], TOTAL: ["合计", "Total"],
  COHESION: ["凝聚政策基金合计", "Cohesion funds combined"],
  ALL_REPORTED: ["本规划期有记录的基金", "Reported funds in this programme period"],
  position_at_reporting_cycle: ["报告期累计进度", "Cumulative at reporting cycle"],
  cumulative_at_year_end: ["截至该年的累计值", "Cumulative to reporting year"],
  annual_flow: ["年度金额", "Annual amount"], period_total: ["规划期合计", "Programme total"],
  stock_at_year_end: ["年末存量", "Year-end stock"], ratio: ["年末累计占比", "Cumulative share at year end"],
  MIO_EUR: ["百万欧元", "million EUR"], EUR: ["欧元", "EUR"], PC_ALLOC: ["占分配额（%）", "% of allocation"],
  CAP: ["资本支出", "Capital expenditure"], CAP_OTH: ["其他资本支出", "Other capital expenditure"],
  CUR: ["经常性支出", "Current expenditure"], D9: ["资本转移", "Capital transfers"],
  P51G: ["固定资本形成总额", "Gross fixed capital formation"], OTH: ["其他", "Other"],
  "DEMOCRACY AND RULE OF LAW": ["民主与法治", "Democracy and rule of law"],
  "COMPETITIVENESS AND GROWTH": ["竞争力与增长", "Competitiveness and growth"],
  "Environment, climate change and energy": ["环境、气候变化与能源", "Environment, climate change and energy"],
};
const partners: Record<string, string> = {
  "interreg:2021TC16IPCB007": "保加利亚", "interreg:2021TC16IPCB003": "克罗地亚",
  "interreg:2021TC16IPCB001": "匈牙利", "interreg:2021TC16IPCB002": "罗马尼亚",
};

function subscribe(callback: () => void) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}
function fundingParams(geo: string, { series, programme, fund, category }: FundingChoice, period: string) {
  const params = new URLSearchParams({ tab: "eu_funding", geo, series, programme, fund, period });
  if (category) params.set("category", category);
  return params;
}

function FundingView({ store, geo, locale, view }: Props & { store: FundingStore }) {
  const en = locale === "en";
  const t = (zh: string, english: string) => en ? english : zh;
  const label = (key: string) => {
    if (store.labels.interreg[key]) return en ? store.labels.interreg[key] : "Interreg VI-A · " + partners[key] + "与塞尔维亚";
    return labels[key]?.[en ? 1 : 0] ?? key;
  };
  const anchor = useQuestionAnchor("aid-question");
  const explorer = view === "explorer";
  const serbia = geo === "RS";
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => "");
  const [local, setLocal] = useState("");
  const params = new URLSearchParams(explorer ? search : local);
  const lines = useMemo(() => fundingLines(store, geo), [store, geo]);
  const defaultSeries = serbia ? "ipa2_serbia_indicative" : view === "country" ? "cohesion_annual_payments"
    : view === "case" ? "rrf_received_pc_allocation" : "cohesion_payment_rate";
  const series = params.get("series") ?? defaultSeries;
  const metrics = new Map(lines.map(line => [line.series, line.rows[0].stage]));
  const programmes = Array.from(new Set(lines.filter(l => l.series === series).map(l => l.programme))).sort().reverse();
  const programme = params.get("programme") ?? programmes[0];
  const matches = lines.filter(l => l.series === series && l.programme === programme);
  const funds = Array.from(new Set(matches.map(l => l.fund)));
  const fund = params.get("fund") ?? (funds.includes("IPA") ? "IPA" : funds[0]);
  const categories = matches.filter(l => l.fund === fund).map(l => l.category);
  const category = params.get("category") ?? (categories.includes("TOTAL") ? "TOTAL" : categories[0]);
  const line = matches.find(l => l.fund === fund && l.category === category);
  const points = line ? fundingHistory(store, line) : [];
  const period = params.get("period") ?? points.at(-1)?.period ?? "";
  const point = points.find(p => p.period === period);
  const missing = t("无已公布值", "No published value");
  const asOf = t("截至采集日", "as of acquisition");
  const date = (p: string) => p.startsWith("2026") ? p + " · " + asOf : p;
  const raw = line?.rows[0];
  const extract = line && fundingExtract(store, line);
  const unit = line?.denominator ? "%" : raw ? label(raw.unit) : "";
  const href = (l: FundingLine, p: string) => localizedRoute("/data/?" + fundingParams(geo, l, p), locale);
  const format = (v: number | null, digits = 3) => localeNumber(v, locale, {maximumFractionDigits: digits});
  function change(key: keyof Selection, value: string) {
    const next = {series, programme, fund, category, period, [key]: value};
    let options = lines.filter(l => l.series === next.series);
    for (const field of ["programme", "fund", "category"] as const) {
      const available = options.map(l => l[field]);
      if (!available.includes(next[field])) {
        next[field] = field === "programme" ? available.sort().at(-1)!
          : field === "category" && available.includes("TOTAL") ? "TOTAL"
          : available.includes("IPA") ? "IPA" : available[0];
      }
      options = options.filter(l => l[field] === next[field]);
    }
    if (!options.length) return;
    const periods = fundingHistory(store, options[0]).map(p => p.period);
    const selected = fundingParams(geo, options[0], periods.includes(next.period) ? next.period : periods.at(-1)!);
    if (explorer) {
      const url = new URL(location.href);
      url.searchParams.delete("category");
      selected.forEach((v, k) => url.searchParams.set(k, v));
      history.pushState(history.state, "", url);
      dispatchEvent(new PopStateEvent("popstate"));
    } else setLocal(selected.toString());
  }

  function field(key: keyof Selection, name: string, value: string, options: string[]) {
    const option = (k: string) => <option key={k} value={k}>{key === "period" ? date(k) : label(k)}</option>;
    return <label className="min-w-0">{name}
      <select className="field-control mt-1 block w-full min-w-0" value={value ?? ""} onChange={e => change(key, e.target.value)}>
        {!options.includes(value) && <option value={value ?? ""} disabled>{value} · {missing}</option>}
        {key === "series" ? Object.keys(stages).map(stage => {
          const group = options.filter(k => metrics.get(k as FundingSeries) === stage);
          return group.length ? <optgroup key={stage} label={label(stage)}>{group.map(option)}</optgroup> : null;
        }) : options.map(option)}
      </select>
    </label>;
  }
  function latest(id: FundingSeries, funding: string, pg: string, cat = "") {
    const l = lines.find(l => l.series === id && l.fund === funding && l.programme === pg && l.category === cat);
    const last = l && fundingHistory(store, l).at(-1);
    const name = cat && cat !== "TOTAL" ? label(cat) : label(id);
    return <div key={[id, funding, pg, cat].join("|")} className="rounded-lg border border-current/20 p-3">
      <dt>{pg} · {label(funding)} · {name}</dt>
      <dd>{l && last?.value != null ? <>
        <a className="font-semibold underline" href={href(l, last.period)}>
          {format(last.value, 1)}{l.denominator || l.rows[0].unit === "PC_ALLOC" ? "%" : " " + label(l.rows[0].unit)}
        </a> · {date(last.period)} · {l.rows[0].source.split(":")[1]}
      </> : missing}</dd>
    </div>;
  }
  const totalCost = ["cohesion_selection_cost", "cohesion_declared_cost", "cohesion_total_allocation"].includes(series);
  const ipaAnnual = explorer && serbia && series === "ipa2_serbia_indicative";
  const focused = ipaAnnual && params.get("question") === "aid";
  return <div ref={anchor} id={ipaAnnual ? "aid-question" : undefined} tabIndex={ipaAnnual ? -1 : undefined} className="space-y-4 text-sm scroll-mt-4" data-funding-research={view}>
    {ipaAnnual && <h2 className="text-xl font-semibold">{t("查看入盟前援助分配额", "View pre-accession aid allocations")}</h2>}
    {!focused && (serbia ? <p>{t("塞尔维亚不适用凝聚政策基金与 RRF。IPA II 为指示性分配。Interreg VI-A 按年度列出与伙伴成员国共享的项目分配额，无法从中确定塞尔维亚的份额或实际到账。",
      "Cohesion / RRF: not applicable to Serbia. IPA II allocations are indicative. Interreg VI-A shows each annual programme allocation shared with the partner Member State. Serbia’s own share and receipts cannot be determined.")}</p>
      : <p>{t("欧盟预算分配、项目入选、支出申报、支付和 RRF 到账分别记录，各阶段不得相加。Eurostat 根据 ESA 2010 记录一般政府实际收到的 RRF 资金，无法据此判断某一项欧委会付款决定或项目成效。",
        "Allocation, project selection, declared expenditure, payment and RRF receipt are distinct stages and must never be added. Eurostat measures RRF receipts by general government under ESA 2010. These cannot establish individual Commission payment decisions or project outcomes.")}</p>)}
    {!explorer && <dl className="grid gap-2 sm:grid-cols-2">
      {serbia ? <>
        {latest("ipa2_serbia_total","IPA II","2014-2020","TOTAL")}
        {Object.keys(store.labels.interreg).map(cat => latest("interreg_shared","IPA","2021-2027",cat))}
      </> : <>
        {view !== "case" && latest("cohesion_payment_rate","COHESION","2014-2020")}
        {latest("cohesion_payment_rate","COHESION","2021-2027")}
        {latest("rrf_received_pc_allocation","GRNT","2021-2026")}
        {latest("rrf_received_pc_allocation","LOAN","2021-2026")}
        {view !== "country" && (["cohesion_allocation","cohesion_payments","cohesion_selection_rate","cohesion_declared_rate"] as const)
          .map(id => latest(id,"COHESION","2021-2027"))}
      </>}
    </dl>}
    {(!explorer && !serbia || fund === "COHESION") && <p>{t("Atlas 的凝聚政策比率仅使用同一来源、规划期和报告期内的对应基金。2014–2020 年涵盖 ERDF、CF、ESF 和 YEI。YEI 包含配套资金及专项分配，只计一次。2021–2027 年涵盖 ERDF、CF、ESF+ 和 JTF。",
      "Atlas cohesion rates match reported funds within one source, programme and reporting period. The 2014–2020 basket covers ERDF, CF, ESF and YEI. YEI includes its matching and specific allocations and is counted once. The 2021–2027 basket covers ERDF, CF, ESF+ and JTF.")}</p>}
    {view !== "case" && <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {!focused && field("series",t("资金指标","Funding indicator"),series,Object.keys(fundingLabels).filter(k => metrics.has(k as FundingSeries)))}
        {!focused && programmes.length > 0 && field("programme",t("规划期","Programme period"),programme,programmes)}
        {!focused && funds.length > 0 && field("fund",t("基金或工具","Fund or instrument"),fund,funds)}
        {!focused && (categories.some(Boolean) || category) && field("category",t("类别或跨境项目","Category or cross-border programme"),category,categories)}
        {line && field("period",t("报告期","Reporting period"),period,points.map(p => p.period))}
      </div>
      {(!point || !line || !raw || !extract) ? <p role="alert">{t("所选组合无记录，请更改指标或报告范围。", "No record matches this selection. Change the indicator or reporting scope.")}</p> : <>
        {!focused && <div className="flex flex-wrap gap-2">
          {[label(raw.stage), label(raw.basis), totalCost ? t("欧盟与国内资金合计","EU and national contributions")
            : serbia || series.startsWith("rrf") ? label(fund) : t("欧盟份额","EU share"),
          line.denominator ? t("Atlas 比率","Atlas ratio") : line.rows.length > 1 ? t("有记录的基金之和","Sum of reported funds") : t("来源公布值","Published value")].map(item =>
            <span key={item} className="rounded border border-current/20 px-2 py-1">{item}</span>)}
        </div>}
        <p className="text-lg" data-funding-value>{date(period)} · <strong>{point.value === null ? missing : format(point.value)} {unit}</strong></p>
        {ipaAnnual && point.value !== null && <p data-answer-sentence>{t(
          `${period} 年，IPA II 计划向塞尔维亚分配 ${format(point.value)} ${unit}，实际到账时间需查逐笔付款记录。`,
          `In ${period}, IPA II earmarked ${format(point.value)} ${unit} for Serbia, with payment records needed to establish when the money arrived.`
        )}</p>}
        {point.plan && <p>{t("同一报告期的欧盟金额与计划分母","EU amount and plan denominator in the same reporting period")} · {format(point.amount.value)} / {format(point.plan.value)} EUR
          {point.value === null && " · " + t("基金覆盖不匹配或分母不可用。","Fund coverage differs or the denominator is unavailable.")}</p>}
        {line.rows.length > 1 && <p>{t("本期涵盖","Funds reported this period")} · {point.amount.funds.join(", ")}. {t("基金覆盖可能随报告期变化。","Coverage may vary by reporting period.")}</p>}
        {programme === "2014-2020" && !serbia && <p>{t("2014–2020 年入选与申报金额为欧盟和国内共同承担的合格总成本，不与仅含欧盟资金的计划金额计算比率。",
          "2014–2020 selection and expenditure include national and EU eligible costs. No rate against an EU-only plan is calculated.")}</p>}
        {raw.stage === "payment" && <p>{t("1989–2022 年历史序列是按地区分配的年度支付，覆盖因国家、规划期和基金而异，不含入盟前援助。历史年度值与累计支付不可拼接。",
          "The 1989–2022 history covers regionalised annual payments. Coverage varies by country, programme and fund and excludes pre-accession instruments. Annual and cumulative payments cannot be spliced.")}</p>}
        {series === "cohesion_selection_rate" && <p>{t("入选金额超过计划时，比率可高于 100%。", "Selection can exceed 100% when selected amounts exceed the plan.")}</p>}
        {points.length > 1 && <ResearchTimeSeriesChart key={[geo,series,programme,fund,category].join("|")}
          title={label(series) + " · " + programme + " · " + label(category || fund)} interactive
          pointSelection={focused ? {id: series + ":" + period, select: id => {
            const next = id.slice(series.length + 1);
            if (next !== period && new URLSearchParams(location.search).get("period") !== next) change("period", next);
          }} : undefined}
          yLabel={unit} xKind={period.includes("-") ? "month" : "number"} xLabel={t("报告期","Reporting period")}
          series={[{ id: series, label: label(fund), color: "#0284c7", points: points.map((p,i) => ({
            x: p.period.includes("-") ? p.period : Number(p.period), y: p.value, unit,
            breakBefore: i > 0 && Number(p.period) - Number(points[i-1].period) > 1,
            detail: p.amount.funds.join(", "), source: raw.source, sourceUrl: extract.url,
            status: p.period.startsWith("2026") ? asOf : undefined,
          })) }]} />}
        {focused ? <p className="text-sm"><a className="underline" href={extract.url}>{t(
          "欧盟委员会《塞尔维亚指示性战略文件（2014–2020）修订版》，C(2018) 5064",
          "European Commission, Revised Indicative Strategy Paper for Serbia 2014–2020, C(2018) 5064"
        )}</a></p> : <p className="break-words"><a href={extract.url} className="underline">{raw.source}</a> · {raw.measure}
          {line.denominator && " / " + line.denominator[0].measure} · {t("采集日","Acquired")} {(extract.retrieved_at ?? extract.read_at)?.slice(0,10)}</p>}
        {!explorer && <a className="underline" href={href(line,period)}>{t("在数据浏览器查看此序列","Open this series in Data Explorer")}</a>}
      </>}
    </>}
  </div>;
}

export function FundingResearch(props: Props) {
  const [store, setStore] = useState<FundingStore>();
  const [failed, setFailed] = useState(false);
  const en = props.locale === "en";
  useEffect(() => {
    if (failed) return;
    let active = true;
    loadFunding().then(data => { if (active) setStore(data); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [failed]);
  if (failed) return <p role="alert">{en ? "Funding data could not be loaded." : "无法载入资金数据。"}{" "}
    <button className="underline" type="button" onClick={() => setFailed(false)}>{en ? "Retry" : "重试"}</button></p>;
  if (!store) return <p role="status">{en ? "Loading EU funding data…" : "正在加载欧盟资金数据…"}</p>;
  return <FundingView key={props.geo} {...props} store={store} />;
}
