"use client";
import { niceTicks } from "./ResearchTimeSeriesChart";
import { PanelEstimateSummary } from "./PanelEstimateSummary";
import { useLocale } from "@/i18n/LocaleProvider";
import { localeNumber } from "@/i18n/config";
import { englishText } from "@/i18n/reviewedText";
import { LocalizedContent } from "@/i18n/LocalizedContent";

import { useEffect, useMemo, useState } from "react";
import { useScenarioParameters } from "./useScenarioParameters";
import { toCsv } from "@/lib/researchSnapshot";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { runAnalysisSkill } from "@/lib/analysisRunner";
import { panelGate, panelIndicatorLabels, panelRunnableIndicators } from "@/lib/panelData";
import type { Country } from "@/types/Country";
import type { PanelAnalysisOutput, PanelRuntimeObservation, PanelSpecification } from "@/types/PanelAnalysis";

function download(content: string, fileName: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

const ExploratoryAnnualPanel = dynamic(() => import("./ExploratoryAnnualPanel"));

// Keep year edits as text until both endpoints are valid. A blank input is never year zero.
const firstYear = 2015;
const lastYear = 2025;
function readPanel(search: string, countries: Country[]) {
  const query = new URLSearchParams(search);
  const slugs = countries.map(country => country.slug);
  const outcome = query.get("panel_outcome") ?? "real_gdp_growth";
  const fixedEffects = query.get("panel_fe") ?? "country_year";
  const standardErrors = query.get("panel_se") ?? "cluster_country";
  function list(key: string, fallback: string[], allowed: string[]) {
    const raw = query.get(key);
    if (raw === null) return fallback;
    const ids = raw ? raw.split(",") : [];
    return ids.every(id => allowed.includes(id)) && new Set(ids).size === ids.length ? ids : null;
  }
  const variables = list("panel_x", ["consumer_price_inflation", "unemployment_rate"].filter(id => id !== outcome), panelRunnableIndicators);
  const selectedCountries = list("panel_countries", slugs, slugs);
  if (!variables || !selectedCountries || !panelRunnableIndicators.includes(outcome) || variables.includes(outcome)
    || (fixedEffects !== "none" && fixedEffects !== "country" && fixedEffects !== "country_year")
    || (standardErrors !== "robust" && standardErrors !== "cluster_country")
    || query.has("panel_lags") || query.has("panel_preset") || query.has("panel_layer")
    || [...query.keys()].some(key => key.startsWith("panel_") && query.getAll(key).length > 1)) return null;
  const startYear = query.get("panel_from") ?? String(firstYear);
  const endYear = query.get("panel_to") ?? String(lastYear);
  const validYears = [startYear, endYear].every(value => /^\d{4}$/.test(value) && +value >= firstYear && +value <= lastYear)
    && +startYear <= +endYear;
  const specification: PanelSpecification = { outcome, explanatory_variables: variables, countries: selectedCountries,
    start_year: Number(startYear), end_year: Number(endYear), fixed_effects: fixedEffects, standard_errors: standardErrors };
  return { specification, startYear, endYear, validYears, requested: query.get("panel_run") === "1" };
}

function toggle(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];
}

// Use only the successful fit's observation IDs for the sample shown and downloaded.
function withSample(fit: PanelAnalysisOutput, records: PanelRuntimeObservation[]) {
  const trace = new Set(fit.data_trace);
  const observed = records.filter(record => trace.has(record.observation_id) && record.indicator === fit.specification.outcome);
  const years = [...new Set(observed.map(row => row.year))].sort((a, b) => a - b);
  const countries = [...new Set(observed.map(row => row.country))];
  const included = new Set(observed.map(row => row.country + ":" + row.year));
  const omitted: string[] = [];
  for (const country of fit.specification.countries) {
    for (let year = fit.specification.start_year; year <= fit.specification.end_year; year++) {
      if (!included.has(country + ":" + year)) omitted.push(country + ":" + year);
    }
  }
  return { ...fit, sample: { years, countries, omitted_country_years: omitted } };
}

