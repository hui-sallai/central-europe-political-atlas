"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale } from "@/i18n/LocaleProvider";
import { localizedRoute, localeNumber } from "@/i18n/config";
import { loadAnnualExploration, EXPLORATORY_PANEL_APPROVED, type AnnualExploration } from "@/lib/exploratoryAnnualData";
import { analyzeExploratoryPanel } from "@/lib/exploratoryPanel";
import type { Country } from "@/types/Country";
import type { PanelSpecification } from "@/types/PanelAnalysis";
import { ScrollableTableRegion } from "./ScrollableTableRegion";

type Preset = keyof AnnualExploration["presets"];
type Language = "en" | "zh";
type Selection = { preset: Preset; spec: PanelSpecification };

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
  return { preset, spec: {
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
  return { preset, spec: { countries: selected, explanatory_variables: predictors, outcome,
    start_year: Number(from), end_year: Number(to), fixed_effects: fe, standard_errors: se } };
}

function linkFor(selection: Selection) {
  const { preset, spec } = selection;
  return "?" + new URLSearchParams({
    tab: "run", skill: "panel_econometrics", panel_layer: "exploratory", panel_preset: preset,
    panel_outcome: spec.outcome, panel_x: spec.explanatory_variables.join(","), panel_countries: spec.countries.join(","),
    panel_from: String(spec.start_year), panel_to: String(spec.end_year), panel_fe: spec.fixed_effects, panel_se: spec.standard_errors,
  });
}

function toggle(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];
}

export default function ExploratoryAnnualPanel({ countries }: { countries: Country[] }) {
  const en = useLocale() === "en";
  const query = useSearchParams();
  const [data,setData] = useState<AnnualExploration | null>(null);
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    loadAnnualExploration().then(value => { if (current) setData(value); }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, []);
  if (!data) return <p role="status" className="my-5">{failed
    ? (en ? "The annual research observations could not be loaded." : "年度研究观测加载失败。")
    : (en ? "Loading annual research observations…" : "正在加载年度研究观测…")}</p>;
  const initial = selectionFromLink(new URLSearchParams(query.toString()), data, countries);
  if (!initial) return <p role="alert" className="my-5">{en ? "This link contains an unsupported selection. " : "链接包含不支持的参数。"}
    <a className="underline" href="?tab=run&skill=panel_econometrics&panel_layer=exploratory&panel_preset=production">{en ? "Open the research presets" : "打开研究预设"}</a></p>;
  return <PanelControls key={query.toString()} data={data} countries={countries} initial={initial} />;
}

