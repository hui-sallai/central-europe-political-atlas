"use client";

import { atlasCalculation, eurostatTerms } from "@/lib/atlasModels/attribution";
import { useMemo } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { localeNumber } from "@/i18n/config";
import { germanExportPartners, germanExportYears, runGermanExportExposure, runSerbiaHicp, serbiaHicpPeriods, type GermanTradeGroup, type HicpRows } from "@/lib/atlasModels/scenarioAlternatives";
import { germanExportMarketName, germanExportQuestion } from "@/lib/germanExportPresentation";
import { ResearchTimeSeriesChart } from "./ResearchTimeSeriesChart";
import { ScenarioResultCsv } from "./ScenarioResultCsv";
import { useQuestionAnchor } from "./useQuestionAnchor";
import { useScenarioParameters } from "./useScenarioParameters";

const fieldClass = "field-control mt-1";
const buttonClass = "cta-dark self-end rounded px-4 py-2 font-semibold disabled:opacity-50";
const gridClass = "mt-4 grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4";
function AlternativeResult({baseline, scenario, change, unit, changeUnit, xLabel, yLabel, range, shock, endpoints, scale = 1}: {
  baseline: number; scenario: number; change: number; unit: string; changeUnit: string; xLabel: string; yLabel: string;
  range: [number, number]; shock: number; endpoints: [number, number]; scale?: number;
}) {
  const locale = useLocale();
  const en = locale === "en";
  const fmt = (n: number) => localeNumber(n, locale, { maximumFractionDigits: 5 });
  return <section aria-live="polite" className="mt-5 grid gap-4 border-t border-[var(--line)] pt-4" data-alternative-result>
    <dl className="grid gap-3 sm:grid-cols-3">
      {[[en ? "Baseline" : "基线", baseline, unit], [en ? "Scenario" : "情景", scenario, unit], [en ? "Change" : "变化", change, changeUnit]].map(([label, amount, suffix]) =>
        <div key={label}><dt>{label}</dt><dd className="metric-number font-semibold">{fmt(Number(amount))} {suffix}</dd></div>)}
    </dl>
    <ResearchTimeSeriesChart title={en ? "Sensitivity to the selected assumption" : "结果随假设值的变化"}
      xKind="number" xLabel={xLabel} yLabel={yLabel} series={[
        {id:"assumption",label:en ? "Scenario" : "情景",color:"#1f4d8a",points:range.map((x, i) => ({x, y:endpoints[i]/scale}))},
        {id:"baseline",label:en ? "Baseline" : "基线",color:"#64748b",dash:"5 4",points:range.map(x => ({x, y:baseline/scale}))},
        {id:"selected",label:en ? "Selected assumption" : "当前假设",color:"#a6453c",width:0,markers:true,points:[{x:shock,y:scenario/scale}]},
      ]}/>
  </section>;
}

