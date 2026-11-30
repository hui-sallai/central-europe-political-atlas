"use client";

import { useEffect, useMemo, useState } from "react";
import { fatsCellStatus, fatsEligibilityLabel, fatsIndustryLabel, fatsMeasureLabel, fatsMeasureNames, fatsReasonLabel } from "@/lib/fatsLabels";
import { localeNumber, type Locale } from "@/i18n/config";
import { useLocale } from "@/i18n/LocaleProvider";
import {
  fatsCommonYears, fatsConnect, fatsControllers, fatsIndustries, fatsObservation, fatsSource,
  fatsYears, loadFatsResearch, type FatsCell, type FatsFramework, type FatsMeasure, type FatsStore,
} from "@/lib/fatsResearch";
import type { Country } from "@/types/researchData";
import { ResearchTimeSeriesChart } from "./ResearchTimeSeriesChart";
import { ScrollableTableRegion } from "./ScrollableTableRegion";

type Reporter = Pick<Country, "slug" | "name" | "name_zh">;
type Observation = ReturnType<typeof fatsObservation>;
const groups = {
  ifats_ebs: "B-S_X_O_S94",
  ifats_fats: "B-N_S95_X_K",
};
const colors = ["#246a87", "#a6453c", "#64803c", "#8753a1", "#b06d20", "#287e71", "#b34579", "#555f9a", "#756047", "#53656b"];
const selectClass = "field-control mt-1 block w-full min-w-0";
const noYears = {published: [], strict: [], qualified: [], absolute: []};
const t = (locale: Locale, zh: string, en: string) => locale === "en" ? en : zh;
const countryName = (c: Reporter, locale: Locale) => locale === "en" ? c.name : c.name_zh;

function update(changes: Record<string, string | null>) {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  if (url.href !== location.href) {
    history.pushState(history.state, "", url);
    dispatchEvent(new PopStateEvent("popstate"));
  }
}

function sourceValue(cell: FatsCell | null, store: FatsStore, locale: Locale) {
  if (!cell) return t(locale, "此提取范围内无观测", "No observation in this extract");
  const source = fatsSource(store, cell.query);
  const variable = store.manifest.tables[source.table].indicators[cell.variable];
  const unit = variable?.concept === "enterprises" ? t(locale,"家企业","enterprises") :
    variable?.unit === "NR" ? t(locale,"人","persons") :
    variable?.unit === "MIO_EUR" || variable?.unit === "MEUR" ? t(locale,"百万欧元","million EUR") : variable?.unit;
  return <div className="min-w-0 text-xs"><span className="metric-number">{localeNumber(cell.value, locale, {maximumFractionDigits: 16})} {unit}</span>
    {" · "}{fatsCellStatus(cell, locale)}
    <a className="block break-all underline" href={source.url}>{cell.id}</a></div>;
}

