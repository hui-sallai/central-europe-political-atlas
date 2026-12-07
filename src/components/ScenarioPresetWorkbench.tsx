"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { localeNumber } from "@/i18n/config";
import { englishUnit } from "@/i18n/presentation";
import { calculateLiveScenario } from "@/lib/liveScenario";
import indicatorStore from "@/data/indicators/indicators.json";
import { ResearchTimeSeriesChart } from "./ResearchTimeSeriesChart";
import type { Country } from "@/types/Country";
import type { ModelCard, ModelOutput } from "@/types/ModelOutput";
import type { ScenarioDefinition, ScenarioEvidenceLink, ScenarioRegionalContext } from "@/types/Scenario";

const queryChanged = "atlas-scenario-parameters";
function subscribe(listener: () => void) {
  window.addEventListener("popstate", listener);
  window.addEventListener(queryChanged, listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener(queryChanged, listener);
  };
}
const readQuery = () => window.location.search;
const serverQuery = () => "";

const shockLabels = {
  inflation_resurgence: ["通胀率上升（百分点）", "Inflation increase (percentage points)"],
  eu_funds_delay: ["财政余额恶化（GDP 百分点）", "Budget balance deterioration (percentage points of GDP)"],
  energy_price_shock: ["工业电价上涨（%）", "Industrial electricity price increase (%)"],
  germany_demand_slowdown: ["德国需求变化（%）", "German demand change (%)"],
} as const;

type ScenarioProps = {
  countries: Country[]; definitions: ScenarioDefinition[]; cards: ModelCard[]; outputs: ModelOutput[];
  evidence: ScenarioEvidenceLink[]; regionalContexts: ScenarioRegionalContext[];
};

