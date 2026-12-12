"use client";

import { useEffect, useMemo, useState } from "react";
import { useScenarioParameters } from "./useScenarioParameters";
import { NotebookCollect } from "./NotebookCollect";
import { PLATFORM_BASE_URL } from "@/lib/releaseMetadata";
import { useLocale } from "@/i18n/LocaleProvider";
import { localizedRoute, localeNumber } from "@/i18n/config";
import { loadAnnualExploration, EXPLORATORY_PANEL_APPROVED, type AnnualExploration } from "@/lib/exploratoryAnnualData";
import { analyzeExploratoryPanel } from "@/lib/exploratoryPanel";
import { comparePanelLags } from "@/lib/exploratoryPanelLags";
import { DYNAMIC_PANEL_APPROVED } from "@/lib/dynamicPanelApproval";
import type { Country } from "@/types/Country";
import type { PanelSpecification } from "@/types/PanelAnalysis";
import { ScrollableTableRegion } from "./ScrollableTableRegion";
import { PanelEstimateSummary } from "./PanelEstimateSummary";

type Preset = keyof AnnualExploration["presets"];
type Language = "en" | "zh";
type Lag = 0 | 1 | 2;
type PredictorLags = Record<string, Lag>;
type Selection = { preset: Preset; spec: PanelSpecification; lags: PredictorLags };

const questions = {
  production: {
    en: "How does export specialisation vary with foreign enterprise control and value-chain participation?",
    zh: "出口专业化与外资企业控制、全球价值链参与之间有何关联？",
  },
  energy: {
    en: "How does industrial performance vary with energy import dependency?",
    zh: "工业表现与能源进口依赖之间有何关联？",
  },
};
const methods = {
  none: { en: "Pooled OLS", zh: "混合最小二乘回归" },
  country: { en: "Country fixed effects", zh: "国家固定效应" },
  country_year: { en: "Country and year fixed effects", zh: "国家与年份固定效应" },
};
const errors = {
  cluster_country: { en: "Country-clustered", zh: "按国家聚类" },
  robust: { en: "HC1 robust", zh: "HC1 稳健标准误" },
};
const reasons = {
  approval: { en: "Estimation awaits approval of this exploratory sample.", zh: "本探索样本的估计权限待批准。" },
  selection: { en: "Select countries, an outcome and at least one different explanatory variable. Check the period.", zh: "请选择国家、结果变量和至少一个不同的解释变量，并核对期间。" },
  coverage: { en: "This selection needs complete observations for at least eight countries and eight years.", zh: "所选变量的共同完整观测须覆盖至少八个国家和八个年份。" },
  rank: { en: "The selected regressors and fixed effects cannot be estimated jointly on this sample.", zh: "在这个样本上无法同时识别所选解释变量和固定效应。" },
  outcome_variation: { en: "The outcome has insufficient variation for this specification.", zh: "结果变量在该设定下缺少足够的变动。" },
  sample_size: { en: "Too few complete observations for the selected specification.", zh: "完整观测数量不足以估计所选模型。" },
};

function presetSelection(preset: Preset, data: AnnualExploration, countries: Country[]): Selection {
  const p = data.presets[preset];
  return { preset, lags: {}, spec: {
    outcome: p.outcome, explanatory_variables: p.predictors, countries: countries.map(c => c.slug),
    start_year: p.from, end_year: p.to, fixed_effects: "country_year", standard_errors: "cluster_country",
  } };
}