function FatsSelectionView({ countries, store, search, locale }: {
  countries: Reporter[]; store: FatsStore; search: string; locale: Locale;
}) {
  const en = locale === "en";
  const index = en ? 1 : 0;
  const params = new URLSearchParams(search);
  const rawFramework = params.get("fats_framework") ?? "ifats_ebs";
  const rawMeasure = params.get("fats_measure") ?? "employment";
  const validFramework = Object.hasOwn(groups, rawFramework);
  const validMeasure = Object.hasOwn(fatsMeasureNames, rawMeasure);
  const framework: FatsFramework = validFramework ? rawFramework as FatsFramework : "ifats_ebs";
  const measure: FatsMeasure = validMeasure ? rawMeasure as FatsMeasure : "employment";
  const industry = params.get("fats_industry") ?? groups[framework];
  const controller = params.get("fats_controller") ?? "";
  const rawCountries = params.get("fats_countries")?.split(",").filter(Boolean) ?? [];
  const chosen = countries.filter(c => rawCountries.includes(c.slug));
  const validCountries = rawCountries.length === chosen.length;
  const value = params.get("fats_value") ?? "share";
  const level = value === "level";
  const scope = params.get("fats_scope") ?? (level || controller || chosen.length < 2 ? "published" : "strict");
  const yearParam = params.get("fats_year");
  const selection = {framework, measure, industry, controller: controller || undefined};
  const slugs = rawCountries;
  const industries = fatsIndustries(store, framework);
  const sourceTable = store.manifest.tables[framework === "ifats_ebs" ? "fats_activ" : "fats_g1a_08"];
  const validIndustry = industries.includes(industry);
  const controllers = validIndustry && validMeasure && validFramework && validCountries
    ? fatsControllers(store, {...selection, controller: undefined}, slugs)
    : [];
  const validController = !controller || controllers.includes(controller);
  const validScope = (scope === "published" || (!level && !controller && (scope === "strict" || scope === "qualified")));
  const valid = validCountries && validFramework && validMeasure && validIndustry && validController && validScope &&
    (level || value === "share");
  const common = valid && slugs.length ? fatsCommonYears(store, selection, slugs) : noYears;
  const available = level ? common.absolute : scope === "strict" ? common.strict : scope === "qualified" ? common.qualified : common.published;
  const reference = yearParam === null ? available.at(-1) : available.find(y => String(y) === yearParam);
  const years = fatsYears(framework);
  const histories = valid ? slugs.map(slug => ({slug, rows: years.map(year =>
    fatsObservation(store, selection, slug, year))})) : [];
  const tableForController = store.manifest.tables[framework === "ifats_ebs" ? "fats_ctrl" : "fats_g1b_08"];
  const regionNames = useMemo(() => new Intl.DisplayNames([locale], {type: "region"}), [locale]);
  function controllerName(code: string) {
    const official = tableForController.controlling_economies[code]?.label ?? sourceTable.controlling_economies[code]?.label;
    if (en) return official ?? code;
    if (code === "CN_X_HK") return "中国（不含香港）";
    if (/^[A-Z]{2}$/.test(code)) return regionNames.of(code === "UK" ? "GB" : code === "EL" ? "GR" : code) ?? official ?? code;
    return official ?? code;
  }
  const industryName = (code: string) => fatsIndustryLabel(code, sourceTable.industries[code], locale);
  const label = fatsMeasureLabel(measure, framework, locale);
  const unit = level ? measure === "employment" ? t(locale, "人", "persons") : measure === "enterprises" ? t(locale, "家企业", "enterprises") :
    t(locale, "百万欧元", "million EUR") : "%";
  const names = new Map(chosen.map(c => [c.slug, countryName(c, locale)]));
  const rowValue = (r: Observation) => level ? r.numerator?.value ?? null : r.share;
  const tierLabel = (r: Observation) => controller && r.share !== null ? t(locale,"选定控制经济体的描述性份额","Descriptive controller share") : fatsEligibilityLabel(r.eligibility,locale);
  const numbers = (v: number | null) => localeNumber(v, locale, {maximumFractionDigits: level ? 16 : 2});
  const chart = histories.map(({slug,rows}, i) => ({
    id: slug, label: names.get(slug) ?? slug, color: colors[i % colors.length],
    points: rows.map((r, j) => {
      const src = r.numerator ? fatsSource(store, r.numerator.query) : null;
      return {x:r.year, y:rowValue(r), unit, detail: industry + " · " + label,
        status: [fatsCellStatus(r.numerator, locale), level ? "" : tierLabel(r)].filter(Boolean).join(" · "),
        source: src ? "Eurostat · " + src.table : "Eurostat", sourceUrl: src?.url,
        breakBefore: j === 0 || !fatsConnect(rows[j - 1], r, level ? "level" : "share")};
    }),
  }));
  const missing = [
    !validFramework && rawFramework, !validMeasure && rawMeasure, !validIndustry && industry,
    !validController && controller, !validScope && scope, !level && value !== "share" && value,
    !validCountries && rawCountries.join(","),
  ].filter(Boolean);
  const chooseCountries = (next: string[]) => update({fats_countries:next.length ? next.join(",") : null, fats_year:null});
  const chooseSeries = (change: Record<string, string | null>) => update({...change, fats_year:null});
  const sourceQueries = [...new Set(histories.flatMap(h => h.rows.flatMap(r =>
    [r.numerator, r.denominator, r.sbs, r.populationWorld].filter((c): c is FatsCell => c !== null).map(c => c.query))))];
  return <>
    <fieldset className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"><legend className="mb-2 font-semibold">{t(locale,"报告国家","Reporting countries")}</legend>
      {countries.map(c => <label key={c.slug} className="text-sm"><input type="checkbox" checked={slugs.includes(c.slug)}
        onChange={e => chooseCountries(e.target.checked ? [...chosen.map(x=>x.slug),c.slug] : chosen.filter(x=>x.slug!==c.slug).map(x=>x.slug))}/> {countryName(c,locale)}</label>)}
    </fieldset>
    <div className="mt-2 flex gap-3 text-sm"><button type="button" className="underline" onClick={() => chooseCountries(countries.map(c=>c.slug))}>{t(locale,"选择全部国家","Select all countries")}</button>
      <button type="button" className="underline" onClick={() => chooseCountries([])}>{t(locale,"清除国家选择","Clear country selection")}</button></div>
    <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
      <label>{t(locale,"统计框架","Statistical framework")}<select className={selectClass} value={rawFramework} onChange={e => {
        const next = e.target.value as FatsFramework;
        chooseSeries({fats_framework:next, fats_industry:industry === groups[framework] ? groups[next] : industry});
      }}>{!validFramework && <option>{rawFramework}</option>}<option value="ifats_fats">2008–2020 · FATS</option><option value="ifats_ebs">2021–2024 · EBS</option></select></label>
      <label>{t(locale,"企业活动指标","Enterprise activity measure")}<select className={selectClass} value={rawMeasure}
        onChange={e=>chooseSeries({fats_measure:e.target.value})}>{!validMeasure && <option>{rawMeasure}</option>}
        {Object.entries(fatsMeasureNames).map(([k,v])=><option key={k} value={k}>{v[index]}</option>)}</select></label>
      <label>{t(locale,"行业（NACE Rev. 2）","Industry (NACE Rev. 2)")}<select className={selectClass} value={industry}
        onChange={e=>chooseSeries({fats_industry:e.target.value})}>{!validIndustry && <option>{industry}</option>}
        {industries.map(n=><option key={n} value={n}>{n} · {industryName(n)}</option>)}</select></label>
      <label>{t(locale,"最终控制经济体","Ultimate controlling economy")}<select className={selectClass} value={controller}
        onChange={e=>chooseSeries({fats_controller:e.target.value || null, fats_scope:null})}>
        <option value="">{t(locale,"全部外国控制者","All foreign controllers")}</option>
        {!validController && <option>{controller}</option>}{controllers.map(c=><option key={c} value={c}>{controllerName(c)} ({c})</option>)}</select></label>
      <label>{t(locale,"展示数值","Value displayed")}<select className={selectClass} value={value} onChange={e=>chooseSeries({fats_value:e.target.value,fats_scope:null})}>
        {!level && value!=="share" && <option>{value}</option>}<option value="share">{t(locale,"活动份额","Share of activity")}</option>
        <option value="level">{t(locale,"公布的绝对量","Published level")}</option></select></label>
      <label>{t(locale,"比较范围","Comparison scope")}<select className={selectClass} value={scope} onChange={e=>chooseSeries({fats_scope:e.target.value})}>
        {!validScope && <option>{scope}</option>}
        {!level && !controller && <><option value="strict">{t(locale,"严格可比（精确行业）","Strict comparison (exact industry)")}</option>
        <option value="qualified">{t(locale,"限定描述对照（含上级行业核对）","Qualified comparison (parent check)")}</option></>}
        <option value="published">{t(locale,"并列查看公布数据","Published histories side by side")}</option></select></label>
    </div>
    <p className="mt-3 text-sm">{level ? t(locale,"绝对量按选定控制范围显示，保留原统计单位。","Levels retain the original unit for the selected control group.") :
      controller ? t(locale,"分母是同表、同年、同一行业全部外国控制企业的该项活动。","The denominator is activity in all foreign-controlled enterprises in the same table, industry and year.") :
      t(locale,"份额为外国控制企业的该项活动除以同表、同年、同一行业全部企业的该项活动。","The share divides activity in foreign-controlled enterprises by activity in all enterprises in the same table, industry and year.")}</p>
    {industry==="C27" && <p className="text-sm">{t(locale,"C27 包括多类电气设备，不能单独识别电池制造。","C27 covers electrical equipment across multiple industries, including activities outside battery manufacturing.")}</p>}
    {industry==="C29_C30" && <p className="text-sm">{t(locale,"C29_C30 同时包括机动车和其他运输设备。","C29_C30 combines motor vehicles and other transport equipment.")}</p>}
    {missing.length>0 && <p role="alert" className="mt-4">{t(locale,"当前组合无可用序列，请修改选项","Unsupported selection. Change the selected fields")}: {missing.join(", ")}</p>}
    {!chosen.length && <p role="status" className="mt-4">{t(locale,"选择报告国家后可查看对应记录。","Select a reporting country to inspect its records.")}</p>}
    {valid && chosen.length>0 && <>
      <div className="mt-5 border-t border-[var(--line)] pt-4">
        <label className="font-semibold">{t(locale,"参考年份","Reference year")}<select className="field-control ml-2" data-fats-year value={reference ?? ""}
          disabled={!available.length} onChange={e=>update({fats_year:e.target.value})}>
          {reference === undefined && <option value="">—</option>}{available.map(y=><option key={y}>{y}</option>)}</select></label>
        <p className="mt-2 text-sm" data-fats-common-years>{available.length ? available.join(", ") :
          t(locale,"该比较范围没有共同可用年份。下方保留各国历史。","No common year for this comparison scope. Individual histories are shown below.")}</p>
        {yearParam !== null && reference === undefined && <p role="status">{t(locale,"所请求的年份在此范围内不可用","The requested year is unavailable for this scope")} ({yearParam}).</p>}
        {reference!==undefined && <ul className="mt-2 grid gap-2 text-sm sm:grid-cols-2" aria-label={t(locale,"所选年份的数值","Selected year values")}>
          {histories.map(({slug,rows}) => { const r=rows.find(item=>item.year===reference)!;
            return <li key={slug}>{names.get(slug)} · {reference} · <strong>{numbers(rowValue(r))} {unit}</strong> · {level ? fatsCellStatus(r.numerator,locale) : tierLabel(r)}</li>; })}
        </ul>}
      </div>
      {slugs.includes("poland") && <p data-fats-poland className="mt-3 border-l-2 border-[var(--accent)] pl-3 text-sm">{t(locale,
        "波兰 2008–2022 年商业经济从业人数的 FATS 总体约为 SBS 的 62%–66%。2023 年分母总体发生断点，2023–2024 年外资控制分子仍标有 d（定义不同）。",
        "Poland’s FATS business-economy employment total covered about 62–66% of SBS employment in 2008–2022. The denominator breaks in 2023. The foreign-controlled numerator retains flag d (definition differs) in 2023–2024.")}</p>}
      {slugs.includes("serbia") && <p className="mt-2 text-sm">{t(locale,"塞尔维亚的准入 FATS 始于 2021 年。","Serbia’s admitted FATS coverage starts in 2021.")}</p>}
      <section className="mt-5 min-w-0" aria-label={t(locale,"各国历史","Individual histories")}>
        {chart.some(c=>c.points.some(p=>p.y!==null)) && <ResearchTimeSeriesChart title={label+" · "+industry+" · "+frameworkTitle(framework)}
          xKind="number" xLabel={t(locale,"年份","Year")} yLabel={unit} xTickValues={years.filter((_,i)=>years.length<=8 || i%2===0)} series={chart}
          interactive periodControls={false} detailTable={false}/>}
        <p className="mt-2 text-sm text-[var(--muted)]">{t(locale,"两段统计框架分别展示。缺失、定义差异和时间序列断点会中断连线。","The 2008–2020 and 2021–2024 frameworks are charted separately. Missing observations, definition differences and source breaks interrupt historical lines.")}</p>
        <details className="mt-3"><summary className="cursor-pointer font-semibold">{t(locale,"逐年记录、分子分母与来源标记","Annual records, components and source flags")}</summary>
          <ScrollableTableRegion label={label}><table className="research-data-table w-full min-w-[740px] text-left text-sm"><caption>{label} · {industry} · {frameworkTitle(framework)}</caption>
            <thead><tr>{(en ? ["Country / year","Value","Numerator","Denominator","Population check"] : ["国家／年份","数值","分子","分母","总体核对"]).map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
            <tbody>{histories.flatMap(({slug,rows})=>rows.map(r=><tr key={slug+r.year} data-fats-row={slug+":"+r.year}>
              <th scope="row">{names.get(slug)} · {r.year}</th><td className="metric-number">{numbers(rowValue(r))} {unit}</td>
              <td>{sourceValue(r.numerator,store,locale)}</td><td>{sourceValue(r.denominator,store,locale)}</td>
              <td>{tierLabel(r)}<span className="block text-xs">{fatsReasonLabel(r.reason,locale)}</span>{r.sbs && <details><summary>SBS · {r.sbs.industry}</summary>{sourceValue(r.sbs,store,locale)}{sourceValue(r.populationWorld,store,locale)}</details>}</td>
            </tr>))}</tbody></table></ScrollableTableRegion></details>
      </section>
    </>}
    <details className="mt-4"><summary className="cursor-pointer font-semibold">{t(locale,"来源、定义与可比性","Sources, definitions and comparability")}</summary>
      <p className="mt-2 text-sm">{t(locale,"最终控制者为控制链上不再受其他机构控制、能决定企业一般政策的机构单位。FDI 的统计关系以至少 10% 表决权为门槛。","The ultimate controller is the institutional unit at the top of the control chain that can determine enterprise policy. FDI uses a separate investment relationship with a threshold of at least 10% of voting power.")}</p>
      <p className="mt-2 text-sm">{t(locale,"严格对照要求精确行业、变量、原始单位和年份一致，且无适用的定义差异标记。FATS 总量与 SBS 的 2% 容差是 Atlas 筛查惯例。只有上级行业总体可核对时，仅作限定描述。已保密的直接行业单元不能用上级行业替代。","Strict comparisons require matching exact industry, variable, original unit and year, with no applicable definition-difference flag. The 2% FATS-to-SBS tolerance is an Atlas screening convention. A parent-section check supports qualified description only. Confidential direct industry cells retain their status.")}</p>
      <p className="mt-2 text-sm">{store.manifest.disclosure[locale]}</p>
      <p className="mt-2 text-sm">{t(locale,"部分行业小计和经济体分组有重叠，分别展示。","Some industry subtotals and economy groups overlap and must be read separately.")}</p>
      <ul className="mt-2 grid gap-2 break-words text-xs">{sourceQueries.map(q => { const s=fatsSource(store,q); return <li key={q}>
        <a className="underline" href={s.url}>Eurostat · {s.table} · {s.title}</a>{" · "}<a className="underline" href={s.doiUrl}>{s.doi}</a>
        {" · "}{t(locale,"来源更新","Source update")} {s.updated} · {t(locale,"实际检索","Retrieved")} {s.retrieved}<span className="block break-all">SHA-256 · {s.sha256}</span></li>; })}</ul>
    </details>
  </>;
}

function frameworkTitle(framework: FatsFramework) {
  return framework === "ifats_ebs" ? "EBS 2021–2024" : "FATS 2008–2020";
}

export function FatsExplorer({countries,search}:{countries:Reporter[];search:string}) {
  const locale = useLocale();
  const [store,setStore] = useState<FatsStore | null>(null);
  const [failed,setFailed] = useState(false);
  const [attempt,setAttempt] = useState(0);
  useEffect(() => {
    let active=true;
    loadFatsResearch().then(data=>{ if (active) setStore(data); }).catch(()=>{ if (active) setFailed(true); });
    return ()=>{active=false;};
  },[attempt]);
  return <section className="editorial-panel mt-6 min-w-0 p-4 sm:p-6" aria-labelledby="fats-heading" data-fats-explorer>
    <h2 id="fats-heading" className="text-2xl font-semibold">{t(locale,"外资控制企业的经济活动","Economic activity of foreign-controlled enterprises")}</h2>
    <p className="mt-2 text-sm">{t(locale,"按行业和最终控制经济体研究本国企业的从业人数、增加值、营业额与企业数。","Explore employment, value added, turnover and enterprise counts by resident industry and ultimate controlling economy.")}</p>
    {store ? <FatsSelectionView countries={countries} search={search} store={store} locale={locale}/> :
      failed ? <div role="status" className="mt-3">{t(locale,"目前无法读取已核验的数据文件。","The verified data file is currently unavailable.")}{" "}
        <button type="button" className="underline" onClick={()=>{setFailed(false);setAttempt(n=>n+1);}}>{t(locale,"重试","Retry")}</button></div> :
        <p role="status" className="mt-3">{t(locale,"正在读取企业活动观测…","Loading enterprise activity observations…")}</p>}
  </section>;
}
