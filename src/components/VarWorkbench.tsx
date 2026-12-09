"use client";
import { atlasCalculation, eurostatTerms, varCredit } from "@/lib/atlasModels/attribution";
import { LocalizedContent } from "@/i18n/LocalizedContent";
import { readableVarReason, varValue } from "@/i18n/varText";
import { useLocale } from "@/i18n/LocaleProvider";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { isValidMonthPeriod, maximumAllowedVarLag, runReducedFormVar, type VarRunOutcome, type VarSpecification } from "@/lib/varEngine";
import { applyTransformation, TIME_SERIES_TRANSFORMATION_REGISTRY, transformationLabels, transformationSpec } from "@/lib/timeSeriesTransforms";
import type { HighFrequencyPoint } from "@/lib/eventWindowEngine";
import { BASELINE_VAR_PROFILE, VAR_SPECIFICATION_PROFILES } from "@/lib/varSpecifications";
import type { InformationCriterion, TransformationId, VarCountryReadiness, VarDeterministicTerms, VarIrfHorizon, VarReadinessPayload, VarSpecificationKind } from "@/types/MacroDynamics";
import type { Country } from "@/types/Country";
import { actionLabels, varLabels } from "@/lib/uiLabels";

// Each country opens on the first registered profile it can estimate: formal v1, then formal v2, then exploratory.
function defaultProfile(target: string, v1: VarCountryReadiness[], v2: VarCountryReadiness[], exploratory: VarCountryReadiness[]) {
  const candidates = [
    { record: v1.find((entry) => entry.country === target), kind: "baseline_prespecified" as const, id: "baseline_monthly_macro_v1", deterministic: "constant" as const },
    { record: v2.find((entry) => entry.country === target), kind: "baseline_prespecified" as const, id: "baseline_monthly_macro_v2_seasonal_controls", deterministic: "constant_month_dummies" as const },
    { record: exploratory.find((entry) => entry.country === target), kind: "exploratory_fallback" as const, id: "exploratory_monthly_macro_fallback_v1", deterministic: "constant" as const },
  ];
  return candidates.find((item) => item.record?.estimable && item.record.variables.length) ?? candidates[0];
}

const profileNames: Record<string, string> = { baseline_monthly_macro_v1: "正式 baseline v1", baseline_monthly_macro_v2_seasonal_controls: "正式 baseline v2 · 季节控制", exploratory_monthly_macro_fallback_v1: "探索性变换" };

type RuntimeRow = [string, string, string, string, number | null, string, string, HighFrequencyPoint["value_semantics"], string, string, string, string];

type RegisteredInputs = {country: string; id: string; windowEnd: string; rows: [string, string, string, number | null][]};

type ResultTab = keyof typeof varLabels.resultTabs;

const indicatorLabels: Record<string, string> = {
  hicp_monthly_index: "HICP 月度指数",
  hicp_annual_rate: "HICP 月度同比通胀率",
  unemployment_rate_monthly: "月度失业率（季调）",
  industrial_production_index: "工业生产指数（季调日历调整）",
};

const stateClass: Record<string, string> = {
  dynamic_response_ready: "text-[var(--positive)]",
  estimable: "text-[var(--positive)]",
  estimable_with_warning: "text-[var(--warning)]",
};

const historicalReferenceMarkers: Record<string, string> = {
  "2020-03": "COVID-19 历史参考",
  "2021-07": "2021 H2 通胀上行历史参考",
  "2022-02": "乌克兰战争 / 能源价格冲击历史参考",
};