function PanelControls({ data, countries, initial }: { data: AnnualExploration; countries: Country[]; initial: Selection }) {
  const locale = useLocale();
  const lang: Language = locale === "en" ? "en" : "zh";
  const en = lang === "en";
  const t = (english: string, chinese: string) => en ? english : chinese;
  const [selection,setSelection] = useState(initial);
  const [requested,setRequested] = useState(false);
  const [detailCountry,setDetailCountry] = useState("");
  const { spec, preset } = selection;
  const analysis = useMemo(() => analyzeExploratoryPanel(data.rows, spec, requested && EXPLORATORY_PANEL_APPROVED), [data, spec, requested]);
  const { sample, result, reason } = analysis;
  const years = [...new Set(data.rows.map(row => row.year))].sort((a,b) => a-b);
  const selectedVars = [spec.outcome,...spec.explanatory_variables].map(id => data.variables.find(v => v.id === id)!);
  const disclosures = data.disclosures.filter(entry => selectedVars.some(v => entry.variables.includes(v.id)));
  const countryName = (slug: string) => {
    const c = countries.find(item => item.slug === slug);
    return c ? (en ? c.name : c.name_zh) : slug;
  };
  function edit(changes: Partial<PanelSpecification>) {
    setRequested(false);
    setSelection({ preset, spec: {...spec,...changes} });
  }
  const visibleCountry = spec.countries.includes(detailCountry) ? detailCountry : spec.countries[0];
  const detailRows = data.rows.filter(row => row.country === visibleCountry);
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
    <p className="mt-2 text-sm leading-6">{t("Compare observed country-year associations using compatible annual series. Estimates are conditional on the selected countries, years and variables.",
      "使用口径可比的年度序列考察国家与年份间的关联。估计取决于所选国家、期间和变量。")}</p>
    <a className="mt-1 inline-block text-sm underline" href={localizedRoute("/models/?tab=run&skill=panel_econometrics", locale)}>{t("Open the validated panel sample","打开已验证的面板样本")}</a>
    <label className="mt-4 block text-sm font-semibold">{t("Research starting point","研究起点")}
      <select className={control} value={preset} onChange={event => {
        const key = event.currentTarget.value === "energy" ? "energy" : "production";
        setRequested(false);
        setSelection(presetSelection(key, data, countries));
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
    <fieldset className="mt-4"><legend className="font-semibold">{t("Countries","国家")}</legend>
      <div className="mt-1 flex flex-wrap gap-2">{countries.map(c => <label key={c.slug} className={chip}><input type="checkbox" checked={spec.countries.includes(c.slug)} onChange={() => edit({countries:toggle(spec.countries,c.slug)})}/>{countryName(c.slug)}</label>)}</div>
    </fieldset>
    {(!spec.countries.length || !spec.explanatory_variables.length) && <p role="status" className="mt-2 text-sm">{reasons.selection[lang]}</p>}
    <h3 className="mt-5 text-lg font-semibold">{t("Estimation sample","估计样本")}</h3>
    <p aria-live="polite" className="my-2 text-sm">{t("Complete country-years","完整国家年度观测")} <strong data-complete-count>{sample.included}</strong> / {sample.expected}
      {" · "}{t("Excluded","排除")} {sample.expected - sample.included}{" · "}{t("Countries with complete data","有完整观测的国家")} {sample.byCountry.filter(c => c.years.length).length}</p>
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
          const row = detailRows.find(item => item.year === year);
          return <tr key={year}><th scope="row">{year}</th>{selectedVars.map(v => {
            const value = row?.values[v.id];
            const flag = flagLabel(row?.flags[v.id]);
            return <td key={v.id}>{value == null ? t("No eligible observation","暂无可用观测") : localeNumber(value, locale, {maximumSignificantDigits:9})}{flag && <small className="block">{flag}</small>}</td>;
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
      <button type="button" className="cta-dark rounded px-4 py-2 disabled:opacity-50" onClick={() => setRequested(true)} disabled={!EXPLORATORY_PANEL_APPROVED || !spec.explanatory_variables.length || !spec.countries.length}>{t("Estimate exploratory association","估计探索性关联")}</button>
      <a className="text-sm underline" href={linkFor(selection)}>{t("Link to this selection","当前设定的研究链接")}</a>
    </div>
    {!EXPLORATORY_PANEL_APPROVED ? <p role="status" className="mt-2 text-sm">{reasons.approval[lang]}</p> :
      requested && reason ? <p role="alert" className="mt-2 text-sm">{reasons[reason][lang]}</p> : null}
    {result && <section data-exploratory-result className="mt-5 border-t border-[var(--line)] pt-4">
      <h3 className="text-lg font-semibold">{t("Estimated associations","估计关联")}</h3>
      <p className="mt-2 text-sm">{methods[spec.fixed_effects][lang]} · {errors[spec.standard_errors][lang]} · N = {result.diagnostics.observations} · {result.diagnostics.year_coverage}</p>
      <p className="mt-2 text-sm">{t("Each coefficient is the change in the outcome associated with one unit of the explanatory variable, holding the other regressors and selected fixed effects constant. These estimates do not identify causal effects.",
        "系数表示其他解释变量和选定固定效应保持不变时，解释变量每增加一个单位对应的结果变量变动。这些关联估计无法识别因果效应。")}</p>
      <ScrollableTableRegion label={t("Coefficient estimates and uncertainty","系数估计与不确定性")}><table className="research-data-table w-full min-w-[36rem] text-left text-sm">
        <caption className="text-left">{t("Outcome","结果变量")} · {selectedVars[0].label[lang]} ({selectedVars[0].unit})</caption>
        <thead><tr>{[t("Explanatory variable","解释变量"),t("Coefficient","系数"),t("Standard error","标准误"),t("95% confidence interval","95% 置信区间")].map(s => <th key={s} scope="col">{s}</th>)}</tr></thead>
        <tbody>{result.coefficients.map(item => {
          const v = selectedVars.find(variable => variable.id === item.variable)!;
          const fmt = (n: number) => localeNumber(n, locale, {maximumSignificantDigits:5});
          return <tr key={v.id}><th scope="row">{v.label[lang]} ({v.unit})</th><td>{fmt(item.coefficient)}</td><td>{fmt(item.standard_error)}</td><td>[{fmt(item.ci_95_low)}, {fmt(item.ci_95_high)}]</td></tr>;
        })}</tbody></table></ScrollableTableRegion>
      <p className="mt-3 text-sm">{spec.standard_errors === "cluster_country"
        ? t(`With ${result.diagnostics.clusters} country clusters, clustered intervals use Student’s t with ${result.diagnostics.degrees_of_freedom} degrees of freedom. Inference is imprecise with few clusters.`,`按 ${result.diagnostics.clusters} 个国家聚类，区间使用自由度为 ${result.diagnostics.degrees_of_freedom} 的 t 分布。聚类数量较少，推断精度有限。`)
        : t("HC1 intervals use a normal approximation and do not account for within-country correlation.","HC1 区间使用正态近似，未对同一国家内的相关性进行聚类调整。")}</p>
      {result.diagnostics.multicollinearity_warning && <p className="mt-1 text-sm">{t("Some explanatory variables are highly correlated. Individual coefficients may be unstable.","部分解释变量高度相关，单个系数可能不稳定。")}</p>}
    </section>}
  </section>;
}