function selectionFromLink(query: URLSearchParams, data: AnnualExploration, countries: Country[]): Selection | null {
  const preset = query.get("panel_preset") ?? "production";
  if (preset !== "production" && preset !== "energy") return null;
  const { spec } = presetSelection(preset, data, countries);
  const variables = data.variables.map(v => v.id);
  const outcome = query.get("panel_outcome") ?? spec.outcome;
  const fe = query.get("panel_fe") ?? spec.fixed_effects;
  const se = query.get("panel_se") ?? spec.standard_errors;
  function readList(key: string, fallback: string[], allowed: string[]) {
    const raw = query.get(key);
    if (raw === null) return fallback;
    const ids = raw ? raw.split(",") : [];
    return ids.every(id => allowed.includes(id)) && new Set(ids).size === ids.length ? ids : null;
  }
  const predictors = readList("panel_x", spec.explanatory_variables, variables);
  const selected = readList("panel_countries", spec.countries, countries.map(c => c.slug));
  const from = query.get("panel_from") ?? String(spec.start_year);
  const to = query.get("panel_to") ?? String(spec.end_year);
  const years = data.rows.map(row => row.year);
  if (!variables.includes(outcome) || !predictors || predictors.includes(outcome) || !selected ||
      (fe !== "none" && fe !== "country" && fe !== "country_year") || (se !== "robust" && se !== "cluster_country") ||
      !/^\d{4}$/.test(from) || !/^\d{4}$/.test(to) || Number(from) > Number(to) ||
      Number(from) < Math.min(...years) || Number(to) > Math.max(...years)) return null;
  const lags: PredictorLags = {};
  if (query.has("panel_lags")) {
    if (query.getAll("panel_lags").length !== 1) return null;
    const entries = query.get("panel_lags")!.split(",");
    for (const entry of entries) {
      const match = /^([a-z0-9_]+):([012])$/.exec(entry);
      if (!match || !predictors.includes(match[1]) || Object.hasOwn(lags, match[1])) return null;
      lags[match[1]] = Number(match[2]) as Lag;
    }
  }
  return { preset, lags, spec: { countries: selected, explanatory_variables: predictors, outcome,
    start_year: Number(from), end_year: Number(to), fixed_effects: fe, standard_errors: se } };
}

function parametersFor(selection: Selection, requested: boolean) {
  const { preset, spec, lags } = selection;
  const query = new URLSearchParams({
    tab: "run", skill: "panel_econometrics", panel_layer: "exploratory", panel_preset: preset,
    panel_outcome: spec.outcome, panel_x: spec.explanatory_variables.join(","), panel_countries: spec.countries.join(","),
    panel_from: String(spec.start_year), panel_to: String(spec.end_year), panel_fe: spec.fixed_effects, panel_se: spec.standard_errors,
  });
  const shifted = spec.explanatory_variables.filter(id => lags[id]).map(id => id + ":" + lags[id]);
  if (shifted.length) query.set("panel_lags", shifted.join(","));
  if (requested) query.set("panel_run", "1");
  return query;
}

function toggle(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];
}

export default function ExploratoryAnnualPanel({ countries }: { countries: Country[] }) {
  const en = useLocale() === "en";
  const { query, update } = useScenarioParameters();
  const search = query.toString();
  const [data,setData] = useState<AnnualExploration | null>(null);
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    loadAnnualExploration().then(value => { if (current) setData(value); }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, []);
  const selection = useMemo(() => data && selectionFromLink(new URLSearchParams(search), data, countries), [search, data, countries]);
  if (!data) return <p role="status" aria-busy={!failed} className="my-5">{failed
    ? (en ? "The annual research observations could not be loaded." : "年度研究观测加载失败。")
    : (en ? "Loading annual research observations…" : "正在加载年度研究观测…")}</p>;
  if (!selection) return <p role="alert" className="my-5">{en ? "This link contains an unsupported selection. " : "链接包含不支持的参数。"}
    <a className="underline" href="?tab=run&skill=panel_econometrics&panel_layer=exploratory&panel_preset=production">{en ? "Open the research presets" : "打开研究预设"}</a></p>;
  function change(next: Selection, run = false) {
    // An edit starts a new specification. Estimating it updates that same history entry.
    const params = parametersFor(next, run);
    update({panel_lags: null, panel_run: null, ...Object.fromEntries(params)}, run ? "replace" : "push");
  }
  return <PanelControls data={data} countries={countries} selection={selection} requested={query.get("panel_run") === "1"} change={change} />;
}