function exportCsv(result: ReturnType<typeof withSample>) {
  const { specification: spec, diagnostics, sample } = result;
  const metadata = {
    outcome: spec.outcome, explanatory_variables: spec.explanatory_variables.join("|"), countries: spec.countries.join("|"),
    start_year: spec.start_year, end_year: spec.end_year, fixed_effects: spec.fixed_effects, standard_errors: spec.standard_errors,
    observations: diagnostics.observations, sample_years: sample.years.join("|"), sample_countries: sample.countries.join("|"),
    omitted_country_years: sample.omitted_country_years.join("|"), inference_method: diagnostics.inference_method,
    degrees_of_freedom: diagnostics.degrees_of_freedom, dataset_version: result.dataset_version, engine_version: result.engine_version,
  };
  const columns = ["variable", "coefficient", "standard_error", "t_stat", "p_value", "ci_95_low", "ci_95_high", ...Object.keys(metadata)];
  download(toCsv(columns, result.coefficients.map(item => ({ ...item, ...metadata }))), "panel-econometrics-result.csv", "text/csv;charset=utf-8");
}

export function PanelEconometricsWorkbench({ countries }: { countries: Country[] }) {
  const params = useSearchParams();
  if (params.get("panel_layer") === "exploratory") return <ExploratoryAnnualPanel countries={countries} />;
  return <ValidatedPanel countries={countries} />;
}

