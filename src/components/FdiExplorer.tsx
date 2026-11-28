"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { localeNumber, type Locale } from "@/i18n/config";
import {
  fdiAttribution,
  fdiCommonYears, fdiHistory, fdiSeries, fdiSource, fdiStatusLabel, fdiUnitLabel, loadFdiStore,
  type FdiRow, type FdiSeries, type FdiStore,
} from "@/lib/fdiResearch";
import type { Country } from "@/types/Country";
import { ResearchTimeSeriesChart } from "./ResearchTimeSeriesChart";
import { ScrollableTableRegion } from "./ScrollableTableRegion";

const colors = ["#a6453c", "#246a87", "#64803c", "#8753a1", "#b06d20", "#287e71", "#b34579", "#555f9a", "#756047", "#53656b"];
const presentationNames = {
  directional: ["方向原则", "Directional principle"],
  asset_liability: ["资产／负债原则", "Asset/liability principle"],
};
const entityNames = {
  TOTAL: ["全部实体（含 SPE）", "All entities (including SPEs)"],
  NSPE: ["剔除特殊目的实体", "Excluding special purpose entities (SPEs)"],
  SPE: ["仅特殊目的实体", "Special purpose entities (SPEs) only"],
  unspecified: ["来源未单列实体范围", "Entity scope not separately specified"],
};

type CountryName = Pick<Country, "slug" | "name" | "name_zh">;
type Layer = {
  series: FdiSeries;
  byCountry: Map<string, Map<number, FdiRow>>;
  years: number[];
};

function historyLayer(store: FdiStore, series: FdiSeries, countries: CountryName[]): Layer {
  const byCountry = new Map<string, Map<number, FdiRow>>();
  const years = new Set<number>();
  for (const country of countries) {
    const rows = new Map<number, FdiRow>();
    for (const row of fdiHistory(store, series.id, country.slug)) {
      years.add(Number(row.period));
      rows.set(Number(row.period), row);
    }
    byCountry.set(country.slug, rows);
  }
  const sorted = [...years].sort((a, b) => a - b);
  const first = sorted[0];
  const last = sorted.at(-1);
  return { series, byCountry, years: last === undefined ? [] : Array.from({ length: last - first + 1 }, (_, i) => first + i) };
}

function historyStatus(row: FdiRow | undefined, locale: Locale) {
  if (!row) return locale === "en" ? "No observation in this extract" : "此提取范围内无记录";
  const label = fdiStatusLabel(row.status, locale);
  return row.obs_flag ? `${label} (${row.obs_flag})` : label;
}

function FdiValue({ row, locale }: { row?: FdiRow; locale: Locale }) {
  if (row?.value != null) return <>{localeNumber(row.value, locale, { maximumFractionDigits: 20 })}</>;
  const withheld = row?.status === "confidential" || row?.status === "not_for_publication";
  return <span title={historyStatus(row, locale)}>
    {withheld && <span aria-hidden="true" className="mr-1 inline-block h-3 w-3 rounded-sm border border-[var(--line)]"
      style={{ background: "repeating-linear-gradient(135deg, var(--map-nodata) 0 3px, var(--map-hatch) 3px 4px)" }} />}
    —
  </span>;
}