function PanelControls({ data, countries, selection, requested, change }: {
  data: AnnualExploration; countries: Country[]; selection: Selection; requested: boolean;
  change: (selection: Selection, run?: boolean) => void;
}) {
  const locale = useLocale();
  const lang: Language = locale === "en" ? "en" : "zh";
  const en = lang === "en";
  const t = (english: string, chinese: string) => en ? english : chinese;
  const [detailCountry,setDetailCountry] = useState("");
  const { spec, preset, lags } = selection;
  const dynamic = spec.explanatory_variables.some(id => (lags[id] ?? 0) > 0);
  const approved = EXPLORATORY_PANEL_APPROVED && (!dynamic || DYNAMIC_PANEL_APPROVED);
  const analyses = useMemo(() => {
    const enabled = requested && approved;
    if (dynamic) return comparePanelLags(data.rows, spec, lags, enabled);
    return {current: analyzeExploratoryPanel(data.rows, spec, enabled), lagged: null};
  }, [dynamic, data, spec, lags, requested, approved]);
  const { sample } = analyses.current;
  const includedCountries = sample.byCountry.filter(country => country.years.length > 0);
  const fits = analyses.lagged ? [
    {label:t("Same-year predictors", "同期解释变量"), fit:analyses.current, shifted:false},
    {label:t("Selected predictor years", "设定的解释变量年份"), fit:analyses.lagged, shifted:true},
  ] : [{label:"", fit:analyses.current, shifted:false}];
  const diagnostics = (analyses.current.result ?? analyses.lagged?.result)?.diagnostics;
  const years = [...new Set(data.rows.map(row => row.year))].sort((a,b) => a-b);
  const selectedVars = [spec.outcome,...spec.explanatory_variables].map(id => data.variables.find(v => v.id === id)!);
  const fmt = (n: number) => localeNumber(n, locale, {maximumSignificantDigits:5});
  const estimates = fits.flatMap(({label, fit, shifted}) => (fit.result?.coefficients ?? []).map(estimate => {
    const v = selectedVars.find(variable => variable.id === estimate.variable)!;
    const horizon = shifted ? lags[v.id] ?? 0 : 0;
    const when = horizon === 2 ? t("Two years earlier (t − 2)", "前两年（t − 2）")
      : horizon === 1 ? t("One year earlier (t − 1)", "前一年（t − 1）") : t("Same year (t)", "同期（t）");
    const term = v.label[lang] + " (" + v.unit + ")" + (dynamic ? " · " + when : "");
    // In a mixed-lag specification a control can be contemporaneous in both fits.
    return {estimate, horizon, term, specification:label, label:dynamic && !lags[v.id] ? label + " · " + term : term};
  }));
  const params = parametersFor(selection, requested);
  const setupTitle = (language: Language) => [
    language === "en" ? "Exploratory annual panel" : "探索性年度面板",
    selectedVars[0].label[language],
    selectedVars.slice(1).map(v => v.label[language] + (lags[v.id] ? ` (t−${lags[v.id]})` : " (t)")).join(language === "en" ? ", " : "、"),
  ].join(" · ");
  const disclosures = data.disclosures.filter(entry => selectedVars.some(v => entry.variables.includes(v.id)));
  const countryName = (slug: string) => {
    const c = countries.find(item => item.slug === slug);
    return c ? (en ? c.name : c.name_zh) : slug;
  };
  function edit(changes: Partial<PanelSpecification>) {
    const next = {...spec,...changes};
    const remaining = Object.fromEntries(Object.entries(lags).filter(([id]) => next.explanatory_variables.includes(id)));
    change({ preset, spec: next, lags: remaining });
  }
  function changeLag(id: string, value: string) {
    if (!(value === "0" || value === "1" || value === "2")) return;
    change({...selection, lags: {...lags,[id]: Number(value) as Lag}});
  }
  const visibleCountry = spec.countries.includes(detailCountry) ? detailCountry : spec.countries[0];
  const detailRows = new Map(data.rows.filter(row => row.country === visibleCountry).map(row => [row.year, row]));
  const includedYears = sample.byCountry.find(country => country.country === visibleCountry)?.years ?? [];
  function flagLabel(flag?: string) {
    if (!flag) return "";
    if (flag === "first_estimate") return t("first estimate", "首次估计");
    const flags: Record<string, string> = {p:t("provisional","暂定"), e:t("estimated","估计值")};
    return [...flag].map(code => flags[code] ?? code).join(", ");
  }
  const control = "field-control mt-1 block w-full";
  const chip = "inline-flex items-center gap-2 rounded border border-[var(--line)] px-2 py-1 text-sm";
  return <section className="editorial-panel mt-6 min-w-0 p-4 sm:p-5" data-exploratory-annual-panel>
    <h2 className="text-2xl font-semibold">{t("Exploratory annual panel","探索性年度面板")}</h2>
    <p className="mt-2 text-sm" data-panel-sample-countries aria-live="polite">{t("Countries with usable observations", "有可用观测的国家")} ({includedCountries.length}): {includedCountries.map(c => countryName(c.country)).join(en ? ", " : "、") || "—"}</p>
    <p className="mt-2 text-sm leading-6">{t("Compare observed country-year associations using compatible annual series. Estimates are conditional on the selected countries, years and variables.",
      "使用口径可比的年度序列考察国家与年份间的关联。估计取决于所选国家、期间和变量。")}</p>
    <a className="mt-1 inline-block text-sm underline" href={localizedRoute("/models/?tab=run&skill=panel_econometrics", locale)}>{t("Open the validated panel sample","打开已验证的面板样本")}</a>
    <label className="mt-4 block text-sm font-semibold">{t("Research starting point","研究起点")}
      <select className={control} value={preset} onChange={event => {
        const key = event.currentTarget.value === "energy" ? "energy" : "production";
        change(presetSelection(key, data, countries));
      }}>{Object.entries(questions).map(([id,label]) => <option key={id} value={id}>{label[lang]}</option>)}</select>
    </label>
    {(spec.outcome !== data.presets[preset].outcome || spec.explanatory_variables.join() !== data.presets[preset].predictors.join()) && <p className="mt-2 text-sm">{t("Custom specification with the variables selected below.", "当前使用下方自行选择的变量设定。")}</p>}
    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label>{t("Outcome","结果变量")}<select className={control} value={spec.outcome} onChange={e => edit({outcome:e.target.value,explanatory_variables:spec.explanatory_variables.filter(id => id !== e.target.value)})}>{data.variables.map(v => <option key={v.id} value={v.id}>{v.label[lang]} ({v.unit})</option>)}</select></label>
      <label>{t("Estimator","估计方法")}<select className={control} value={spec.fixed_effects} onChange={e => edit({fixed_effects:e.target.value as PanelSpecification["fixed_effects"]})}>{Object.entries(methods).map(([id,label]) => <option key={id} value={id}>{label[lang]}</option>)}</select></label>
      <label>{t("Standard errors","标准误")}<select className={control} value={spec.standard_errors} onChange={e => edit({standard_errors:e.target.value as PanelSpecification["standard_errors"]})}>{Object.entries(errors).map(([id,label]) => <option key={id} value={id}>{label[lang]}</option>)}</select></label>
      <label>{t("First year","起始年份")}<select className={control} value={spec.start_year} onChange={e => edit({start_year:Number(e.target.value)})}>{years.map(year => <option key={year} disabled={year > spec.end_year}>{year}</option>)}</select></label>
      <label>{t("Last year","结束年份")}<select className={control} value={spec.end_year} onChange={e => edit({end_year:Number(e.target.value)})}>{years.map(year => <option key={year} disabled={year < spec.start_year}>{year}</option>)}</select></label>
    </div>
    <fieldset className="mt-4"><legend className="font-semibold">{t("Predictors","解释变量")}</legend>
      <div className="mt-1 flex flex-wrap gap-2">{data.variables.filter(v => v.id !== spec.outcome).map(v =>
        <label key={v.id} className={chip}><input type="checkbox" checked={spec.explanatory_variables.includes(v.id)} onChange={() => edit({explanatory_variables:toggle(spec.explanatory_variables,v.id)})}/>{v.label[lang]} ({v.unit})</label>)}</div>
    </fieldset>
    {spec.explanatory_variables.length > 0 && <details className="advanced-disclosure mt-3" open={dynamic || undefined} data-panel-lag-controls>
      <summary>{t("Predictor timing (calendar years)", "解释变量的观测年份")}</summary>
      <p className="mt-2 text-sm">{t("Choose each predictor’s year relative to the outcome. A lagged specification and its same-year reference use exactly the same country-years.",
        "选择各解释变量相对结果变量的观测年份。滞后设定与同期参照设定使用完全相同的国家年度样本。")}</p>
      <div className="my-2 grid gap-2 sm:grid-cols-2">{selectedVars.slice(1).map(v =>
        <label key={v.id} className="text-sm">{v.label[lang]}
          <select className={control} data-panel-lag={v.id} value={lags[v.id] ?? 0} onChange={event => changeLag(v.id,event.currentTarget.value)}>
            <option value="0">{t("Same year (t)", "同期（t）")}</option>
            <option value="1">{t("One year earlier (t − 1)", "前一年（t − 1）")}</option>
            <option value="2">{t("Two years earlier (t − 2)", "前两年（t − 2）")}</option>
          </select>
        </label>)}</div>
    </details>}
    <fieldset className="mt-4"><legend className="font-semibold">{t("Countries","国家")}</legend>
      <div className="mt-1 flex flex-wrap gap-2">{countries.map(c => <label key={c.slug} className={chip}><input type="checkbox" checked={spec.countries.includes(c.slug)} onChange={() => edit({countries:toggle(spec.countries,c.slug)})}/>{countryName(c.slug)}</label>)}</div>
    </fieldset>
    {(!spec.countries.length || !spec.explanatory_variables.length) && <p role="status" className="mt-2 text-sm">{reasons.selection[lang]}</p>}
    <h3 className="mt-5 text-lg font-semibold">{t("Estimation sample","估计样本")}</h3>
    <p aria-live="polite" className="my-2 text-sm">{t("Complete country-years","完整国家年度观测")} <strong data-complete-count>{sample.included}</strong> / {sample.expected}
      {" · "}{t("Excluded","排除")} {sample.expected - sample.included}{" · "}{t("Countries with complete data","有完整观测的国家")} {sample.byCountry.filter(c => c.years.length).length}</p>
    {dynamic && <p className="mb-2 text-sm" data-common-lag-sample>{t(
      "Years refer to the outcome. Each predictor needs an eligible value in every calendar year from its selected source year through the outcome year. Source years can precede the selected period.",
      "年份指结果变量的观测年。每个解释变量从选定来源年到结果年之间的每一日历年均须有合格观测。来源年可以早于所选期间起点。")}</p>}
    <details className="advanced-disclosure" data-panel-coverage><summary>{t("Country coverage and missing observations","各国覆盖与缺失观测")}</summary>
      <ScrollableTableRegion label={t("Complete and excluded years by country","各国纳入与排除的年份")}><table className="research-data-table w-full text-left text-sm">
        <thead><tr>{[t("Country","国家"),t("Complete years","完整年份"),t("Excluded years","排除年份")].map(s => <th scope="col" key={s}>{s}</th>)}</tr></thead>
        <tbody>{sample.byCountry.map(c => <tr key={c.country}><th scope="row">{countryName(c.country)}</th><td>{c.years.join(", ") || "—"}</td><td>{c.missingYears.join(", ") || "—"}</td></tr>)}</tbody>
      </table></ScrollableTableRegion>
      <p className="mt-2 text-sm">{t("Missing country-years by variable (counts may overlap)","各变量缺失的国家年度观测数（可能重叠）")}</p>
      <ul className="list-disc pl-5 text-sm">{selectedVars.map(v => <li key={v.id}>{v.label[lang]} · {sample.missingByVariable[v.id] ?? 0}</li>)}</ul>
    </details>
    {visibleCountry && <details className="advanced-disclosure mt-2"><summary>{t("Country-year values and source flags","各国年度数值与来源标记")}</summary>
      <label className="mt-2 block max-w-xs">{t("Inspect country","查看国家")}<select className={control} value={visibleCountry} onChange={e => setDetailCountry(e.target.value)}>
        {spec.countries.map(id => <option key={id} value={id}>{countryName(id)}</option>)}
      </select></label>
      <ScrollableTableRegion label={t("Selected annual values","选定年度数值")}><table className="research-data-table w-full min-w-[28rem] text-left text-sm">
        <thead><tr><th scope="col">{t("Year","年份")}</th>{selectedVars.map(v => <th scope="col" key={v.id}>{v.label[lang]} ({v.unit})</th>)}</tr></thead>
        <tbody>{years.filter(year => year >= spec.start_year && year <= spec.end_year).map(year => {
          const row = detailRows.get(year);
          return <tr key={year}><th scope="row">{year}{dynamic && <small className="block font-normal">
            {includedYears.includes(year) ? t("Included", "已纳入") : t("Excluded", "已排除")}</small>}</th>{selectedVars.map(v => {
            const horizon = lags[v.id] ?? 0;
            const sourceYears = Array.from({length: horizon + 1}, (_, offset) => year - offset);
            return <td key={v.id}>{sourceYears.map(sourceYear => {
              const source = sourceYear === year ? row : detailRows.get(sourceYear);
              const value = source?.values[v.id];
              const flag = flagLabel(source?.flags[v.id]);
              return <div key={sourceYear} data-source-year={sourceYear}>
                {dynamic && <small>{sourceYear}{sourceYear < year && sourceYear > year - horizon
                  ? t(" (continuity check)", "（连续性核查）") : ""} · </small>}
                {value == null ? t("No eligible observation","暂无可用观测") : localeNumber(value, locale, {maximumSignificantDigits:9})}
                {flag && <small> · {flag}</small>}
              </div>;
            })}</td>;
          })}</tr>;
        })}</tbody>
      </table></ScrollableTableRegion>
    </details>}
    <details className="advanced-disclosure mt-2"><summary>{t("Series definitions, units and sources","序列定义、单位与来源")}</summary>
      <dl className="grid gap-3 py-2">{selectedVars.map(v => <div key={v.id}>
        <dt className="font-semibold">{v.label[lang]} ({v.unit})</dt>
        <dd className="text-sm">{v.definition[lang]} <a className="underline" href={v.url}>{v.source}</a></dd>
      </div>)}</dl>
      {disclosures.map(entry => <p key={entry.variables[0]} className="mt-2 text-sm">{entry.text[lang]}{" "}
        <a className="underline" href={entry.url}>{t("Source and reuse details","来源与使用说明")}</a></p>)}
    </details>
    <div className="mt-5 flex flex-wrap items-center gap-4">
      <button type="button" className="cta-dark rounded px-4 py-2 disabled:opacity-50" onClick={() => change(selection, true)} disabled={!approved || !spec.explanatory_variables.length || !spec.countries.length}>{dynamic
        ? t("Compare associations on the common sample", "比较共同样本上的估计关联")
        : t("Estimate exploratory association","估计探索性关联")}</button>
      <a className="text-sm underline" href={"?" + params}>{t("Link to this selection","当前设定的研究链接")}</a>
      <NotebookCollect label={t("Save panel settings to notebook", "保存面板设定到研究笔记")}
        disabled={!spec.explanatory_variables.length || !spec.countries.length}
        create={() => {
          const warnings = {
            "zh-CN": ["保存的是设定。重新打开时使用当时可用的数据，估计结果可能因修订而变化。关联不代表因果。"],
            en: ["Saved settings use the data available when reopened. Revisions may change estimates. Associations do not establish causality."],
          };
          return {
            type: "workspace", title: setupTitle(lang), labels: { "zh-CN": setupTitle("zh"), en: setupTitle("en") },
            url: new URL(localizedRoute("/models/?" + params, locale), PLATFORM_BASE_URL).href,
            canonical_ids: ["panel_econometrics", ...selectedVars.map(v => v.id)], countries: spec.countries,
            periods: [String(spec.start_year), String(spec.end_year)], layer: "workspace_setup",
            comparability: "setup_only_no_combined_dataset", warnings: warnings["zh-CN"], warning_labels: warnings,
            sources: selectedVars.map(v => ({ institution: v.source.split(" · ")[0], dataset: v.source, code: v.id, url: v.url,
              normalized_unit: v.unit, layer: "exploratory_annual_panel" })),
            metadata: {filters: Object.fromEntries(params)},
          };
        }} />
    </div>
    {!approved && <p role="status" className="mt-2 text-sm">{dynamic && EXPLORATORY_PANEL_APPROVED
      ? t("Estimating lagged associations awaits approval.", "滞后关联估计权限待批准。") : reasons.approval[lang]}</p>}
    {approved && requested && fits.map(({label,fit}) => fit.reason &&
      <p role="alert" key={label} className="mt-2 text-sm">{label && label + " · "}{reasons[fit.reason][lang]}</p>)}
    {diagnostics && <section data-exploratory-result data-panel-lag-result={dynamic || undefined} className="mt-5 border-t border-[var(--line)] pt-4">
      <h3 className="text-lg font-semibold">{dynamic ? t("Same-sample timing comparison", "共同样本上的同期与滞后比较") : t("Estimated associations","估计关联")}</h3>
      <p className="mt-2 text-sm">{methods[spec.fixed_effects][lang]} · {errors[spec.standard_errors][lang]}</p>
      <PanelEstimateSummary outcome={selectedVars[0].label[lang] + " (" + selectedVars[0].unit + ")"}
        diagnostics={diagnostics} rows={estimates} format={fmt} />
      <p className="mt-2 text-sm">{t("Each coefficient is the change in the outcome associated with one unit of the explanatory variable, holding the other regressors and selected fixed effects constant. These estimates do not identify causal effects.",
        "系数表示其他解释变量和选定固定效应保持不变时，解释变量每增加一个单位对应的结果变量变动。这些关联估计无法识别因果效应。")}</p>
      <details className="advanced-disclosure mt-3" data-coefficient-details>
        <summary>{t("Full coefficient table and standard errors", "完整系数表与标准误")}</summary>
        <ScrollableTableRegion label={t("Coefficient estimates and uncertainty","系数估计与不确定性")}><table className="research-data-table w-full min-w-[36rem] text-left text-sm [&_th]:px-2 [&_td]:px-2 [&_th]:py-1 [&_td]:py-1">
          <caption className="text-left">{t("Outcome","结果变量")} · {selectedVars[0].label[lang]} ({selectedVars[0].unit})</caption>
          <thead><tr>{dynamic && <th scope="col">{t("Specification", "模型设定")}</th>}{[t("Explanatory variable","解释变量"),t("Coefficient","系数"),t("Standard error","标准误"),t("95% confidence interval","95% 置信区间")].map(s => <th key={s} scope="col">{s}</th>)}</tr></thead>
          <tbody>{estimates.map(({label,specification,term,horizon,estimate:item}) =>
            <tr key={label} data-term={item.variable} data-lag={horizon}>
              {dynamic && <td>{specification}</td>}<th scope="row">{term}</th><td>{fmt(item.coefficient)}</td><td>{fmt(item.standard_error)}</td><td>[{fmt(item.ci_95_low)}, {fmt(item.ci_95_high)}]</td></tr>
          )}</tbody></table></ScrollableTableRegion>
      </details>
      <p className="mt-3 text-sm">{spec.standard_errors === "cluster_country"
        ? t(`With ${diagnostics.clusters} country clusters, clustered intervals use Student’s t with ${diagnostics.degrees_of_freedom} degrees of freedom. Inference is imprecise with few clusters.`,`按 ${diagnostics.clusters} 个国家聚类，区间使用自由度为 ${diagnostics.degrees_of_freedom} 的 t 分布。聚类数量较少，推断精度有限。`)
        : t("HC1 intervals use a normal approximation and do not account for within-country correlation.","HC1 区间使用正态近似，未对同一国家内的相关性进行聚类调整。")}</p>
      {fits.some(({fit}) => fit.result?.diagnostics.multicollinearity_warning) && <p className="mt-1 text-sm">{t("Some explanatory variables are highly correlated. Individual coefficients may be unstable.","部分解释变量高度相关，单个系数可能不稳定。")}</p>}
    </section>}
  </section>;
}