export function ScenarioPresetWorkbench({ countries, definitions, cards, outputs, evidence, regionalContexts }: ScenarioProps) {
  const en = useLocale() === "en";
  const t = (zh: string, english: string) => en ? english : zh;
  const number = (value: number | null) => localeNumber(value, en ? "en" : "zh-CN", {maximumFractionDigits: 5});
  const query = new URLSearchParams(useSyncExternalStore(subscribe, readQuery, serverQuery));
  const countrySlug = query.get("country") ?? "poland";
  const country = countries.find(item => item.slug === countrySlug);
  const scenarioId = query.get("scenario") ?? query.get("preset") ?? query.get("model_scenario") ?? definitions[0]?.scenario_id;
  const definition = definitions.find(item => item.scenario_id === scenarioId);
  const shockText = query.get("shock") ?? query.get("model_shock") ?? String(definition?.default_shock_value ?? "");
  const shock = shockText.trim() ? Number(shockText) : NaN;
  const valid = !!country && !!definition && Number.isFinite(shock) && shock >= definition.shock_min && shock <= definition.shock_max;
  const ran = query.get("run") === "1" || (!query.has("run") && (query.has("shock") || query.has("model_shock")));
  function evaluateSelection() {
    if (!valid || !ran || !definition) return null;
    const context = regionalContexts.find(item => item.country_slug === countrySlug && item.scenario_id === scenarioId);
    const links = evidence.filter(item => item.country_slug === countrySlug && item.scenario_id === scenarioId);
    const total = links.reduce((sum, item) => sum + ({A: 100, B: 80, C: 50, D: 0}[item.source_reliability] ?? 0), 0);
    return calculateLiveScenario({ definition, countrySlug, shockValue: shock, cards, outputs, regionalContextCoverage: context?.status === "available" ? 100 : 0, evidenceQuality: links.length ? Math.round(total / links.length) : 0 });
  }
  const result = evaluateSelection();
  const sensitivity = result?.status === "available" && definition ? Array.from({ length: 11 }, (_, i) => {
    const x = definition.shock_min + (definition.shock_max - definition.shock_min) * i / 10;
    return { x, y: calculateLiveScenario({ definition, countrySlug, shockValue: x, cards, outputs }).scenario_score };
  }) : [];

  function update(countryValue: string, scenarioValue: string, shockValue: string, run: boolean) {
    const url = new URL(window.location.href);
    for (const key of ["preset", "model_scenario", "model_shock"]) url.searchParams.delete(key);
    url.searchParams.set("country", countryValue);
    url.searchParams.set("scenario", scenarioValue);
    url.searchParams.set("shock", shockValue);
    url.searchParams.set("run", run ? "1" : "0");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    window.dispatchEvent(new Event(queryChanged));
  }

  const card = cards.find(item => item.model_id === definition?.reference_model_id);
  const params = new URLSearchParams({tab: "run", skill: "composite_indicators", model: card?.model_id ?? "", country: countrySlug});
  if (definition?.scenario_id === "inflation_resurgence") {
    params.set("pressure_shock", shockText);
    if (result?.baseline_date) params.set("pressure_year", result.baseline_date);
  } else if (definition) {
    params.set("model_scenario", definition.scenario_id);
    params.set("model_shock", shockText);
    if (result?.baseline_date) params.set("model_year", result.baseline_date);
  }

  return <section className="mt-8 grid gap-6" data-scenario-workbench>
    <form className="grid gap-4 md:grid-cols-4" noValidate onSubmit={event => {
      event.preventDefault();
      if (valid && definition) update(countrySlug, definition.scenario_id, shockText, true);
    }}>
      <label>{t("国家", "Country")}<select className="field-control mt-2" value={countrySlug} onChange={e => update(e.target.value, scenarioId ?? "", shockText, false)}>
        {!country && <option value={countrySlug}>{t("选择国家", "Choose a country")}</option>}
        {countries.map(c => <option key={c.slug} value={c.slug}>{en ? c.name : c.name_zh}</option>)}
      </select></label>
      <label>{t("情景", "Scenario")}<select className="field-control mt-2" value={scenarioId ?? ""} onChange={e => {
        const next = definitions.find(item => item.scenario_id === e.target.value);
        if (next) update(countrySlug, next.scenario_id, String(next.default_shock_value), false);
      }}>
        {!definition && <option value={scenarioId ?? ""}>{t("选择情景", "Choose a scenario")}</option>}
        {definitions.map(d => <option key={d.scenario_id} value={d.scenario_id}>{en ? d.name : d.name_zh}</option>)}
      </select></label>
      <label>{definition ? shockLabels[definition.scenario_id][en ? 1 : 0] : t("假设值", "Assumption")}<input className="field-control mt-2" type="number" required min={definition?.shock_min} max={definition?.shock_max} step="any" value={shockText} onChange={e => update(countrySlug, scenarioId ?? "", e.target.value, false)} /></label>
      <div className="flex items-end"><button disabled={!valid} className="w-full rounded-lg cta-dark px-4 py-3 text-sm font-semibold disabled:opacity-50">{t("运行情景分析", "Run scenario analysis")}</button></div>
    </form>
    {!valid && <p role="status">{!country || !definition ? t("请选择有效的国家和情景。", "Select a valid country and scenario.") : t(`请输入 ${definition.shock_min} 至 ${definition.shock_max} 之间的数值。`, `Enter a value between ${definition.shock_min} and ${definition.shock_max}.`)}</p>}
    {result?.status === "unavailable" && <p role="status">{en ? (definition?.affected_country_slugs !== "all" && !definition?.affected_country_slugs.includes(countrySlug) ? "This country is outside the scope of this scenario." : "The required baseline model inputs are unavailable for this country.") : result.unavailable_reason}</p>}
    {result?.status === "available" && definition && card && <>
      <article aria-live="polite" data-scenario-result className="border-y border-[var(--line)] py-5">
        <h2 className="text-xl font-semibold">{en ? card.name : card.name_zh}</h2>
        <p className="metric-number mt-2 text-2xl">{number(result.baseline_score)} → {number(result.scenario_score)} / 100</p>
        <p className="mt-2">{t("变化", "Change")} {result.score_change !== null && result.score_change > 0 ? "+" : ""}{number(result.score_change)} {t("指数分", "index points")} · {result.baseline_date}</p>
        <svg viewBox="0 0 500 77" className="mt-4 w-full max-w-xl" role="img" aria-label={t("基线与情景得分，0–100", "Baseline and scenario scores, 0–100")}>
          {[{name:t("基线","Baseline"),score:result.baseline_score,color:"#64748b"}, {name:t("情景","Scenario"),score:result.scenario_score,color:"#1f4d8a"}].map((item, index) => <g key={item.name}>
            <text x="0" y={18 + index * 30} fontSize="13" fill="var(--foreground)">{item.name}</text>
            <rect x="75" y={5 + index * 30} width="370" height="15" fill="var(--line)"/>
            <rect x="75" y={5 + index * 30} width={item.score === null ? undefined : item.score * 3.7} height="15" fill={item.color}/>
            <text x="452" y={18 + index * 30} fontSize="13" fill="var(--foreground)">{number(item.score)}</text>
          </g>)}
        </svg>
      </article>
      <ResearchTimeSeriesChart title={t("固定假设下的情景敏感性", "Scenario sensitivity under fixed assumptions")} description={t("沿横轴改变假设值，其余输入固定。", "Only the assumption on the horizontal axis varies.")} xKind="number" xLabel={shockLabels[definition.scenario_id][en ? 1 : 0]} yLabel={t("模型得分（0–100）", "Model score (0–100)")} series={[
        {id:"scenario",label:t("情景得分","Scenario score"),color:"#1f4d8a",points:sensitivity},
        {id:"selected",label:t("当前假设","Selected assumption"),color:"#a6453c",width:0,markers:true,points:[{x:shock,y:result.scenario_score}]},
        {id:"baseline",label:t("基线","Baseline"),color:"#64748b",dash:"5 4",points:sensitivity.map(p=>({x:p.x,y:result.baseline_score}))},
      ]}/>
      <section>
        <h2 className="text-xl font-semibold">{t("基线输入与情景假设", "Inputs and assumptions")}</h2>
        <p className="mt-2 text-sm">{t("仅调整指定输入，其他输入保持不变。", "Only the selected input changes; all other inputs are held fixed.")}</p>
        <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label={t("情景输入对照", "Scenario input comparison")}><table className="research-data-table w-full text-sm"><thead><tr>{[t("指标","Indicator"),t("年份","Year"),t("基线","Baseline"),t("调整后","Adjusted"),t("单位","Unit")].map(label=><th key={label} scope="col" className="p-2 text-left">{label}</th>)}</tr></thead><tbody>
          {result.baseline_input_values.map(input => {
            const indicator=indicatorStore.records.find(i=>i.id===input.indicator_id);
            return <tr key={input.observation_id}><th scope="row" className="p-2 text-left">{indicator?.[en?"name":"name_zh"] ?? input.indicator_id}</th><td>{input.year}</td><td>{number(input.value)}</td><td>{number(result.adjusted_input?.indicator_id===input.indicator_id ? result.adjusted_input.adjusted_value : input.value)}</td><td>{en ? englishUnit(input.unit) : input.unit}</td></tr>;
          })}
        </tbody></table></div>
        <Link className="mt-4 inline-block text-sm font-semibold text-[var(--accent)]" href={`${en ? "/en" : ""}/models/?${params}`}>{t("在分析工作台打开此模型", "Open this model in the analysis workbench")}</Link>
      </section>
    </>}
  </section>;
}