function HistorySection({ layer, store, countries, first, last, locale }: {
  layer: Layer; store: FdiStore; countries: CountryName[]; first: number; last: number; locale: Locale;
}) {
  const en = locale === "en";
  const series = layer.series;
  const source = fdiSource(store, series.queryId);
  const years = layer.years.filter(y => y >= first && y <= last);
  if (!years.length) return null;
  const label = series.label[en ? "en" : "zh"];
  const unit = fdiUnitLabel(series.unit, locale);
  const historical = series.framework === "BPM5/BD3";
  const countryName = (c: CountryName) => en ? c.name : c.name_zh;
  const chart = countries.map((country, index) => ({
    id: country.slug, label: countryName(country), color: colors[index % colors.length], dash: historical ? "5 4" : undefined,
    points: years.map(year => {
      const row = layer.byCountry.get(country.slug)?.get(year);
      return { x: year, y: row?.value ?? null, unit, source: `Eurostat · ${source.table}`, sourceUrl: source.url,
        detail: label, status: historyStatus(row, locale), breakBefore: row?.obs_flag?.includes("b") };
    }),
  }));
  const title = `${label} · ${series.framework}`;
  return <section className={`mt-6 min-w-0 border-t pt-4 ${historical ? "border-dashed border-[var(--muted)]" : "border-[var(--line)]"}`} data-fdi-history={series.id}>
    <h3 className="text-lg font-semibold">{historical && (en ? "Historical reference · " : "历史参考 · ")}{title}</h3>
    <p className="mb-3 text-sm text-[var(--muted)]">{years[0]}–{years.at(-1)} · {unit} · {presentationNames[series.presentation][en ? 1 : 0]} · {entityNames[series.entity ?? "unspecified"][en ? 1 : 0]} · <a className="underline" href={source.url}>Eurostat · {source.table}</a></p>
    {chart.some(c => c.points.some(p => p.y !== null))
      ? <ResearchTimeSeriesChart key={series.id} title={title} series={chart} interactive detailTable={false} periodControls={false}
          xKind="number" xLabel={en ? "Year" : "年份"} yLabel={unit} xTickValues={years.filter((_, i) => years.length < 9 || i % Math.ceil(years.length / 8) === 0 || i === years.length - 1)} />
      : <p role="status">{en ? "The selected countries have no published values for this series and period." : "所选国家在此序列与期间没有公布数值。"}</p>}
    <details className="mt-3">
      <summary className="cursor-pointer font-semibold">{en ? "Annual observations, gaps and source flags" : "逐年观测、缺口与来源标记"}</summary>
      <ScrollableTableRegion label={title}>
        <table className="research-data-table w-full min-w-[540px] text-left text-sm"><caption>{title} · {unit}</caption>
          <thead><tr>{(en ? ["Country", "Year", "Value", "Source status", "Source"] : ["国家", "年份", "数值", "来源状态", "来源"]).map(c => <th key={c} scope="col" className="p-2">{c}</th>)}</tr></thead>
          <tbody>{countries.flatMap(country => years.map(year => {
            const row = layer.byCountry.get(country.slug)?.get(year);
            return <tr key={`${country.slug}:${year}`} data-fdi-row={`${country.slug}:${year}`}>
              <th scope="row" className="p-2">{countryName(country)}</th><td>{year}</td>
              <td className="metric-number"><FdiValue row={row} locale={locale}/></td>
              <td>{historyStatus(row, locale)}</td><td><a className="underline" href={source.url}>Eurostat · {source.table}</a></td>
            </tr>;
          }))}</tbody>
        </table>
      </ScrollableTableRegion>
    </details>
  </section>;
}