function ValidatedPanel({ countries }: { countries: Country[] }) {
  const locale = useLocale();
  const en = locale === "en";
  const { query, update, ready } = useScenarioParameters();
  const search = query.toString();
  const selection = useMemo(() => readPanel(search, countries), [search, countries]);
  const format = (value: number) => Number.isFinite(value) ? localeNumber(value, locale, value !== 0 && Math.abs(value) < 0.0001
    ? { maximumSignificantDigits: 4 } : { minimumFractionDigits: 4, maximumFractionDigits: 4 }) : "—";
  const label = (id: string) => locale === "en" ? englishText(panelIndicatorLabels[id] ?? id) : panelIndicatorLabels[id] ?? id;
  const countryNames = new Map(countries.map(country => [country.slug, en ? country.name : country.name_zh]));
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [panelObservations, setPanelObservations] = useState<PanelRuntimeObservation[]>([]);
  const [dataLoadState, setDataLoadState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const controller = new AbortController();
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    fetch(`${basePath}/research-data/panel_runtime.json`, { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error(String(response.status)); return response.json(); })
      .then((payload) => {
        setPanelObservations(payload.records.map((row: Array<string | number | null>) => ({ observation_id: String(row[0]), country: String(row[1]), year: Number(row[2]), indicator: String(row[3]), value: row[4] === null ? null : Number(row[4]), comparability_status: String(row[5]) as PanelRuntimeObservation["comparability_status"], data_status: String(row[6]) as PanelRuntimeObservation["data_status"] })));
        setDataLoadState("ready");
      })
      .catch((loadError) => { if (!(loadError instanceof DOMException && loadError.name === "AbortError")) setDataLoadState("error"); });
    return () => controller.abort();
  }, [loadAttempt]);

  const validation = !selection?.validYears
    ? (en ? "Use whole years from 2015 to 2025, in chronological order." : "起止年份须为 2015 至 2025 年间的整数，且起始年不得晚于结束年。")
    : !selection.specification.explanatory_variables.length
      ? (en ? "Select at least one explanatory variable." : "至少选择一个解释变量。")
      : selection.specification.countries.length < panelGate.minimum_countries ||
        selection.specification.end_year - selection.specification.start_year + 1 < panelGate.minimum_years
        ? (en ? "Select at least eight countries and eight years." : "请选择至少八个国家和八个年份。") : null;
  const fit = useMemo(() => {
    if (!selection?.requested || validation || dataLoadState !== "ready") return null;
    const analysis = runAnalysisSkill({ skillId: "panel_econometrics", dataset: { panel_observations: panelObservations },
      parameters: { ...selection.specification } });
    if (analysis.status !== "completed" || !analysis.estimates || !("coefficients" in analysis.estimates)) {
      return { result: null, error: analysis.diagnostics.validation_gate };
    }
    return { result: withSample(analysis.estimates, panelObservations), error: null };
  }, [selection, validation, dataLoadState, panelObservations]);
  if (!selection) return <p role="alert" className="my-5">
    {en ? "This link contains an unsupported annual panel selection. " : "链接包含正式年度面板不支持的参数。"}
    <a className="underline" href="?tab=run&skill=panel_econometrics">{en ? "Reset selection" : "恢复默认选择"}</a>
  </p>;
  const { specification, startYear, endYear, requested } = selection;
  const { outcome, explanatory_variables: variables, countries: selectedCountries, fixed_effects: fixedEffects, standard_errors: standardErrors } = specification;
  const result = fit?.result;
  const error = validation ?? fit?.error;
  function change(fields: Record<string, string>, run = false) {
    // Keep the last estimate in history while editing the next specification.
    update({ skill: "panel_econometrics", panel_outcome: outcome, panel_x: variables.join(","),
      panel_countries: selectedCountries.join(","), panel_from: startYear, panel_to: endYear,
      panel_fe: fixedEffects, panel_se: standardErrors, panel_run: run ? "1" : null, ...fields },
      requested && !run ? "push" : "replace");
  }

  return <LocalizedContent>{(
    <div className="mt-6 grid gap-6">
      <section className="editorial-panel min-w-0 p-5" data-formal-panel>
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="editorial-kicker">年度面板 2015–2025</p><h2 className="mt-2 text-2xl font-semibold">面板计量 Panel Econometrics</h2><p className="mt-2 max-w-3xl text-sm leading-7 text-[var(--muted)]">仅使用 A 级、official / verified 且口径可比的观测。CPI 不冒充 HICP，部分可比的财政与能源代理不会进入估计。</p></div><span className="rounded border border-[var(--positive)] px-3 py-1 text-xs font-semibold text-[var(--positive)]">{panelGate.qualified_key_variables} 个关键变量通过准入</span></div>
        <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-semibold text-[var(--muted)]">结果变量<select className="field-control mt-2" value={outcome} onChange={event => change({ panel_outcome: event.target.value, panel_x: variables.filter(id => id !== event.target.value).join(",") })}>{panelRunnableIndicators.map((indicator) => <option key={indicator} value={indicator}>{panelIndicatorLabels[indicator] ?? indicator}</option>)}</select></label>
          <label className="text-xs font-semibold text-[var(--muted)]">固定效应<select className="field-control mt-2" value={fixedEffects} onChange={event => change({ panel_fe: event.target.value })}><option value="none">Pooled OLS（混合回归）</option><option value="country">国家固定效应</option><option value="country_year">国家 + 年份固定效应</option></select></label>
          <label className="text-xs font-semibold text-[var(--muted)]">标准误方法<select className="field-control mt-2" value={standardErrors} onChange={event => change({ panel_se: event.target.value })}><option value="robust">HC1 稳健标准误</option><option value="cluster_country">按国家聚类标准误</option></select></label>
          <div className="grid grid-cols-2 gap-2"><label className="text-xs font-semibold text-[var(--muted)]">起始年份<input className="field-control mt-2" type="number" min={firstYear} max={lastYear} aria-invalid={!selection.validYears} value={startYear} onChange={event => change({ panel_from: event.target.value })} /></label><label className="text-xs font-semibold text-[var(--muted)]">结束年份<input className="field-control mt-2" type="number" min={firstYear} max={lastYear} aria-invalid={!selection.validYears} value={endYear} onChange={event => change({ panel_to: event.target.value })} /></label></div>
        </div>
        <fieldset className="mt-5"><legend className="text-xs font-semibold text-[var(--muted)]">解释变量</legend><div className="mt-2 flex flex-wrap gap-2">{panelRunnableIndicators.filter((indicator) => indicator !== outcome).map((indicator) => <label key={indicator} className="rounded border border-[var(--line)] bg-white px-3 py-2 text-xs"><input type="checkbox" className="mr-2" checked={variables.includes(indicator)} onChange={() => change({ panel_x: toggle(variables, indicator).join(",") })} />{panelIndicatorLabels[indicator] ?? indicator}</label>)}</div></fieldset>
        <fieldset className="mt-5">
          <legend className="text-xs font-semibold text-[var(--muted)]">{en ? "Included countries · at least 8 countries and 8 years" : "纳入国家 · 至少 8 个国家和 8 个年份"}</legend>
          <div className="mt-2 flex flex-wrap gap-2">{countries.map(({ slug }) =>
            <label key={slug} className="rounded border border-[var(--line)] bg-white px-3 py-2 text-xs">
              <input type="checkbox" className="mr-2" checked={selectedCountries.includes(slug)}
                onChange={() => change({ panel_countries: toggle(selectedCountries, slug).join(",") })} />{countryNames.get(slug)}
            </label>)}
          </div>
        </fieldset>
      {dataLoadState === "error" && <button type="button" className="my-2 underline" onClick={() => { setDataLoadState("loading"); setLoadAttempt(n => n + 1); }}>{locale === "en" ? "Retry" : "重试"}</button>}
        <button type="button" onClick={() => change({}, true)} disabled={!ready || dataLoadState !== "ready" || !!validation} className="mt-5 rounded-lg cta-dark px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50">{dataLoadState === "loading" ? "正在加载面板数据…" : dataLoadState === "error" ? "面板数据不可用" : "运行面板模型"}</button>
        <p className="mt-4 text-sm"><a className="underline" href="?tab=run&skill=panel_econometrics&panel_layer=exploratory&panel_preset=production">{locale === "en" ? "Explore annual production and energy panels" : "探索生产结构与能源的年度面板"}</a></p>
        {error ? <p role="alert" className="mt-4 border-l-4 border-[var(--warning)] bg-amber-50 px-4 py-3 text-sm">未运行：{error}</p> : null}
      </section>

      {result ? <section className="editorial-panel min-w-0 p-5" data-formal-fit>
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="editorial-kicker">{({ pooled_ols: locale === "en" ? "Pooled OLS" : "混合回归", country_fixed_effects: locale === "en" ? "Country fixed effects" : "国家固定效应", country_and_year_fixed_effects: locale === "en" ? "Country and year fixed effects" : "国家与年份固定效应" })[result.model]}</p><h2 className="mt-2 text-2xl font-semibold">系数估计</h2></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => download(JSON.stringify(result, null, 2), "panel-econometrics-result.json", "application/json") } className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold">导出分析结果（JSON）</button><button type="button" onClick={() => exportCsv(result)} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold">导出结果（CSV）</button></div></div>
        <p data-panel-period className="mt-3 text-sm">
          {en ? "Requested" : "所选期间"} {result.specification.start_year}–{result.specification.end_year}
          {" · "}{en ? "Estimated" : "实际估计期间"} {result.diagnostics.year_coverage}
          {" · "}{en ? "Omitted country-years" : "未纳入的国家年度观测"} {result.diagnostics.missing_rows}
        </p>
        <PanelEstimateSummary outcome={label(result.specification.outcome)} diagnostics={result.diagnostics} format={format}
          rows={result.coefficients.map(estimate => ({label: label(estimate.variable), estimate}))} />
        <p className="text-sm text-[var(--muted)]">{en
          ? "Opening this URL re-estimates the selected model with the available data. Save the JSON for this run."
          : "打开当前网址会按可用数据重新估计。可下载 JSON 保留本次结果。"}</p>
        <p className="mt-4 text-sm">{locale === "en" ? "Conditional associations, not causal effects. Each coefficient has its own axis; bar lengths must not be compared across variables with different units. Intervals are the existing model's 95% confidence intervals." : "条件关联，不是因果效应。每个系数独立坐标轴，不可跨单位比较图形长度；区间为既有模型输出的 95% 置信区间。"}</p>
        <div className="mt-6 grid gap-5">{result.coefficients.map(item => {
          const { ticks, domain: [low, high] } = niceTicks(Math.min(0, item.ci_95_low), Math.max(0, item.ci_95_high));
          const x = (v: number) => 65 + (v - low) / (high - low) * 450;
          return <figure key={item.variable}><figcaption className="text-sm font-semibold">{label(item.variable)}: {format(item.coefficient)} · 95% CI [{format(item.ci_95_low)}, {format(item.ci_95_high)}]</figcaption><p className="mt-1 text-xs text-[var(--muted)]">{locale === "en" ? "Units:" : "单位："} {label(result.specification.outcome)} / {label(item.variable)} {locale === "en" ? "(outcome units per one input unit)" : "（结果变量单位 / 一个输入单位）"}</p><svg viewBox="0 0 580 90" className="mt-2 w-full" role="img" aria-label={`${label(item.variable)} · 95% CI`}>
            {ticks.map(t => <g key={t}><line x1={x(t)} x2={x(t)} y1={15} y2={55} stroke="var(--line)" /><text x={x(t)} y={75} textAnchor="middle" fontSize="11" fill="var(--muted)">{format(t)}</text></g>)}
            <line x1={65} x2={515} y1={55} y2={55} stroke="var(--muted)" /><line x1={x(0)} x2={x(0)} y1={10} y2={55} stroke="var(--foreground)" strokeDasharray="4 3" />
            <line x1={x(item.ci_95_low)} x2={x(item.ci_95_high)} y1={32} y2={32} stroke="#246a87" strokeWidth={3} /><circle cx={x(item.coefficient)} cy={32} r={5} fill="#a6453c"><title>{format(item.coefficient)}</title></circle>
          </svg></figure>;
        })}</div>
        <details className="advanced-disclosure mt-4" data-coefficient-details>
          <summary>{locale === "en" ? "Full coefficient table and sample diagnostics" : "完整系数表与样本诊断"}</summary>
          <p className="mt-3 text-sm">{en ? "Countries in the estimate" : "实际估计国家"} · {result.sample.countries.map(id => countryNames.get(id) ?? id).join(en ? ", " : "、")}</p>
          {result.sample.omitted_country_years.length > 0 && <p className="mt-2 text-sm" data-panel-omitted>
            {en ? "Missing or ineligible inputs" : "输入缺失或不符合准入口径"} · {result.sample.omitted_country_years.map(pair => {
              const [id, year] = pair.split(":");
              return (countryNames.get(id) ?? id) + " " + year;
            }).join(en ? ", " : "、")}
          </p>}
          <div className="mt-6 overflow-x-auto" tabIndex={0} role="region" aria-label="数据表（可横向滚动）"><table className="research-data-table w-full min-w-[840px] text-left text-sm"><thead><tr>{["变量", "系数", result.diagnostics.inference_method === "cluster_country_student_t" ? "聚类标准误" : "HC1 稳健标准误", "t", result.diagnostics.inference_method === "cluster_country_student_t" ? `p（Student-t，df=${result.diagnostics.degrees_of_freedom}）` : "p（渐近）", "95% 置信区间"].map((item) => <th key={item} className="px-3 py-3">{item}</th>)}</tr></thead><tbody>{result.coefficients.map((item) => <tr key={item.variable}><td className="px-3 py-3 font-semibold">{panelIndicatorLabels[item.variable] ?? item.variable}</td><td className="metric-number px-3 py-3">{format(item.coefficient)}</td><td className="metric-number px-3 py-3">{format(item.standard_error)}</td><td className="metric-number px-3 py-3">{format(item.t_stat)}</td><td className="metric-number px-3 py-3">{format(item.p_value)}</td><td className="metric-number px-3 py-3">[{format(item.ci_95_low)}, {format(item.ci_95_high)}]</td></tr>)}</tbody></table></div>
          <dl className="mt-6 grid gap-px overflow-hidden border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3 lg:grid-cols-5">{([["样本量 N", result.diagnostics.observations], ["国家数", result.diagnostics.countries], ["年份数", result.diagnostics.years], ["R²", format(result.diagnostics.r_squared)], ["Within R²", format(result.diagnostics.within_r_squared)], ["理论样本数", result.diagnostics.expected_rows], ["缺失样本", result.diagnostics.missing_rows], ["样本覆盖率", `${(result.diagnostics.sample_coverage * 100).toFixed(1)}%`], ["聚类数（按国家聚类时，聚类数量较少可能导致标准误与 p 值不稳定）", result.diagnostics.clusters ?? "—"], ["自由度", result.diagnostics.degrees_of_freedom ?? "—"], ["推断方法", result.diagnostics.inference_method === "cluster_country_student_t" ? "聚类稳健协方差 + Student-t（df = G − 1）" : "HC1 渐近正态推断"], ["Wild cluster bootstrap", "暂不可用（接口保留）"], ["计算引擎", result.engine_version], ["数据版本", result.dataset_version], ["平台版本", result.platform_version.split(" ")[0]]] as Array<[string, string | number]>).map(([label, value]) => <div key={label} className="bg-white p-3"><dt className="text-xs text-[var(--muted)]">{label}</dt><dd className="metric-number mt-1 text-sm font-semibold">{value}</dd></div>)}</dl>
        </details>
        {result.diagnostics.cluster_warning ? <p className="mt-4 border-l-4 border-[var(--warning)] bg-amber-50 px-4 py-3 text-sm text-amber-950" role="alert">
          {en ? result.diagnostics.cluster_warning : `只有 ${result.diagnostics.clusters} 个国家聚类，聚类稳健推断可能不够精确。`}
        </p> : null}
        {result.diagnostics.multicollinearity_warning ? <p className="mt-4 text-sm text-[var(--warning)]">
          {en ? "At least two predictors have an absolute correlation of 0.90 or higher. Their coefficients may be unstable." : result.diagnostics.multicollinearity_warning}
        </p> : null}
        <p className="mt-5 text-sm leading-7 text-[var(--muted)]">{result.interpretation_boundary}</p>
        <p className="mt-2 text-xs leading-6 text-[var(--muted)]">Wild cluster bootstrap（{result.bootstrap.supported_repetitions.join(" / ")} reps）：{result.bootstrap.status} —— {result.bootstrap.reason}</p>
        <details className="advanced-disclosure mt-5"><summary>数据溯源（{result.data_trace.length} 条观测 ID）</summary><p className="mt-3 break-words font-mono text-[10px] leading-5 text-[var(--muted)]">{result.data_trace.join(" · ")}</p></details>
      </section> : null}
    </div>
  )}</LocalizedContent>;
}