function downloadJson(value: unknown, fileName: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function VarWorkbench({ countries, initialCountry }: { countries: Country[]; initialCountry?: string }) {
  const locale = useLocale();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [registeredInputs, setRegisteredInputs] = useState<RegisteredInputs[]>([]);
  const [series, setSeries] = useState<HighFrequencyPoint[]>([]);
  const [baselineReadiness, setBaselineReadiness] = useState<VarCountryReadiness[]>([]);
  const [baselineV2Readiness, setBaselineV2Readiness] = useState<VarCountryReadiness[]>([]);
  const [exploratoryReadiness, setExploratoryReadiness] = useState<VarCountryReadiness[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [country, setCountry] = useState(initialCountry ?? "poland");
  const [selected, setSelected] = useState<Array<{ indicator: string; transformation: TransformationId }>>([
    { indicator: "hicp_monthly_index", transformation: "log_difference" },
    { indicator: "industrial_production_index", transformation: "log_difference" },
    { indicator: "unemployment_rate_monthly", transformation: "level" },
  ]);
  const [startPeriod, setStartPeriod] = useState("2015-01");
  const [endPeriod, setEndPeriod] = useState("2026-06");
  const [criterion, setCriterion] = useState<InformationCriterion>("bic");
  const [maxLag, setMaxLag] = useState(BASELINE_VAR_PROFILE.lag_policy.max_lag);
  const [outcome, setOutcome] = useState<VarRunOutcome | null>(null);
  const [tab, setTab] = useState<ResultTab>("results");
  const [shockIndex, setShockIndex] = useState(0);
  const [horizon, setHorizon] = useState(12);
  const [showRaw, setShowRaw] = useState(false);
  const [specificationKind, setSpecificationKind] = useState<VarSpecificationKind>("baseline_prespecified");
  const [profileId, setProfileId] = useState<string | null>("baseline_monthly_macro_v1");
  const [deterministicTerms, setDeterministicTerms] = useState<VarDeterministicTerms>("constant");

  useEffect(() => {
    const controller = new AbortController();
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    Promise.all([
      fetch(`${basePath}/research-data/high_frequency_runtime.json`, { signal: controller.signal }).then((response) => { if (!response.ok) throw new Error(String(response.status)); return response.json(); }),
      fetch(`${basePath}/research-data/var_country_readiness.json`, { signal: controller.signal }).then((response) => { if (!response.ok) throw new Error(String(response.status)); return response.json(); }),
      fetch(`${basePath}/var-registered-inputs.json`, {signal: controller.signal}).then(response => { if (!response.ok) throw new Error(String(response.status)); return response.json(); }),
    ])
      .then(([runtime, readinessPayload, inputs]: [{ records: RuntimeRow[] }, VarReadinessPayload, RegisteredInputs[]]) => {
        const loadedSeries = runtime.records.map((row) => ({ observation_id: row[0], country: row[1], period: row[2], indicator: row[3], value: row[4], transformation: row[5], unit: row[6], value_semantics: row[7] ?? undefined }));
        setSeries(loadedSeries);
        setRegisteredInputs(inputs);
        setBaselineReadiness(readinessPayload.baseline_profile_readiness.records);
        setBaselineV2Readiness(readinessPayload.baseline_v2_profile_readiness.records);
        setExploratoryReadiness(readinessPayload.exploratory_profile_readiness.records);
        const startCountry = initialCountry ?? "poland";
        const opening = defaultProfile(startCountry, readinessPayload.baseline_profile_readiness.records, readinessPayload.baseline_v2_profile_readiness.records, readinessPayload.exploratory_profile_readiness.records);
        loadProfile(opening.record, opening.kind, opening.id, opening.deterministic, inputs);
        setLoadState("ready");
      })
      .catch((loadError) => { if (!(loadError instanceof DOMException && loadError.name === "AbortError")) setLoadState("error"); });
    return () => controller.abort();
  }, [initialCountry, loadAttempt]);

  const countryBaseline = baselineReadiness.find((entry) => entry.country === country) ?? null;
  const countryBaselineV2 = baselineV2Readiness.find((entry) => entry.country === country) ?? null;
  const countryExploratory = exploratoryReadiness.find((entry) => entry.country === country) ?? null;
  const registered = registeredInputs.find(p => p.country === country && p.id === profileId);
  const seriesByIndicator = useMemo(() => {
    const map = new Map<string, HighFrequencyPoint[]>();
    const observations = profileId === null ? series : registered?.rows.map(([observation_id, indicator, period, value]) => ({
      observation_id, country, indicator, period, value,
    })) ?? [];
    for (const point of observations) {
      const list = map.get(point.indicator) ?? [];
      list.push(point);
      map.set(point.indicator, list);
    }
    return map;
  }, [series, profileId, registered, country]);

  const preflight = useMemo(() => {
    const validPeriod = isValidMonthPeriod(startPeriod) && isValidMonthPeriod(endPeriod) && startPeriod <= endPeriod;
    if (!validPeriod || selected.length < 2 || selected.length > 4) return { valid: false, effective: 0, maximumLag: 0, message: "请使用 YYYY-MM 月份格式，并选择 2–4 个变量。" };
    const maps = selected.map((variable) => {
      const raw = (seriesByIndicator.get(variable.indicator) ?? []).filter((point) => point.country === country);
      return new Map(applyTransformation(raw, variable.transformation).map((point) => [point.period, point.value]));
    });
    const months = (maps[0] ? [...maps[0].keys()] : []).filter((period) => period >= startPeriod && period <= endPeriod && maps.every((map) => map.get(period) !== null && map.get(period) !== undefined)).sort();
    const monthIndex = (period: string) => { const [year, month] = period.split("-").map(Number); return year * 12 + month - 1; };
    const contiguous = months.every((period, index) => index === 0 || monthIndex(period) - monthIndex(months[index - 1]) === 1);
    const maximumLag = maximumAllowedVarLag(months.length, selected.length);
    const message = months.length < 60 ? `共同有效月份 ${months.length}，低于 60。` : !contiguous ? "共同有效样本存在内部月份缺口；必须先调整窗口或变量。" : `共同有效月份 ${months.length}；当前变量数最多允许 ${maximumLag} 阶。`;
    return { valid: months.length >= 60 && contiguous && maximumLag >= 1, effective: months.length, maximumLag, message };
  }, [country, endPeriod, selected, seriesByIndicator, startPeriod]);

  function markCustom() {
    setSpecificationKind("custom");
    setProfileId(null);
    setOutcome(null);
  }

  function toggleVariable(indicator: string) {
    markCustom();
    setSelected((current) => {
      if (current.some((entry) => entry.indicator === indicator)) {
        return current.filter((entry) => entry.indicator !== indicator);
      }
      const spec = transformationSpec(indicator);
      return [...current, { indicator, transformation: spec?.default_transformation ?? "level" }];
    });
  }

  function setTransformation(indicator: string, transformation: TransformationId) {
    markCustom();
    setSelected((current) => current.map((entry) => entry.indicator === indicator ? { ...entry, transformation } : entry));
  }

  function run() {
    if (loadState !== "ready") return;
    const specification: VarSpecification = {
      country,
      variables: selected,
      start_period: startPeriod,
      end_period: endPeriod,
      ic_criterion: criterion,
      max_lag: maxLag,
      deterministic_terms: deterministicTerms,
      stationarity_specification_id: deterministicTerms === "constant_month_dummies" ? "adf_constant_seasonal_dummies_mc" : "adf_constant",
      profile_id: profileId,
      specification_kind: specificationKind,
    };
    setOutcome(runReducedFormVar(specification, seriesByIndicator));
    setTab("results");
    setShockIndex(0);
  }

  const result = outcome?.status === "ok" ? outcome.result : null;
  const irfOrdering = result?.irf?.ordering ?? [];
  const irfPaths = result?.irf?.paths.filter((path) => path.shock_variable === irfOrdering[shockIndex]) ?? [];

  function chooseCountry(nextCountry: string) {
    setCountry(nextCountry);
    setOutcome(null);
    const opening = defaultProfile(nextCountry, baselineReadiness, baselineV2Readiness, exploratoryReadiness);
    loadProfile(opening.record, opening.kind, opening.id, opening.deterministic, registeredInputs);
  }

  function loadProfile(record: VarCountryReadiness | undefined | null, kind: VarSpecificationKind, id: string, deterministic: VarDeterministicTerms, inputs: RegisteredInputs[]) {
    const profile = VAR_SPECIFICATION_PROFILES.find(p => p.profile_id === id);
    if (!record || !profile) return;
    setStartPeriod(profile.sample_policy.start_period);
    const vintage = inputs.find(input => input.country === record.country && input.id === id);
    setEndPeriod(vintage?.windowEnd ?? record.end_period ?? "");
    setCriterion(profile.lag_policy.criterion);
    setMaxLag(profile.lag_policy.max_lag);
    setSelected(record.variables);
    setSpecificationKind(kind);
    setProfileId(id);
    setDeterministicTerms(deterministic);
    setOutcome(null);
  }

  function moveVariable(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= selected.length) return;
    markCustom();
    setSelected((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  return <LocalizedContent>{(
    <div className="mt-6 grid gap-6">
      <section className="editorial-panel p-5">
        <p className="editorial-kicker">{varLabels.workbenchKicker}</p>
        <h2 className="mt-2 text-2xl font-semibold">{varLabels.workbenchTitle}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-[var(--muted)]">单国月度简化式 VAR：变换 → 平稳性检验 → 滞后选择 → 估计 → 稳定性与残差诊断 → 动态响应。简化式创新不等于已识别经济冲击；SVAR 保持未开放，已识别冲击的 Local Projections 在上方独立工作台运行。</p>
        <p className="mt-3 border-l-4 border-[var(--warning)] bg-amber-50 px-4 py-3 text-sm leading-7">VAR 系数估计功能已启用；当前正式 v1/v2 baseline 的动态响应可发布国家均为 0。只有通过完整 horizon-specific 诊断门的结果才会显示响应曲线。</p>
        <p className="mt-3 border-l-4 border-[var(--line)] px-4 py-2 text-sm leading-7 text-[var(--muted)]"><strong className="text-[var(--ink)]">正式动态响应当前不可发布。</strong> VAR 系数估计可以正常使用，这并不表示估计器本身失败。发布动态响应所需的残差诊断门在多轮有限样本校准研究后仍未解决：现行渐近 Portmanteau 和研究过的 bootstrap 都未被验证为可靠的发布规则。历史诊断结果只作为证据保留，并不表示这些国家模型已被证明设定错误；目前也没有获准的替代诊断或模型扩展。<Link className="ml-1 text-[var(--accent)] underline" href="/methodology#var-residual-diagnostic-calibration">方法说明</Link></p>

        <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-semibold text-[var(--muted)]">国家
            <select className="field-control mt-2" value={country} onChange={(event) => chooseCountry(event.target.value)}>
              {countries.map((item) => <option key={item.slug} value={item.slug}>{locale === "en" ? item.name : `${item.name_zh} / ${item.name}`}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-[var(--muted)]">{varLabels.icCriterion}
            <select className="field-control mt-2" value={criterion} onChange={(event) => { setCriterion(event.target.value as InformationCriterion); markCustom(); }}>
              <option value="bic">BIC（默认）</option>
              <option value="aic">AIC</option>
              <option value="hqic">HQIC</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-[var(--muted)]">{varLabels.maxLag}
            <select className="field-control mt-2" value={maxLag} onChange={(event) => { setMaxLag(Number(event.target.value)); markCustom(); }}>
              {[2, 3, 4, 6, 8, 10, 12].map((option) => <option key={option} value={option}>{option} 个月</option>)}
            </select>
          </label>
          <div className="text-xs font-semibold text-[var(--muted)]">
            <p>样本窗口</p>
            <div className="mt-2 flex gap-2">
              <input aria-label={varLabels.startPeriod} className="field-control" value={startPeriod} onChange={(event) => { setStartPeriod(event.target.value); markCustom(); }} placeholder="2015-01" />
              <input aria-label={varLabels.endPeriod} className="field-control" value={endPeriod} onChange={(event) => { setEndPeriod(event.target.value); markCustom(); }} placeholder="最新可用月份" />
            </div>
          </div>
        </div>

        <div className="mt-5">
          <p className="text-xs font-semibold text-[var(--muted)]">{varLabels.variables}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {TIME_SERIES_TRANSFORMATION_REGISTRY.map((spec) => {
              const active = selected.some((entry) => entry.indicator === spec.indicator);
              return (
                <button key={spec.indicator} type="button" onClick={() => toggleVariable(spec.indicator)}
                  className={active ? "rounded-full bg-[var(--cta-bg)] px-4 py-2 text-sm font-semibold text-[var(--cta-fg)]" : "rounded border border-[var(--line)] bg-white px-4 py-2 text-sm font-semibold"}>
                  {indicatorLabels[spec.indicator] ?? spec.indicator}
                </button>
              );
            })}
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {selected.map((entry, index) => {
              const spec = transformationSpec(entry.indicator);
              return (
                <div key={entry.indicator} className="rounded-lg border border-[var(--line)] bg-white p-3 text-xs font-semibold text-[var(--muted)]">
                  <div className="flex items-center justify-between gap-2"><span>{index + 1}. {indicatorLabels[entry.indicator] ?? entry.indicator}</span><span className="flex gap-1"><button type="button" disabled={index === 0} onClick={() => moveVariable(index, -1)} className="rounded border border-[var(--line)] px-2 py-1 disabled:opacity-30">{actionLabels.moveVariableUp}</button><button type="button" disabled={index === selected.length - 1} onClick={() => moveVariable(index, 1)} className="rounded border border-[var(--line)] px-2 py-1 disabled:opacity-30">{actionLabels.moveVariableDown}</button></span></div>
                  <select className="field-control mt-1" value={entry.transformation} onChange={(event) => setTransformation(entry.indicator, event.target.value as TransformationId)}>
                    {(spec?.allowed_transformations ?? []).map((id) => <option key={id} value={id}>{transformationLabels[id]}</option>)}
                  </select>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-5 grid gap-3 lg:grid-cols-3">
          {[
            { title: "正式 baseline v1", record: countryBaseline, kind: "baseline_prespecified" as const, id: "baseline_monthly_macro_v1", deterministic: "constant" as const, action: actionLabels.loadRegisteredVarSpec },
            { title: "正式 baseline v2 · 季节控制", record: countryBaselineV2, kind: "baseline_prespecified" as const, id: "baseline_monthly_macro_v2_seasonal_controls", deterministic: "constant_month_dummies" as const, action: actionLabels.loadRegisteredVarSpec },
            { title: "探索性变换", record: countryExploratory, kind: "exploratory_fallback" as const, id: "exploratory_monthly_macro_fallback_v1", deterministic: "constant" as const, action: actionLabels.loadExploratoryVarSpec },
          ].map(({ title, record, kind, id, deterministic, action }) => record ? (
            <div key={title} className="border-l-2 border-[var(--accent)] bg-white/50 p-4">
              <p className="text-xs font-semibold text-[var(--muted)]">{title}</p>
              <p className={`mt-1 text-sm font-semibold ${stateClass[record.readiness_state] ?? "text-[var(--warning)]"}`}>{varLabels.readinessStates[record.readiness_state]}</p>
              <p className="mt-1 text-xs leading-6 text-[var(--muted)]">VAR 可估计：{record.estimable ? "是" : "否"} · 动态响应可用：{record.dynamic_response_ready ? "是" : "否"} · 有效观测：{record.effective_observations || "—"}</p>
              {record.blocking_reasons.length ? <p className="mt-1 text-xs leading-6 text-[var(--muted)]">{record.blocking_reasons.map((reason) => readableVarReason(reason, locale)).join(locale === "en" ? " " : "；")}</p> : null}
              <p className="mt-2 text-xs leading-6 text-[var(--muted)]">{record.variables.map((entry) => `${indicatorLabels[entry.indicator] ?? entry.indicator} · ${transformationLabels[entry.transformation]}`).join("；")}</p>
              <p className="mt-1 text-xs text-[var(--muted)]">季节控制：{deterministic === "constant_month_dummies" ? "月度虚拟变量（11）" : "无"}</p>
              {kind === "exploratory_fallback" ? <p className="mt-1 text-xs font-semibold text-[var(--warning)]">探索性规格不能替代正式基线，也不能据此激活正式 IRF。</p> : null}
              <button type="button" onClick={() => loadProfile(record, kind, id, deterministic, registeredInputs)} className="mt-2 rounded border border-[var(--line)] px-3 py-1.5 text-xs font-semibold">{action}</button>
            </div>
          ) : null)}
        </div>

        {loadState === "ready" && <div className="mt-4 text-sm">
          <p>{profileId === null
            ? locale === "en" ? "This custom specification uses the current monthly observations." : "此自定义规格使用当前月度观测。"
            : registered ? locale === "en" ? "This run reproduces the registered fit with its original observations." : "本次计算使用登记估计时的原始观测，复算登记系数。"
            : locale === "en" ? "No registered fit is available for this country and profile." : "此国家和规格尚无通过准入的登记估计。"}</p>
          {profileId !== null && <button type="button" className="mt-2 underline" onClick={() => {
            markCustom();
            const latest = series.filter(row => row.country === country && row.value !== null).map(row => row.period).sort().at(-1);
            if (latest) setEndPeriod(latest);
          }}>{locale === "en" ? "Use current observations in a custom specification" : "用当前观测运行自定义规格"}</button>}
        </div>}
        <div className={`mt-4 rounded-lg border px-4 py-3 text-xs leading-6 ${preflight.valid ? "border-[var(--line)] bg-white" : "border-[var(--warning)] bg-amber-50"}`}>
          <p className="font-semibold">运行前检查 · {specificationKind === "baseline_prespecified" ? "正式 baseline" : specificationKind === "exploratory_fallback" ? "探索性规格" : "用户自定义规格"}</p>
          <p>{preflight.message} 请求最大滞后 {maxLag} 阶，实际将不超过 {preflight.maximumLag || "—"} 阶。</p>
          <p>确定性规格：{deterministicTerms === "constant_month_dummies" ? "常数项 + 月度虚拟变量（11）；原始 HICP 仍为 NSA" : "常数项；季节控制：无"}。</p>
          <p>变量顺序：{selected.map((entry, index) => `${index + 1} ${indicatorLabels[entry.indicator] ?? entry.indicator}`).join(" → ")}</p>
        </div>

        <button type="button" onClick={run} disabled={loadState !== "ready" || !preflight.valid} className="mt-5 rounded-lg cta-dark px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50">
          {loadState === "loading" ? "正在加载高频数据…" : loadState === "error" ? "高频数据不可用" : actionLabels.runVar}
        </button>
      {loadState === "error" && <button type="button" className="my-2 underline" onClick={() => { setLoadState("loading"); setLoadAttempt(n => n + 1); }}>{locale === "en" ? "Retry" : "重试"}</button>}
        {loadState === "error" ? <p className="mt-4 border-l-4 border-[var(--warning)] bg-amber-50 px-4 py-3 text-sm">无法运行 VAR：高频月度数据未能加载。</p> : null}
      </section>

      {outcome?.status === "blocked" ? (
        <section className="editorial-panel border-l-4 border-[var(--warning)] p-5" role="alert">
          <p className="font-semibold">{varLabels.blockedTitle}：{varLabels.readinessStates[outcome.reason_code] ?? outcome.reason_code}</p>
          <ul className="mt-2 grid gap-1 text-sm text-[var(--muted)]">{outcome.reasons.map((reason) => <li key={reason}>{readableVarReason(reason, locale)}</li>)}</ul>
          {outcome.stationarity?.length ? (
            <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="数据表（可横向滚动）"><table className="research-data-table w-full min-w-[900px] text-left text-sm"><thead><tr>{["指标", "变换", "平稳性规格", "ADF 统计量", "5% 临界值", "p 值", "正式判断"].map((header) => <th key={header} className="px-3 py-2">{header}</th>)}</tr></thead>
              <tbody>{outcome.stationarity.map((entry) => <tr key={`${entry.indicator}-${entry.transformation}`}><td className="px-3 py-2">{indicatorLabels[entry.indicator] ?? entry.indicator}</td><td className="px-3 py-2">{transformationLabels[entry.transformation]}</td><td className="px-3 py-2">{varValue(entry.stationarity_specification_id, locale)}</td><td className="metric-number px-3 py-2">{Number.isFinite(entry.adf.statistic) ? entry.adf.statistic.toFixed(3) : "—"}</td><td className="metric-number px-3 py-2">{entry.adf.critical_values["5%"].toFixed(3)}</td><td className="metric-number px-3 py-2">{Number.isFinite(entry.adf.p_value) ? entry.adf.p_value?.toFixed(4) : "不提供伪精确值"}</td><td className="px-3 py-2">{varValue(entry.formal_decision, locale)}</td></tr>)}</tbody></table></div>
          ) : null}
        </section>
      ) : null}

      {result ? (
        <section className="editorial-panel p-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--line)] pb-4">
            <div className="min-w-0 max-w-full [overflow-wrap:anywhere]">
              <p className="editorial-kicker">{countries.find((item) => item.slug === result.country)?.name_zh ?? result.country} · {result.sample.start_period} — {result.sample.end_period}</p>
              <h3 className="mt-2 text-xl font-semibold">{varLabels.workbenchTitle} · {result.variables.length} 变量 · 滞后 {result.selected_lag}</h3>
              <p className="mt-1 text-sm text-[var(--muted)]">变量顺序：{result.variable_order.map((id) => indicatorLabels[id] ?? id).join(" → ")}</p>
              <p className="mt-1 text-xs text-[var(--muted)]">规格：{profileNames[result.profile_id ?? ""] ?? "自定义规格"} · <a href={eurostatTerms} className="underline">Eurostat</a> · {atlasCalculation[locale]}</p>
            </div>
            <button type="button" onClick={() => downloadJson({ ...result, attribution: varCredit(result.input_series) }, `var-${result.country}-lag${result.selected_lag}.json`)} className="rounded-lg border border-[var(--line)] px-4 py-2 text-sm font-semibold">{varLabels.coefficientDownload}</button>
          </div>

          <div className="research-tabs mt-5" role="tablist">{(Object.keys(varLabels.resultTabs) as ResultTab[]).map((item) => <button key={item} type="button" role="tab" className="research-tab" aria-selected={tab === item} onClick={() => setTab(item)}>{varLabels.resultTabs[item]}</button>)}</div>

          {tab === "results" ? (
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <dl className="grid gap-px overflow-hidden border border-[var(--line)] bg-[var(--line)] sm:grid-cols-2">
                {([
                  [varLabels.specification, `${result.variables.length} 变量 VAR(${result.selected_lag}) · ${result.deterministic_terms === "constant_month_dummies" ? "常数项 + 11 个月份虚拟变量" : "常数项"}`],
                  [varLabels.sampleWindow, `${result.sample.start_period} — ${result.sample.end_period}（${result.sample.effective_observations} 个月）`],
                  [varLabels.selectedLag, `${result.selected_lag}（${result.lag_selection.criterion.toUpperCase()} = ${result.lag_selection.selected_ic_value.toFixed(4)}）`],
                  [varLabels.stabilityCheck, result.diagnostics.stability.stable ? `${varLabels.stable} · 最大根模 ${result.diagnostics.stability.max_root_modulus.toFixed(4)}` : `${varLabels.unstable} · 最大根模 ${result.diagnostics.stability.max_root_modulus.toFixed(4)}`],
                  [varLabels.parameterGate, `${result.parameter_gate.effective_observations} / ${result.parameter_gate.parameters_per_equation} 参数 = ${result.parameter_gate.ratio}（≥4 通过）`],
                  ["滞后预检", `请求 ${result.lag_preflight.requested_max_lag} · 上限 ${result.lag_preflight.maximum_allowed_lag} · 实际候选上限 ${result.lag_preflight.applied_max_lag}`],
                  [varLabels.residualAutocorrelation, `主诊断 h=12 · Q=${Number.isFinite(result.diagnostics.residual_autocorrelation.statistic) ? result.diagnostics.residual_autocorrelation.statistic.toFixed(1) : "—"} · p=${Number.isFinite(result.diagnostics.residual_autocorrelation.p_value) ? result.diagnostics.residual_autocorrelation.p_value.toFixed(4) : "—"}`],
                ] as Array<[string, string]>).map(([label, value]) => (
                  <div key={label} className="bg-white p-3"><dt className="text-xs text-[var(--muted)]">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd></div>
                ))}
              </dl>
              <div>
                <p className="text-xs font-semibold text-[var(--muted)]">{varLabels.residualCovariance}</p>
                <table className="research-data-table mt-2 w-full text-left text-xs"><tbody>{result.residual_covariance.map((row, rowIndex) => (
                  <tr key={rowIndex}>{row.map((value, colIndex) => <td key={colIndex} className="metric-number px-3 py-2">{value.toExponential(3)}</td>)}</tr>
                ))}</tbody></table>
                <p className="mt-3 text-xs leading-6 text-[var(--muted)]">完整滞后系数矩阵与确定性项系数包含在下载结果中；主屏不展开几十个系数。</p>
              </div>
            </div>
          ) : null}

          {tab === "irf" ? (
            <div className="mt-6">
              {result.irf ? (
                <>
                  <div className="flex flex-wrap items-end gap-4">
                    <label className="text-xs font-semibold text-[var(--muted)]">{varLabels.shockVariable}
                      <select className="field-control mt-1" value={shockIndex} onChange={(event) => setShockIndex(Number(event.target.value))}>
                        {result.irf.ordering.map((id, index) => <option key={id} value={index}>{indicatorLabels[id] ?? id}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-semibold text-[var(--muted)]">{varLabels.horizon}
                      <select className="field-control mt-1" value={horizon} onChange={(event) => setHorizon(Number(event.target.value))}>
                        {([6, 12, 18, 24] as VarIrfHorizon[]).map((option) => <option key={option} value={option} disabled={!result.dynamic_response_ready_horizons[option]}>{option} 个月{result.dynamic_response_ready_horizons[option] ? "" : "（诊断门未通过）"}</option>)}
                      </select>
                    </label>
                  </div>
                  <p className="mt-3 text-xs leading-6 text-[var(--muted)]">冲击变量：{indicatorLabels[result.irf.ordering[shockIndex]] ?? result.irf.ordering[shockIndex]}；响应单位与对应变换后变量一致。{result.irf.ordering_dependency_note} {result.irf.uncertainty_note}</p>
                  <div className="mt-4 grid gap-4 md:grid-cols-3">
                    {irfPaths.map((path) => {
                      const slice = path.response.slice(0, horizon + 1);
                      const maxAbs = Math.max(...slice.map((value) => Math.abs(value)), 1e-9);
                      const points = slice.map((value, index) => `${20 + (index / Math.max(1, horizon)) * 180},${70 - (value / maxAbs) * 55}`).join(" ");
                      return (
                        <figure key={path.response_variable} className="border border-[var(--line)] p-3">
                          <figcaption className="text-xs font-semibold">{indicatorLabels[path.response_variable] ?? path.response_variable} 的响应</figcaption>
                          <svg viewBox="0 0 220 90" className="mt-2 w-full" role="img" aria-label={`${indicatorLabels[path.response_variable]} 对 ${indicatorLabels[path.shock_variable]} 冲击的响应路径`}>
                            <line x1={20} y1={70} x2={200} y2={70} stroke="var(--line)" strokeWidth="0.75" />
                            <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="1.5" />
                            <text x={20} y={86} fontSize="8" fill="var(--muted)">0</text>
                            <text x={196} y={86} fontSize="8" fill="var(--muted)" textAnchor="end">{horizon} 月</text>
                          </svg>
                          <p className="metric-number text-xs text-[var(--muted)]">期末值 {slice.at(-1)?.toFixed(4)}</p>
                        </figure>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="border-l-4 border-[var(--warning)] bg-amber-50 px-4 py-3 text-sm" role="alert"><strong>动态响应未通过当前诊断门。</strong> {result.irf_blocked_reason ?? "当前规格不生成响应曲线。"}</p>
              )}
            </div>
          ) : null}

          {tab === "diagnostics" ? (
            <div className="mt-6 grid gap-6">
              <div>
                <p className="text-xs font-semibold text-[var(--muted)]">{varLabels.stationarityTable}</p>
                <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="数据表（可横向滚动）"><table className="research-data-table w-full min-w-[1320px] text-left text-sm"><thead><tr>{["指标", "变换", "平稳性规格", "ADF 统计量", "1% / 5% / 10% 临界值", "p 值", "滞后", "正式判断", "校准 / 历史参考", "季节持续性", "结构突变状态"].map((header) => <th key={header} className="px-3 py-2">{header}</th>)}</tr></thead>
                  <tbody>{result.stationarity.map((entry) => <tr key={`${entry.indicator}-${entry.transformation}`}><td className="px-3 py-2">{indicatorLabels[entry.indicator] ?? entry.indicator}</td><td className="px-3 py-2">{transformationLabels[entry.transformation]}</td><td className="px-3 py-2">{varValue(entry.stationarity_specification_id, locale)}</td><td className="metric-number px-3 py-2">{Number.isFinite(entry.adf.statistic) ? entry.adf.statistic.toFixed(3) : "—"}</td><td className="metric-number px-3 py-2">{entry.adf.critical_values["1%"].toFixed(2)} / {entry.adf.critical_values["5%"].toFixed(2)} / {entry.adf.critical_values["10%"].toFixed(2)}</td><td className="metric-number px-3 py-2">{Number.isFinite(entry.adf.p_value) ? entry.adf.p_value?.toFixed(4) : "不提供伪精确值"}</td><td className="metric-number px-3 py-2">{entry.adf.used_lag}</td><td className="px-3 py-2">{varValue(entry.formal_decision, locale)}</td><td className="px-3 py-2">{entry.adf.calibration ? `MC N=${entry.adf.calibration.calibration_n_lower}–${entry.adf.calibration.calibration_n_upper} · w=${entry.adf.calibration.interpolation_weight.toFixed(3)} · 旧参考 ${varValue(entry.legacy_seasonal_adf?.status, locale)}` : "MacKinnon-c"}</td><td className="px-3 py-2">lag 12 = {entry.persistence.seasonal_lag_12_autocorrelation?.toFixed(3) ?? "—"}{entry.persistence.seasonal_persistence_warning ? " · 警示" : ""}</td><td className="px-3 py-2">{varValue(entry.structural_break_status, locale)}</td></tr>)}</tbody></table></div>
                <p className="mt-2 text-xs leading-6 text-[var(--muted)]">正式基线 v1 使用含常数项的 ADF 检验；v2 使用含月度虚拟变量的 ADF 检验，临界值按每个样本节点 50,000 次模拟校准（以 1 月为参照月），并保留此前按 MacKinnon 常规临界值作出的历史判断。经验分布未发布，因此 p 值留空；HEGY 季节单位根检验未提供，Zivot–Andrews 结构突变检验已登记但未运行。</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[var(--muted)]">{varLabels.lagSelectionTable}</p>
                <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="数据表（可横向滚动）"><table className="research-data-table w-full min-w-[900px] text-left text-sm"><thead><tr>{["滞后", "AIC", "BIC", "HQIC", "有效观测", "自由参数", "稳定", "h=12", "h=18", "h=24", "口径"].map((header) => <th key={header} className="px-3 py-2">{header}</th>)}</tr></thead>
                  <tbody>{result.lag_diagnostic_grid.map((candidate) => (
                    <tr key={candidate.lag} className={candidate.lag === result.selected_lag ? "font-semibold" : ""}>
                      <td className="metric-number px-3 py-2">{candidate.lag}{candidate.lag === result.selected_lag ? " ✓" : ""}</td>
                      <td className="metric-number px-3 py-2">{candidate.aic.toFixed(4)}</td>
                      <td className="metric-number px-3 py-2">{candidate.bic.toFixed(4)}</td>
                      <td className="metric-number px-3 py-2">{candidate.hqic.toFixed(4)}</td>
                      <td className="metric-number px-3 py-2">{candidate.nobs}</td>
                      <td className="metric-number px-3 py-2">{candidate.free_parameters}</td>
                      <td className="px-3 py-2">{candidate.stable ? "通过" : "未通过"}</td>
                      <td className="px-3 py-2">{varValue(candidate.portmanteau_h12_status, locale)}</td>
                      <td className="px-3 py-2">{varValue(candidate.portmanteau_h18_status, locale)}</td>
                      <td className="px-3 py-2">{varValue(candidate.portmanteau_h24_status, locale)}</td>
                      <td className="px-3 py-2">{candidate.is_bic_baseline ? "BIC 正式基线" : candidate.is_diagnostically_adequate_alternative ? "诊断充分备选（探索性）" : "候选"}</td>
                    </tr>
                  ))}</tbody></table></div>
                <p className="mt-2 text-xs text-[var(--muted)]">正式 baseline 始终使用 BIC 选定的 {result.diagnostic_lag_refinement.baseline_lag} 阶；{result.diagnostic_lag_refinement.alternative_lag ? `${result.diagnostic_lag_refinement.alternative_lag} 阶只登记为诊断充分备选，不替换正式结果。` : "当前没有登记更高阶诊断充分备选。"}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[var(--muted)]">残差自相关敏感性（调整 Portmanteau）</p>
                <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="数据表（可横向滚动）"><table className="research-data-table w-full min-w-[640px] text-left text-sm"><thead><tr>{["VAR 滞后", "诊断视野 h", "Q", "df", "p 值", "状态"].map((header) => <th key={header} className="px-3 py-2">{header}</th>)}</tr></thead>
                  <tbody>{result.diagnostics.residual_autocorrelation_sensitivity.map((item) => <tr key={item.lags}><td className="metric-number px-3 py-2">{result.selected_lag}</td><td className="metric-number px-3 py-2">{item.lags}</td><td className="metric-number px-3 py-2">{Number.isFinite(item.statistic) ? item.statistic.toFixed(2) : "—"}</td><td className="metric-number px-3 py-2">{item.degrees_of_freedom}</td><td className="metric-number px-3 py-2">{Number.isFinite(item.p_value) ? item.p_value.toFixed(4) : "—"}</td><td className="px-3 py-2">{item.status === "passed" ? "通过" : item.status === "failed" ? "未通过" : "未检验"}</td></tr>)}</tbody></table></div>
                <p className="mt-2 text-xs text-[var(--muted)]">h=12 为主诊断；h=18/24 是视野敏感性门。残差 LM：{varValue(result.diagnostics.residual_lm.status, locale)}。{readableVarReason(result.diagnostics.residual_lm.note, locale)}</p>
              </div>
              <dl className="grid gap-px overflow-hidden border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3">
                {([
                  [varLabels.stabilityCheck, `最大根模 ${result.diagnostics.stability.max_root_modulus.toFixed(4)} · ${result.diagnostics.stability.stable ? "稳定" : "不稳定"}`],
                  [varLabels.residualAutocorrelation, `Q(${result.diagnostics.residual_autocorrelation.lags}) = ${result.diagnostics.residual_autocorrelation.statistic.toFixed(2)} · p = ${result.diagnostics.residual_autocorrelation.p_value.toFixed(4)}`],
                  [varLabels.sampleCoverage, `${result.sample.effective_observations} 个有效月 · 剔除 ${result.sample.dropped_periods.length} 个月`],
                ] as Array<[string, string]>).map(([label, value]) => (
                  <div key={label} className="bg-white p-3"><dt className="text-xs text-[var(--muted)]">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd></div>
                ))}
              </dl>
              <details className="advanced-disclosure"><summary>残差月份模式</summary><div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="数据表（可横向滚动）"><table className="research-data-table w-full min-w-[720px] text-left text-xs"><thead><tr><th className="px-3 py-2">月份</th>{result.variable_order.map((item) => <th key={item} className="px-3 py-2">{indicatorLabels[item] ?? item} · 均值</th>)}</tr></thead><tbody>{result.diagnostics.residual_seasonality.residual_month_of_year_means.map((row) => <tr key={row.month}><td className="metric-number px-3 py-2">{row.month}</td>{row.values.map((value, index) => <td key={index} className="metric-number px-3 py-2">{Number.isFinite(value) ? value.toFixed(4) : "—"}</td>)}</tr>)}</tbody></table></div><p className="mt-2 text-xs text-[var(--muted)]">该表用于比较常数项基线与月份控制基线的残差季节结构，不用于挑选更好看的结果。</p></details>
              <details className="advanced-disclosure"><summary>ACF / PACF 与季节持续性</summary><div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="数据表（可横向滚动）"><table className="research-data-table w-full min-w-[820px] text-left text-xs"><thead><tr>{["指标", "lag-1 ACF", "lag-12 ACF", "lag-12 PACF", "近似 95% 带", "季节持续性"].map((header) => <th key={header} className="px-3 py-2">{header}</th>)}</tr></thead><tbody>{result.stationarity.map((entry) => <tr key={entry.indicator}><td className="px-3 py-2">{indicatorLabels[entry.indicator] ?? entry.indicator}</td><td className="metric-number px-3 py-2">{entry.persistence.acf.find((item) => item.lag === 1)?.value.toFixed(3) ?? "—"}</td><td className="metric-number px-3 py-2">{entry.persistence.seasonal_lag_12_autocorrelation?.toFixed(3) ?? "—"}</td><td className="metric-number px-3 py-2">{entry.persistence.pacf.find((item) => item.lag === 12)?.value.toFixed(3) ?? "—"}</td><td className="metric-number px-3 py-2">±{entry.persistence.approximate_significance_band_95.upper.toFixed(3)}</td><td className="px-3 py-2">{entry.persistence.seasonal_persistence_warning ? "seasonal persistence warning" : "未触发描述性警示"}</td></tr>)}</tbody></table></div><p className="mt-2 text-xs text-[var(--muted)]">ACF/PACF 与 ±1.96/√N 近似带仅作描述，不进入 formal stationarity gate；lag-12 自相关明显也不等于确认 seasonal unit root。</p></details>
            </div>
          ) : null}

          {tab === "inputData" ? (
            <div className="mt-6">
              <button type="button" onClick={() => setShowRaw((current) => !current)} className="rounded border border-[var(--line)] px-4 py-2 text-sm font-semibold">{showRaw ? actionLabels.viewTransformedData : actionLabels.viewRawData}</button>
              <div className="mt-4 grid gap-6 lg:grid-cols-3">
                {result.input_series.map((entry) => (
                  <div key={entry.indicator}>
                    <p className="text-xs font-semibold">{indicatorLabels[entry.indicator] ?? entry.indicator} · {transformationLabels[entry.transformation]}</p>
                    <div className="mt-2 max-h-[320px] overflow-y-auto border border-[var(--line)]">
                      <table className="research-data-table w-full text-left text-xs"><thead><tr>{["月份", showRaw ? "原始值" : "变换后值", "历史参考标记"].map((header) => <th key={header} className="px-2 py-2">{header}</th>)}</tr></thead>
                        <tbody>{entry.points.map((point) => (
                          <tr key={point.period}><td className="metric-number px-2 py-1">{point.period}</td><td className="metric-number px-2 py-1">{showRaw ? (point.raw_values[0] === null ? "缺失" : point.raw_values[0].toFixed(3)) : (point.value === null ? "缺失" : point.value.toFixed(4))}</td><td className="px-2 py-1">{historicalReferenceMarkers[point.period] ?? "—"}</td></tr>
                        ))}</tbody></table>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-[var(--muted)]">每条变换后观测可追溯到原始观测 ID（共 {result.data_trace.length} 条，见下载结果）。</p>
            </div>
          ) : null}

          {tab === "method" ? (
            <div className="mt-6 max-w-3xl text-sm leading-7 text-[var(--muted)]">
              <p>本模型是单国月度简化式 VAR：每个方程使用相同滞后和确定性项做 OLS 估计，滞后阶数由共同有效样本上的 {result.lag_selection.criterion.toUpperCase()} 选择，稳定性按伴随矩阵特征根判定。调整 Portmanteau 的 h=12 是主诊断，h=18/24 是较长视野敏感性门。当前未实现多元残差 LM。</p>
              <p className="mt-3">{varLabels.noStructuralNote}</p>
              <p className="mt-3">动态响应为正交化简化式 IRF（Cholesky）：结果依赖变量排序，排序见「变量顺序」。当前版本不提供置信区间。SVAR（结构识别）已登记但未运行；Local Projections 使用独立的 JK 识别冲击与门禁，不能由 Cholesky 排序自动替代。</p>
               <p className="mt-3">正式 baseline v1 与 v2 均预注册且并列保留：v1 使用 constant VAR + constant ADF；v2 使用 seasonal-control VAR + finite-sample calibrated seasonal-dummy ADF。v2 的 11 个月份虚拟变量是系统级确定性控制，主要吸收剩余 calendar/month effects，不把 NSA HICP 改称季调序列，也不重新季调已经是 SCA 的工业生产或 SA 的失业率。</p>
               <p className="mt-3">Deterministic seasonality、seasonal unit root、structural break 与 persistent stationary process 是不同概念。当前 HEGY 与 Zivot–Andrews 未激活；2020/2021/2022 标记只是 historical reference marker，不是 estimated structural break。</p>
               <p className="mt-3 font-mono text-xs">engine={result.engine_version} · dataset={result.dataset_version} · calibrated stationarity v1.44</p>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  )}</LocalizedContent>;
}