export function SerbiaHicpForm({ records }: { records: HicpRows }) {
  const locale = useLocale(), en = locale === "en";
  const t = (zh: string, english: string) => en ? english : zh;
  const { query, update } = useScenarioParameters();
  const focused = query.get("question") === "prices";
  const anchor = useQuestionAnchor("prices-question");
  const periods = useMemo(() => serbiaHicpPeriods(records).reverse(), [records]);
  const country = query.get("country") ?? "serbia";
  const period = query.get("period") ?? periods[0] ?? "";
  const assumption = query.get("shock") ?? "2";
  const shock = assumption.trim() ? Number(assumption) : NaN;
  const valid = country === "serbia" && periods.includes(period) && Number.isFinite(shock) && shock >= 0 && shock <= 5;
  const result = valid && (focused || query.get("run") === "1") ? runSerbiaHicp(records, period, shock) : null;
  const xLabel = t("月度同比通胀率增量（百分点）", "Increase in monthly year-on-year inflation (percentage points)");
  const yLabel = t("HICP 指数（2015 = 100）", "HICP index (2015 = 100)");
  function change(patch: Record<string, string>) {
    update({country, period, shock: assumption, run:focused ? "1" : "0", ...patch});
  }
  return <section id="prices-question" ref={anchor} tabIndex={-1} className="mt-6 min-w-0 scroll-mt-4" data-atlas-hicp>
    <h2 className="text-xl font-semibold">{t("塞尔维亚月度 HICP 价格指数", "Serbia’s monthly HICP price index")}</h2>
    <p className="mt-2">{t("若某月的同比通胀率增加指定百分点，以上年同月价格指数为基准，当月价格指数是多少？", "If year-on-year inflation rose by the specified number of percentage points, what price index would this imply for the selected month?")}</p>
    {country !== "serbia" && <p role="alert">{t("这项计算只适用于塞尔维亚。", "This calculation covers Serbia only.")} <button type="button" className="underline" onClick={()=>change({country:"serbia"})}>{t("选择塞尔维亚", "Select Serbia")}</button></p>}
    <form className={gridClass} onSubmit={e=>{e.preventDefault(); if (valid) change({run:"1"});}}>
      <label>{t("观测月份", "Observation month")}<select className={fieldClass} value={period} onChange={e=>change({period:e.target.value})}>
        {!periods.includes(period) && <option value={period}>{period || "—"}</option>}
        {periods.map(p=><option key={p}>{p}</option>)}
      </select></label>
      <label>{xLabel}<input type="number" className={fieldClass} min={0} max={5} step="any" value={assumption} onChange={e=>change({shock:e.target.value})}/></label>
      {!focused && <button className={buttonClass} disabled={!valid}>{t("计算", "Calculate")}</button>}
    </form>
    {!valid && country === "serbia" && <p className="mt-3" role="status">{t("选择具有上年同月指数的月份，并输入 0 至 5 个百分点。", "Choose a month with a prior-year index and enter an increase of 0 to 5 percentage points.")}</p>}
    {result && <>
      <p className="mt-4" data-answer-sentence>{t(
        `以上年同月（${result.priorPeriod}）的价格为参照，若同比通胀率为 ${localeNumber(result.scenarioYoyPercent, locale)}%，${period} 的价格指数将为 ${localeNumber(result.scenario, locale, {maximumFractionDigits: 5})}（2015 = 100）。`,
        `Relative to prices in ${result.priorPeriod}, a year-on-year inflation rate of ${localeNumber(result.scenarioYoyPercent, locale)}% would put the ${period} price index at ${localeNumber(result.scenario, locale, {maximumFractionDigits: 5})} (2015 = 100).`)}</p>
      <AlternativeResult {...result} unit={t("（2015 = 100）", "(2015 = 100)")} changeUnit={t("指数点", "index points")}
        range={[0,5]} shock={shock} xLabel={xLabel} yLabel={yLabel} endpoints={[result.baseline,runSerbiaHicp(records, period, 5).scenario]}/>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        <a className="underline" href="https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table">{t("来源：Eurostat 月度 HICP", "Source: Eurostat monthly HICP")}</a> {t(atlasCalculation["zh-CN"], atlasCalculation.en)}
        <ScenarioResultCsv name={"serbia-hicp-index-"+period} rows={[{country,period,prior_period:result.priorPeriod,assumption_percentage_points:shock,prior_year_index:result.priorIndex,baseline:result.baseline,scenario:result.scenario,change:result.change,unit:result.unit,change_unit:result.changeUnit,baseline_yoy_percent:result.baselineYoyPercent,scenario_yoy_percent:result.scenarioYoyPercent,source:"Eurostat prc_hicp_minr",observation_ids:result.observationIds.join(" | "),
          source_url:"https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table",
          terms_url:eurostatTerms,calculation:t(atlasCalculation["zh-CN"],atlasCalculation.en)}]}/>
      </div>
    </>}
  </section>;
}