export function FdiExplorer({ countries }: { countries: CountryName[] }) {
  const locale = useLocale();
  const en = locale === "en";
  const language = en ? "en" : "zh";
  const labelIndex = en ? 1 : 0;
  const [search, setSearch] = useState("");
  const [store, setStore] = useState<FdiStore | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const restore = () => setSearch(location.search);
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  useEffect(() => {
    let current = true;
    loadFdiStore().then(result => { if (current) setStore(result); }).catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [attempt]);

  const params = new URLSearchParams(search);
  const seriesId = params.get("fdi_series") ?? "fdi_inward_position";
  const rawCountries = (params.get("fdi_countries") ?? "").split(",").filter(Boolean);
  const selected = countries.filter(c => rawCountries.includes(c.slug));
  const validCountries = rawCountries.length === selected.length;
  const presentation = params.get("fdi_presentation") ?? "";
  const entity = params.get("fdi_entity") ?? "";
  const options = fdiSeries.filter(s => (!presentation || s.presentation === presentation) && (!entity || (s.entity ?? "unspecified") === entity));
  const series = options.find(s => s.id === seriesId);
  const historical = series?.referenceId ? fdiSeries.find(s => s.id === series.referenceId) : undefined;
  const layers = store && series
    ? (historical ? [historical, series] : [series]).map(s => historyLayer(store, s, countries))
    : [];
  const currentLayer = layers.at(-1);
  const years = layers.flatMap(layer => layer.years);
  const from = params.get("fdi_from") ?? "";
  const to = params.get("fdi_to") ?? "";
  const first = from ? Number(from) : (years[0] ?? 0);
  const last = to ? Number(to) : (years.at(-1) ?? 0);
  const validPeriod = (!from || /^\d{4}$/.test(from)) && (!to || /^\d{4}$/.test(to)) && first <= last;
  const common = store && series && validCountries && validPeriod && selected.length
    ? fdiCommonYears(store, series.id, selected.map(c => c.slug)).filter(y => y >= first && y <= last) : [];
  const requestedYear = params.get("fdi_year");
  const reference = requestedYear === null ? common.at(-1) : common.find(y => String(y) === requestedYear);
  const source = store && series ? fdiSource(store, series.queryId) : null;

  function update(changes: Record<string, string | null>) {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    window.history.replaceState(window.history.state, "", url);
    setSearch(url.search);
  }

  function filterCatalogue(key: "fdi_presentation" | "fdi_entity", value: string) {
    const newPresentation = key === "fdi_presentation" ? value : presentation;
    const newEntity = key === "fdi_entity" ? value : entity;
    const keepSeries = series && (!newPresentation || series.presentation === newPresentation) && (!newEntity || (series.entity ?? "unspecified") === newEntity);
    update({ [key]: value || null, fdi_series: keepSeries ? series.id : "", fdi_year: null });
  }

  function chooseCountries(slugs: string[]) {
    update({ fdi_countries: slugs.join(",") || null, fdi_year: null });
  }

  const inputClass = "field-control mt-1 block w-full";
  return <section className="editorial-panel mt-6 min-w-0 p-4 sm:p-6" data-fdi-explorer aria-labelledby="fdi-heading">
    <h2 id="fdi-heading" className="text-2xl font-semibold">{en ? "Foreign direct investment" : "外国直接投资"}</h2>
    <p className="mt-2 text-sm">{en ? "Compare annual investment flows, positions and published GDP ratios across reporting economies." : "按报告经济体比较年度直接投资流量、存量及 Eurostat 公布的占 GDP 比例。"}</p>
    <fieldset className="my-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      <legend className="mb-2 font-semibold">{en ? "Reporting countries" : "报告国家"}</legend>
      {countries.map(country => <label key={country.slug} className="text-sm"><input type="checkbox" checked={selected.includes(country)}
        onChange={e => chooseCountries(e.target.checked ? [...selected.map(c => c.slug), country.slug] : selected.filter(c => c !== country).map(c => c.slug))}/> {en ? country.name : country.name_zh}</label>)}
    </fieldset>
    <div className="mb-4 flex flex-wrap gap-4 text-sm">
      <button type="button" className="underline" onClick={() => chooseCountries(countries.map(c => c.slug))}>{en ? "Select all countries" : "选择全部国家"}</button>
      <button type="button" className="underline" onClick={() => chooseCountries([])}>{en ? "Clear country selection" : "清除国家选择"}</button>
    </div>
    {!validCountries && <p role="alert">{en ? "The link contains duplicate or unknown countries. Review the selection." : "链接含重复或未知国家，请重新选择。"}</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label>{en ? "Statistical presentation" : "统计口径"}<select className={inputClass} aria-label={en ? "Statistical presentation" : "统计口径"} value={presentation} onChange={e => filterCatalogue("fdi_presentation", e.target.value)}>
        <option value="">{en ? "All presentations" : "全部口径"}</option>
        {Object.entries(presentationNames).map(([key, labels]) => <option key={key} value={key}>{labels[labelIndex]}</option>)}
      </select></label>
      <label>{en ? "Entity coverage" : "实体范围"}<select className={inputClass} aria-label={en ? "Entity coverage" : "实体范围"} value={entity} onChange={e => filterCatalogue("fdi_entity", e.target.value)}>
        <option value="">{en ? "All scopes" : "全部范围"}</option>
        {Object.entries(entityNames).map(([key, labels]) => <option key={key} value={key}>{labels[labelIndex]}</option>)}
      </select></label>
      <label className="sm:col-span-2">{en ? "FDI series" : "FDI 序列"}<select className={inputClass} aria-label={en ? "FDI series" : "FDI 序列"} value={series?.id ?? ""} onChange={e => update({ fdi_series: e.target.value, fdi_year: null })}>
        <option value="">{en ? "Choose a series" : "选择序列"}</option>{options.map(s => <option key={s.id} value={s.id}>{s.label[language]} · {s.framework}</option>)}
      </select></label>
      {([["fdi_from", from, en ? "From year" : "起始年份"], ["fdi_to", to, en ? "To year" : "结束年份"]] as const).map(([key, value, label]) => <label key={key}>{label}
        <select className={inputClass} aria-label={label} value={value} onChange={e => update({ [key]: e.target.value || null, fdi_year: null })}>
          <option value="">{en ? "Unrestricted" : "不限"}</option>
          {value && !years.includes(Number(value)) && <option value={value}>{value}</option>}
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select></label>)}
    </div>
    {!series && <p className="mt-3" role="status">{seriesId
      ? (en ? "This series is unavailable for these filters. Choose a listed series." : "此序列不在当前筛选范围内。请选择已列出的序列。")
      : (en ? "Choose a series matching the selected presentation and entity coverage." : "请选择符合当前统计口径和实体范围的序列。")}</p>}
    {series && <p className="mt-3 text-sm">{series.label[language]} · {presentationNames[series.presentation][labelIndex]} · {entityNames[series.entity ?? "unspecified"][labelIndex]} · {fdiUnitLabel(series.unit, locale)}
      {series.indicator && (en ? " · Ratio published by Eurostat" : " · Eurostat 公布的比率")}
      {source && <> · <a href={source.url} className="underline">Eurostat · {source.table}</a> · {en ? "Retrieved" : "提取日期"} {source.retrieved.slice(0,10)}</>}
    </p>}
    {series?.id === "fdi_dire_liabilities_flow" && <p className="mt-2 text-sm">{en ? "This series measures net incurrence of liabilities by resident direct-investment enterprises. The annual core series preserves its own retrieval vintage." : "此序列衡量居民直接投资企业的负债净发生额。年度核心数据保留各自采集时的版本。"}</p>}
    {error ? <p role="alert" className="mt-4">{en ? "The FDI observations could not be loaded." : "FDI 观测加载失败。"} <button type="button" className="underline" onClick={() => { setError(false); setAttempt(n => n + 1); }}>{en ? "Retry" : "重试"}</button></p>
      : !store && <p role="status">{en ? "Loading FDI observations…" : "正在读取 FDI 观测…"}</p>}
    {!selected.length && <p className="mt-4">{en ? "Choose one country for its history or several to find their common published years." : "选择一个国家查看完整历史，或选择多个国家查看共同公布年份。"}</p>}
    {!validPeriod && <p role="alert">{en ? "Choose a valid range. The end year must be at least the start year." : "请选择有效期间，结束年份应不早于起始年份。"}</p>}
    {series && source && store && currentLayer && selected.length > 0 && validCountries && validPeriod && <>
      <div className="mt-5 border-y border-[var(--line)] py-4">
        <label className="font-semibold">{en ? "Published comparison year" : "可比较的公布年份"}
          <select data-fdi-reference-year className="field-control ml-2" value={reference ?? ""} disabled={!common.length}
            onChange={e => update({ fdi_year: e.target.value })}>
            {reference === undefined && <option value="">—</option>}
            {common.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        {common.length ? <p className="mt-2 text-sm" data-fdi-common-years>{en ? "Published for every selected country" : "所选国家均已公布"} · {common.join(", ")}</p>
          : <p className="mt-2 text-sm" data-fdi-common-years>{en ? "No common published year for this exact series and selection. Individual country histories and gaps are shown below." : "在所选期间，此序列没有所有所选国家均已公布的年份。下方保留各国观测与缺口。"}</p>}
        {requestedYear && reference === undefined && <p role="status">{en ? "The requested year is unavailable for this comparison." : "请求的年份在此比较中不可用。"} ({requestedYear})</p>}
        {reference !== undefined && <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label={en ? "Comparison values" : "对照数值"}>
          {selected.map(c => { const row = currentLayer.byCountry.get(c.slug)?.get(reference); return <li key={c.slug}>{en ? c.name : c.name_zh} · {reference} · <strong><FdiValue row={row} locale={locale}/></strong> {fdiUnitLabel(series.unit, locale)} · {historyStatus(row, locale)}</li>; })}
        </ul>}
      </div>
      {layers.some(l => l.series.framework === "BPM5/BD3" && l.years.some(y => y >= first && y <= last)) &&
        <p className="mt-4 border-l-2 border-[var(--accent)] pl-3 text-sm" data-fdi-framework-break>{en
          ? "Methodology break in 2013. The 2008–2012 BPM5/BD3 reference and the BPM6/BD4 series use different frameworks and are charted separately."
          : "2013 年前后采用不同方法（BPM5/BD3 与 BPM6/BD4），不能连成一条序列。2008–2012 年历史参考单独绘制。"}</p>}
      {layers.map(l => <HistorySection key={l.series.id} layer={l} store={store} countries={selected} first={first} last={last} locale={locale}/>)}
      {!years.some(y => y >= first && y <= last) && <p className="mt-4">{en ? "No admitted record for this series in the requested period." : "所选时期内无此序列的准入记录。"}</p>}
    </>}
    {store && <p className="mt-3 text-xs text-[var(--muted)]" data-fdi-attribution>{fdiAttribution(store, locale)}</p>}
  </section>;
}
