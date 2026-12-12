"use client";

import Link from "next/link";
import { researchMethodName } from "@/content/researchMethods";
import { useQuestionAnchor } from "./useQuestionAnchor";
import { useScenarioParameters } from "./useScenarioParameters";
import { ScenarioGapAction } from "./ScenarioGapAction";
import { atlasCalculation, eurostatTerms } from "@/lib/atlasModels/attribution";
import { ScenarioResultCsv } from "./ScenarioResultCsv";
import { useLocale } from "@/i18n/LocaleProvider";
import { localeNumber } from "@/i18n/config";
import { englishUnit } from "@/i18n/presentation";
import { calculateLiveScenario } from "@/lib/liveScenario";
import indicatorStore from "@/data/indicators/indicators.json";
import { ResearchTimeSeriesChart } from "./ResearchTimeSeriesChart";
import type { Country } from "@/types/Country";
import type { ModelCard, ModelOutput } from "@/types/ModelOutput";
import type { ScenarioDefinition, ScenarioEvidenceLink, ScenarioRegionalContext } from "@/types/Scenario";

const presetLabels = {
  inflation_resurgence: ["通胀与居民压力评分", "Inflation and household pressure score"],
  eu_funds_delay: ["预算余额与财政压力评分", "Budget balance and fiscal pressure score"],
  germany_demand_slowdown: ["对德出口与产业依赖评分", "Exports to Germany and industrial dependency"],
} as const;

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
  const locale = useLocale();
  const en = locale === "en";
  const t = (zh: string, english: string) => en ? english : zh;
  const number = (value: number | null) => localeNumber(value, en ? "en" : "zh-CN", {maximumSignificantDigits: 15});
  const { query, ready, update: updateParameters } = useScenarioParameters();
  const countrySlug = query.get("country") ?? "poland";
  const country = countries.find(item => item.slug === countrySlug);
  const scenarioId = query.get("scenario") ?? query.get("preset") ?? query.get("model_scenario") ?? definitions[0]?.scenario_id;
  const definition = definitions.find(item => item.scenario_id === scenarioId);
  const methodName = (item: ScenarioDefinition) => item.scenario_id === "energy_price_shock"
    ? researchMethodName("/scenarios/?scenario=energy_price_shock", locale)
    : presetLabels[item.scenario_id][en ? 1 : 0];
  const shockText = query.get("shock") ?? query.get("model_shock") ?? String(definition?.default_shock_value ?? "");
  const shock = shockText.trim() ? Number(shockText) : NaN;
  const valid = !!country && !!definition && Number.isFinite(shock) && shock >= definition.shock_min && shock <= definition.shock_max;
  const focused = query.get("question") === "industry" && scenarioId === "energy_price_shock";
  const anchor = useQuestionAnchor("industry-question");
  const controlsAnchor = useQuestionAnchor("scenario-controls");
  const ran = focused || query.get("run") === "1" || (!query.has("run") && (query.has("shock") || query.has("model_shock")));
  function evaluateSelection() {
    if (!valid || !ran || !definition) return null;
    const context = regionalContexts.find(item => item.country_slug === countrySlug && item.scenario_id === scenarioId);
    const links = evidence.filter(item => item.country_slug === countrySlug && item.scenario_id === scenarioId);
    const total = links.reduce((sum, item) => sum + ({A: 100, B: 80, C: 50, D: 0}[item.source_reliability] ?? 0), 0);
    return calculateLiveScenario({ definition, countrySlug, shockValue: shock, cards, outputs, regionalContextCoverage: context?.status === "available" ? 100 : 0, evidenceQuality: links.length ? Math.round(total / links.length) : 0 });
  }
  const result = evaluateSelection();
  const sensitivity = result?.status === "available" && definition ? [
    ...new Set([shock, ...Array.from({ length: 11 }, (_, i) =>
      definition.shock_min + (definition.shock_max - definition.shock_min) * i / 10)]),
  ].sort((a, b) => a - b).map(x => ({
    x, y: x === shock ? result.scenario_score : calculateLiveScenario({ definition, countrySlug, shockValue: x, cards, outputs }).scenario_score,
  })) : [];

  function update(countryValue: string, scenarioValue: string, shockValue: string, run: boolean) {
    updateParameters({
      preset: null, model_scenario: null, model_shock: null,
      country: countryValue, scenario: scenarioValue, shock: shockValue, run: run || focused ? "1" : "0",
    });
  }

  const card = cards.find(item => item.model_id === definition?.reference_model_id);
  const params = new URLSearchParams({tab: "run", skill: "composite_indicators", model: card?.model_id ?? "", country: countrySlug});
  params.set("scenario_view", focused ? "industry" : "preset");
  if (definition?.scenario_id === "inflation_resurgence") {
    params.set("pressure_shock", shockText);
    if (result?.baseline_date) params.set("pressure_year", result.baseline_date);
  } else if (definition) {
    params.set("model_scenario", definition.scenario_id);
    params.set("model_shock", shockText);
    if (result?.baseline_date) params.set("model_year", result.baseline_date);
  }

  const adjusted = result?.adjusted_input;
  const exposure = definition?.scenario_id === "germany_demand_slowdown";
  const assumptionBasis = definition && ({
    inflation_resurgence: "hicp_increase_percentage_points",
    eu_funds_delay: "budget_balance_deterioration_percentage_points_of_gdp",
    energy_price_shock: "industrial_electricity_price_increase_percent",
    germany_demand_slowdown: "german_demand_change_percent",
  })[definition.scenario_id];
  const inputLabel = definition && ({
    inflation_resurgence: t("HICP 年度通胀率", "Annual HICP inflation"),
    eu_funds_delay: t("财政余额占 GDP 比重", "Budget balance as a share of GDP"),
    energy_price_shock: t("工业电价", "Industrial electricity price"),
    germany_demand_slowdown: t("对德货物出口占比", "Germany’s share of goods exports"),
  })[definition.scenario_id];
  const inputUnit = adjusted && (definition?.scenario_id === "energy_price_shock"
    ? " " + (en ? englishUnit(adjusted.unit) : adjusted.unit) : "%");
  const normalization = card?.inputs.find(input => input.indicator_id === adjusted?.indicator_id)?.normalization;
  const baseline = outputs.find(item => item.country_slug === countrySlug && item.model_id === card?.model_id);
  const scoreRows = (result?.baseline_input_values ?? []).map(input => {
    const trace = baseline?.inputs.find(row => row.observation_id === input.observation_id);
    const fromEurostat = trace?.source_name.includes("Eurostat");
    const targeted = input.indicator_id === adjusted?.indicator_id;
    const pressured = targeted && exposure;
    return {
      country: countrySlug, scenario: scenarioId, model: card?.model_id, model_version: result?.model_version,
      formula_version: result?.formula_version, weight_version: result?.weight_version,
      year: input.year, assumption: shock, assumption_unit: definition?.shock_unit,
      indicator: input.indicator_id, observation: input.observation_id, input_unit: input.unit, weight: input.weight,
      baseline_input: input.value, adjusted_input: input.indicator_id === adjusted?.indicator_id ? adjusted.adjusted_value : input.value,
      baseline_score: result?.baseline_score, scenario_score: result?.scenario_score, change_index_points: result?.score_change,
      source_url: trace?.source_url,
      source: trace?.source_name === "UN Comtrade" ? "Source: UN Comtrade (United Nations Statistics Division)" : trace?.source_name,
      terms_url: fromEurostat ? eurostatTerms : undefined,
      calculation: fromEurostat ? atlasCalculation[locale] : t("Atlas 情景计算", "Atlas scenario calculation"),
      assumption_basis: assumptionBasis,
      baseline_input_role: "recorded_observation",
      adjusted_input_role: !targeted ? "held_at_baseline" : pressured ? "exposure_pressure_input" : "assumed_input",
      adjusted_input_unit: pressured ? "baseline_share_scale" : input.unit,
      baseline_score_role: "rule_score_from_baseline",
      scenario_score_role: "conditional_rule_score",
      interpretation: pressured
        ? t("压力输入按基线占比乘以 1 加需求降幅的绝对值计算，不是实际或预测出口份额。",
          "Exposure pressure uses the baseline share times one plus the absolute demand decline. It is not an observed or forecast export share.")
        : t("得分按固定规则计算，不代表预测或因果效应。", "Fixed-rule scores do not estimate forecasts or causal effects."),
    };
  });

  const size = number(Math.abs(shock));
  const assumption = definition && ({
    inflation_resurgence: t(`假设年度通胀率提高 ${size} 个百分点`, `With annual inflation ${size} percentage points higher`),
    eu_funds_delay: t(`假设财政余额占 GDP 的比重下降 ${size} 个百分点`, `With the budget balance ${size} percentage points of GDP lower`),
    energy_price_shock: t(`假设工业电价上涨 ${size}%`, `With industrial electricity prices ${size}% higher`),
    germany_demand_slowdown: t(`假设德国购买额下降 ${size}%`, `With a ${size}% decline in German purchases assumed`),
  })[definition.scenario_id];

  return <section id="scenario-controls" tabIndex={-1} ref={ready ? controlsAnchor : undefined}
    className="mt-4 grid min-w-0 grid-cols-1 gap-4 scroll-mt-4" data-scenario-workbench>
    <div id="industry-question" ref={anchor} tabIndex={-1} className="min-w-0 scroll-mt-4">
    {focused && <h2 className="mb-3 text-xl font-semibold">{t("工业电价上涨时，产业依赖评分怎样变化？", "How do higher industrial electricity prices change the industrial dependency score?")}</h2>}
    <form className={`grid min-w-0 grid-cols-1 items-end gap-3 sm:grid-cols-2 ${focused ? "max-w-xl" : "lg:grid-cols-[minmax(7rem,.8fr)_minmax(15rem,2fr)_minmax(9rem,1fr)_auto]"}`} noValidate onSubmit={event => {
      event.preventDefault();
      if (valid && definition) update(countrySlug, definition.scenario_id, shockText, true);
    }}>
      <label className="min-w-0">{t("国家", "Country")}<select className="field-control mt-2 min-w-0 max-w-full" value={countrySlug} onChange={e => update(e.target.value, scenarioId ?? "", shockText, false)}>
        {!country && <option value={countrySlug}>{t("选择国家", "Choose a country")}</option>}
        {countries.map(c => <option key={c.slug} value={c.slug}>{en ? c.name : c.name_zh}</option>)}
      </select></label>
      {!focused && <label className="min-w-0">{t("情景", "Scenario")}
      <span className="relative mt-2 block rounded-lg max-lg:focus-within:outline-2 max-lg:focus-within:outline-offset-2 max-lg:focus-within:outline-[var(--accent)]">
      <select className="field-control min-w-0 max-w-full max-lg:absolute max-lg:inset-0 max-lg:h-full max-lg:opacity-0" value={scenarioId ?? ""} onChange={e => {
        const next = definitions.find(item => item.scenario_id === e.target.value);
        if (next) update(countrySlug, next.scenario_id, String(next.default_shock_value), false);
      }}>
        {!definition && <option value={scenarioId ?? ""}>{t("选择情景", "Choose a scenario")}</option>}
        {definitions.map(d => <option key={d.scenario_id} value={d.scenario_id}>{methodName(d)}</option>)}
      </select>
      <span aria-hidden="true" data-scenario-method className="field-control pointer-events-none flex items-center justify-between gap-2 lg:hidden">
        {definition ? methodName(definition) : t("选择情景", "Choose a scenario")}<span>⌄</span>
      </span>
      </span></label>}
      <label className="min-w-0">{definition ? shockLabels[definition.scenario_id][en ? 1 : 0] : t("假设值", "Assumption")}<input className="field-control mt-2 min-w-0 max-w-full" type="number" required min={definition?.shock_min} max={definition?.shock_max} step="any" value={shockText} onChange={e => update(countrySlug, scenarioId ?? "", e.target.value, false)} /></label>
      {!focused && <div className="flex items-end"><button disabled={!valid} className="w-full rounded-lg cta-dark px-4 py-3 text-sm font-semibold disabled:opacity-50">{t("运行情景分析", "Run scenario analysis")}</button></div>}
    </form>
    </div>
    {!valid && <p role="status">{!country || !definition ? t("请选择有效的国家和情景。", "Select a valid country and scenario.") : t(`请输入 ${definition.shock_min} 至 ${definition.shock_max} 之间的数值。`, `Enter a value between ${definition.shock_min} and ${definition.shock_max}.`)}</p>}
    {result?.status === "unavailable" && definition && <ScenarioGapAction country={countrySlug} scenario={definition.scenario_id} shock={shock} locale={locale}/>}
    {result?.status === "available" && definition && card && <>
      <article aria-live="polite" data-scenario-result className="border-l-2 border-[var(--accent)] py-1 pl-4">
        {country && result.score_change != null && <div className="max-w-3xl" data-answer-sentence>
          <p className="text-sm text-[var(--muted)]">{t("按固定规则计算的得分 · 基线 → 情景", "Rule-based score · baseline → scenario")}</p>
          <p className="metric-number my-1 text-2xl sm:text-3xl">
            {number(result.baseline_score)} → <strong className="text-[var(--accent)]">{number(result.scenario_score)}</strong> <span className="text-base">/ 100</span>
          </p>
          <p className="leading-relaxed">
            {t(`${assumption}，${country.name_zh}的${card.name_zh}`, `${assumption}, ${country.name}’s ${card.name} `)}
            <strong>{result.score_change === 0
              ? t(`与${result.baseline_date} 年基线相同`, `matches the ${result.baseline_date} baseline`)
              : t(`比 ${result.baseline_date} 年基线${result.score_change > 0 ? "高" : "低"} ${number(Math.abs(result.score_change))} 个指数点`,
                  `would be ${number(Math.abs(result.score_change))} index points ${result.score_change > 0 ? "above" : "below"} its ${result.baseline_date} baseline`)}</strong>{en ? "." : "。"}
          </p>
        </div>}
        {adjusted && <p className="mt-2 max-w-3xl text-sm leading-6" data-scenario-input>
          {inputLabel} · {adjusted.year} {t("年观测值", "observed")} {number(adjusted.baseline_value)}{inputUnit}
          {" → "}{exposure ? t("假设压力输入", "assumed exposure pressure") : t("假设输入", "assumed input")}{" "}
          <strong>{number(adjusted.adjusted_value)}{!exposure && inputUnit}</strong>
          {exposure && t("。需求降幅放大了模型中的暴露压力，并不表示预计对德出口占比会上升。",
            ". Lower demand raises the model’s pressure input. This is not a forecast of the export share.")}
        </p>}
        {adjusted && result.saturation_status === "normalization_boundary_reached" && normalization && <p className="mt-2 text-sm" data-normalization-bound>
          {t("该输入的标准化范围", "Normalization range for the adjusted input")} {normalization.lower}–{normalization.upper} {en ? englishUnit(adjusted.unit) : adjusted.unit}.
          {" "}{t("调整后标准化分数已达边界", "The adjusted normalized score reaches the boundary at")} {number(adjusted.normalized_adjusted)} / 100.
        </p>}
        {result.score_change === 0 && shock !== 0 && result.saturation_status !== "normalization_boundary_reached" && <p className="mt-2 text-sm">
          {t("按模型精度四舍五入后，两项得分相同。", "At the model’s published precision, the two scores are equal.")}
        </p>}
      </article>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <ScenarioResultCsv rows={scoreRows} name={`atlas-${countrySlug}-${scenarioId}-${result.baseline_date}`}/>
        <Link className="text-sm font-semibold text-[var(--accent)] underline" href={`${en ? "/en" : ""}/models/?${params}#scenario-model-result`}>{t("在分析工作台打开此模型", "Open this model in the analysis workbench")}</Link>
      </div>
      <ResearchTimeSeriesChart className="max-w-4xl max-sm:[&_svg[data-chart]]:min-w-0 max-sm:[&_svg[data-chart]_text]:text-[22px]" title={t("不同假设下的得分", "Scores across assumptions")} xKind="number" xLabel={shockLabels[definition.scenario_id][en ? 1 : 0]} yLabel={t("模型得分（0–100）", "Model score (0–100)")} series={[
        {id:"scenario",label:t("情景得分","Scenario score"),color:"#1f4d8a",points:sensitivity},
        {id:"selected",label:t("当前假设","Selected assumption"),color:"#a6453c",width:0,markers:true,points:[{x:shock,y:result.scenario_score}]},
        {id:"baseline",label:t("基线","Baseline"),color:"#64748b",dash:"5 4",points:sensitivity.map(p=>({x:p.x,y:result.baseline_score}))},
      ]}/>
      <details className="min-w-0 border-y border-[var(--line)] py-3" data-scenario-calculation>
        <summary className="cursor-pointer font-semibold">{t("查看计算记录", "View calculation record")}</summary>
        <p className="mt-2 text-sm">{{
          inflation_resurgence: t("在年度 HICP 通胀率上加指定百分点，失业率固定。", "Add the specified percentage points to the annual HICP inflation rate. Hold unemployment fixed."),
          eu_funds_delay: t("按指定的 GDP 百分点下调预算余额，债务率固定。资金延迟与余额变化之间的关系由用户假设。", "Reduce the budget balance by the assumed percentage points of GDP and hold the debt ratio fixed. The user supplies the assumed fiscal deterioration."),
          energy_price_shock: t("工业电价乘以 1 加指定涨幅。用未舍入的电价标准化，加权贡献保留一位小数，其余输入固定。旧版存档先将电价舍入至三位小数，得分可能不同。", "Multiply the price by one plus the proportional increase. Normalize the unrounded price, round its weighted contribution to one decimal and hold other inputs fixed. Archived scores may differ because they rounded the price to three decimals first."),
          germany_demand_slowdown: t("将对德货物出口占比乘以 1 加指定降幅的绝对值，作为暴露压力输入，其余输入固定。", "Multiply the share of goods exports to Germany by one plus the magnitude of the assumed decline. This gives an exposure-pressure input with the other inputs held fixed."),
        }[definition.scenario_id]}</p>
        <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label={t("情景输入对照", "Scenario input comparison")}><table className="research-data-table w-full text-sm"><thead><tr>{[t("指标","Indicator"),t("年份","Year"),t("观测基线","Observed baseline"),t("情景输入","Scenario input"),t("观测单位","Observation unit")].map(label=><th key={label} scope="col" className="p-2 text-left">{label}</th>)}</tr></thead><tbody>
          {result.baseline_input_values.map(input => {
            const indicator=indicatorStore.records.find(i=>i.id===input.indicator_id);
            const target = adjusted?.indicator_id === input.indicator_id;
            return <tr key={input.observation_id}>
              <th scope="row" className="p-2 text-left">{target ? inputLabel : indicator?.[en?"name":"name_zh"] ?? input.indicator_id}{" "}
                <small className="font-normal text-[var(--muted)]">{!target ? t("固定", "fixed") : exposure ? t("压力输入", "pressure input") : t("假设", "assumed")}</small>
              </th>
              <td>{input.year}</td><td>{number(input.value)}</td>
              <td>{number(target ? adjusted.adjusted_value : input.value)}</td>
              <td>{target && exposure ? t("观测值为 %，压力值沿用其刻度", "Observed %, pressure on the same scale") : en ? englishUnit(input.unit) : input.unit}</td>
            </tr>;
          })}
        </tbody></table></div>
      </details>
    </>}
  </section>;
}