export function GermanExportForm({ records }: { records: GermanTradeGroup[] }) {
  const locale = useLocale(), en = locale === "en";
  const t = (zh: string, english: string) => en ? english : zh;
  const { query, update } = useScenarioParameters();
  const focused = query.get("question") === "exports";
  const anchor = useQuestionAnchor("exports-question");
  const years = useMemo(() => germanExportYears(records).reverse(), [records]);
  const country = query.get("country") ?? "germany";
  const yearText = query.get("year") ?? String(years[0] ?? "");
  const year = Number(yearText);
  const partners = useMemo(()=>germanExportPartners(records, year),[records,year]);
  const partner = query.get("partner") ?? "usa";
  const assumption = query.get("shock") ?? "-5";
  const shock = assumption.trim() ? Number(assumption) : NaN;
  const market = germanExportMarketName(partner, locale, true);
  const valid = country === "germany" && years.includes(year) && partners.some(row=>row.partner===partner) && Number.isFinite(shock) && shock >= -20 && shock <= 0;
  const result = valid && (focused || query.get("run") === "1") ? runGermanExportExposure(records, year, partner, shock) : null;
  const xLabel = t(`${market}购买德国货物的金额变化（%）`, `Change in purchases by ${market} (%)`);
  const unit = t("当年美元", "current USD");
  function change(patch: Record<string, string>) { update({country, year:yearText, partner, shock:assumption, run:focused ? "1" : "0", ...patch}); }
  return <section id="exports-question" ref={anchor} tabIndex={-1} className="mt-6 min-w-0 scroll-mt-4" data-atlas-german-exports>
    <h2 className="text-xl font-semibold">{germanExportQuestion(partner, locale)}</h2>
    <p className="mt-2">{t("选择年份、出口目的地和销售额变化率。计算时保持价格和其他市场的销售额固定。", "Choose the year, export destination and change in purchases. Prices and sales to every other market stay fixed.")}</p>
    {country !== "germany" && <p role="alert">{t("这项计算只适用于德国出口。", "This calculation covers German exports only.")} <button className="underline" onClick={()=>change({country:"germany"})}>{t("选择德国", "Select Germany")}</button></p>}
    <form className={gridClass} onSubmit={e=>{e.preventDefault(); if(valid) change({run:"1"});}}>
      <label>{t("出口年份","Export year")}<select className={fieldClass} value={yearText} onChange={e=>change({year:e.target.value})}>
        {!years.includes(year) && <option value={yearText}>{yearText || "—"}</option>}
        {years.map(y=><option key={y}>{y}</option>)}
      </select></label>
      <label>{t("出口目的地", "Export destination")}<select className={fieldClass} value={partner} onChange={e=>change({partner:e.target.value})}>
        {!partners.some(row=>row.partner===partner) && <option value={partner}>{partner || "—"}</option>}
        {partners.map(p=><option key={p.partner} value={p.partner}>{germanExportMarketName(p.partner, locale)} ({p.iso3})</option>)}
      </select></label>
      <label>{xLabel}<input className={fieldClass} type="number" min={-20} max={0} step="any" value={assumption} onChange={e=>change({shock:e.target.value})}/></label>
      {!focused && <button disabled={!valid} className={buttonClass}>{t("计算", "Calculate")}</button>}
    </form>
    {!valid && country === "germany" && <p role="status" className="mt-3">{t("选择有记录的年份和出口目的地，并输入 −20% 至 0% 之间的购买额变化。", "Select a recorded year and destination. Enter a purchase change from −20% to 0%.")}</p>}
    {result && <>
      <h3 className="mt-6 font-semibold">{t("德国对全球的货物出口额", "Germany’s worldwide goods exports")}</h3>
      <p className="mt-4" data-answer-sentence>{shock === 0 ? t(
        `如果对${market}的销售额保持不变，德国货物出口总额也将保持在 ${year} 年的水平。`,
        `With sales to ${market} unchanged, Germany’s total goods exports would stay at their ${year} level.`
      ) : t(
        `按 ${year} 年贸易额，对${market}的销售额若下降 ${localeNumber(Math.abs(shock), locale)}%，德国货物出口总额将比当年记录少 ${localeNumber(Math.abs(result.worldChangePercent), locale, {maximumFractionDigits: 5})}%。`,
        `Using ${year} trade values, a ${localeNumber(Math.abs(shock), locale)}% decline in sales to ${market} would reduce Germany’s total goods exports by ${localeNumber(Math.abs(result.worldChangePercent), locale, {maximumFractionDigits: 5})}%.`)}</p>
      <AlternativeResult {...result} unit={unit} changeUnit={unit} range={[-20,0]} shock={shock}
        xLabel={xLabel} yLabel={t("全球货物出口额（十亿当年美元）", "Worldwide goods exports (billion current USD)")} scale={1e9} endpoints={[runGermanExportExposure(records,year,partner,-20).scenario,result.baseline]}/>
      <p className="text-sm">{t(`对${market}的出口额`, `Exports to ${market}`)}: {localeNumber(result.partnerExportsUsd,locale)} {unit} · {localeNumber(result.exposurePercent,locale)}% {t("占德国全球货物出口额", "of Germany’s worldwide goods exports")}</p>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        <a href="https://comtradeplus.un.org/" className="underline">{t("来源：联合国统计司 UN Comtrade", "Source: UN Comtrade (United Nations Statistics Division)")}</a>
        <ScenarioResultCsv name={"german-export-exposure-"+year+"-"+partner} rows={[{country,year,partner,assumed_purchase_change_percent:shock,world_exports_baseline_index:100,world_exports_scenario_index:100+result.worldChangePercent,index_basis:"reported world goods exports = 100",change:result.change,change_unit:result.unit,world_change_percent:result.worldChangePercent,partner_share_of_world_percent:result.exposurePercent,source:"Source: UN Comtrade (United Nations Statistics Division)",source_url:"https://comtradeplus.un.org/",calculation:"Atlas conditional arithmetic"}]}/>
      </div>
    </>}
  </section>;
}
