"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { localeNumber } from "@/i18n/config";
import {
  fdiAttribution,
  fdiBreakdown, fdiBreakdownLabel, fdiExplorerHref, fdiHistory, fdiSource,
  fdiStatusLabel, fdiUnitLabel, loadFdiStore, type FdiRow, type FdiStore,
} from "@/lib/fdiResearch";

type CountryProps = { country: string; locale: Locale };
type LoadedProps = CountryProps & { store: FdiStore };
type Direction = "inward" | "outward";
type Breakdown = "immediate" | "ultimate" | "activity";
const directions: readonly Direction[] = ["inward", "outward"];
const headingClass = "text-base font-semibold";
const cellClass = "py-2 pr-3 text-left align-top";
const rowClass = "border-t border-[var(--line)]";
const muted = "text-xs text-[var(--muted)]";
const language = (locale: Locale, zh: string, en: string) => locale === "en" ? en : zh;

function directionLabel(direction: Direction, locale: Locale) {
  return direction === "inward" ? language(locale, "对内", "Inward") : language(locale, "对外", "Outward");
}

// Prefer a year with a published value in every series. If none exists, each cell
// keeps its own latest published year (or most recent recorded withholding status).
function comparableFigures(store: FdiStore, country: string, seriesIds: string[]) {
  const histories = seriesIds.map(id => fdiHistory(store, id, country));
  const publishedYears = histories.map(rows => new Set(rows.filter(r => r.value !== null).map(r => r.period)));
  const year = histories[0]?.map(r => r.period).filter(y => publishedYears.every(years => years.has(y))).at(-1);
  const figures = histories.map(rows => year
    ? rows.find(row => row.period === year)
    : rows.filter(row => row.value !== null).at(-1) ?? rows.at(-1));
  return { year, figures };
}

function sourceLink(store: FdiStore, row: FdiRow) {
  const source = fdiSource(store, row.query_id);
  return <a href={source.url} className="underline">Eurostat · {source.table}</a>;
}

function sourceStatus(row: FdiRow, locale: Locale) {
  return fdiStatusLabel(row.status, locale) + (row.obs_flag ? ' (' + row.obs_flag + ')' : '');
}

function selectionNote(year: string | undefined, locale: Locale) {
  return year
    ? language(locale, "最近共同公布年份", "Latest common published year") + " · " + year
    : language(locale, "各项无共同公布年份。下表逐项标出实际年份。", "No shared published year. Each figure shows its own reference year.");
}

function Figure({ row, seriesId, country, store, locale }: LoadedProps & { row?: FdiRow; seriesId: string }) {
  const year = row ? Number(row.period) : undefined;
  const href = fdiExplorerHref(locale, [country], seriesId, year, year);
  if (!row) return <a className="underline" href={href}>{language(locale, "该序列未收录观测", "No recorded observation")}</a>;
  const value = row.value === null ? "—" : localeNumber(row.value, locale, { maximumFractionDigits: 12 });
  return <div>
    <a className="underline tabular-nums" href={href} title={language(locale, "在数据浏览器查看该序列", "View this series in Data Explorer")}>
      {row.unit === "PC_GDP" ? value + language(locale, "%（占 GDP）", "% of GDP") : value + " " + fdiUnitLabel(row.unit, locale)}
    </a>
    <div className={muted}>{row.period} · {sourceStatus(row, locale)}</div>
    <div className={muted}>{sourceLink(store, row)}</div>
  </div>;
}

function PositionRatios(props: LoadedProps) {
  const { country, locale, store } = props;
  const [excludeSpe, setExcludeSpe] = useState(country === "austria" || country === "hungary");
  const coverage = excludeSpe ? ["", "_nspe"] : [""];
  const { year, figures } = comparableFigures(store, country, directions.flatMap(direction =>
    coverage.map(suffix => "fdi_" + direction + "_position_pct_gdp" + suffix)));
  const t = (zh: string, en: string) => language(locale, zh, en);
  return <div className="mt-4">
    <h3 className={headingClass}>{t("对内与对外投资头寸占 GDP 的多少？", "How large are inward and outward positions relative to GDP?")}</h3>
    <p className="mt-1 text-sm">{t("Eurostat 公布的方向性年末头寸。两种比率的分母均为报告国当年 GDP；特殊目的实体（SPE）的处理仅改变分子。", "Eurostat’s published directional year-end positions. Both ratios use the reporting country’s annual GDP. Excluding special-purpose entities (SPEs) changes the numerator.")}</p>
    <label className="mt-3 inline-flex items-center gap-2 text-sm">
      <input type="checkbox" checked={excludeSpe} onChange={e => setExcludeSpe(e.target.checked)} />
      {t("同时显示剔除 SPE 的头寸", "Include the published positions excluding SPEs")}
    </label>
    <table className="mt-2 w-full text-sm">
      <caption className="pb-2 text-left">{selectionNote(year, locale)}</caption>
      <thead><tr>
        <th scope="col" className={cellClass}>{t("方向", "Direction")}</th>
        <th scope="col" className={cellClass}>{t("全部实体头寸 / GDP", "All entities’ position / GDP")}</th>
        {excludeSpe && <th scope="col" className={cellClass}>{t("剔除 SPE 的头寸 / GDP", "Position excluding SPEs / GDP")}</th>}
      </tr></thead>
      <tbody>{directions.map((direction, i) => <tr key={direction} className={rowClass}>
        <th scope="row" className={cellClass}>{directionLabel(direction, locale)}</th>
        {coverage.map((suffix, j) => <td key={suffix} className={cellClass}>
          <Figure {...props} seriesId={"fdi_" + direction + "_position_pct_gdp" + suffix} row={figures[i * coverage.length + j]} />
        </td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

const components = {
  position: [
    ["position_equity", "股权", "Equity"],
    ["position_debt", "债务工具", "Debt instruments"],
  ],
  flow: [
    ["flow_equity_ex_re", "不含再投资收益的股权", "Equity excluding reinvested earnings"],
    ["flow_reinvested_earnings", "再投资收益", "Reinvested earnings"],
    ["flow_debt", "债务工具", "Debt instruments"],
  ],
} as const;

function InstrumentComposition(props: LoadedProps) {
  const { store, country, locale } = props;
  const t = (zh: string, en: string) => language(locale, zh, en);
  const [direction, setDirection] = useState<Direction>("inward");
  return <details className="mt-4 border-t border-[var(--line)] pt-3">
    <summary className={headingClass + " cursor-pointer"}>{t("股权、债务与再投资收益", "Equity, debt and reinvested earnings")}</summary>
    <p className="mt-2 text-sm">{t("方向性统计，全部实体、全球伙伴。头寸按年末计量，再投资收益是当年留存并归属于直接投资者的收益，在资金流量中单列。", "Directional statistics for all entities and partners worldwide. Positions measure year-end holdings. Annual flows identify reinvested earnings, the share of retained earnings attributable to direct investors.")}</p>
    <label className="mt-2 block max-w-xs text-sm">{t("投资方向", "Investment direction")}
      <select className="field-control mt-1" value={direction} onChange={e => setDirection(e.target.value === "outward" ? "outward" : "inward")}>
        {directions.map(d => <option value={d} key={d}>{directionLabel(d, locale)}</option>)}
      </select>
    </label>
    <div className="mt-3 grid gap-4 md:grid-cols-2">
      {(["position", "flow"] as const).map(measure => {
        const parts = components[measure];
        const ids = parts.map(([key]) => "fdi_" + direction + "_" + key);
        const { year, figures } = comparableFigures(store, country, ids);
        return <table className="w-full text-sm" key={measure}>
          <caption className="pb-2 text-left font-medium">
            {measure === "position" ? t("年末头寸", "Year-end positions") : t("年度流量", "Annual flows")}
            <span className={"block font-normal " + muted}>{selectionNote(year, locale)}</span>
          </caption>
          <thead><tr><th className={cellClass} scope="col">{t("工具", "Instrument")}</th><th className={cellClass} scope="col">{t("观测值", "Observation")}</th></tr></thead>
          <tbody>{parts.map(([key, zh, en], i) => <tr key={key} className={rowClass}>
            <th scope="row" className={cellClass + " font-normal"}>{t(zh, en)}</th>
            <td className={cellClass}><Figure {...props} seriesId={ids[i]} row={figures[i]} /></td>
          </tr>)}</tbody>
        </table>;
      })}
    </div>
  </details>;
}

const breakdownOptions = {
  immediate: ["直接对手方经济体", "Immediate counterpart economy"],
  ultimate: ["最终投资经济体", "Ultimate investing economy"],
  activity: ["居民企业所属行业（NACE Rev. 2）", "Resident enterprise activity (NACE Rev. 2)"],
} as const;

function GeographicAndIndustryDetail({ store, country, locale }: LoadedProps) {
  const t = (zh: string, en: string) => language(locale, zh, en);
  const [kind, setKind] = useState<Breakdown>("immediate");
  const [selectedYear, setSelectedYear] = useState("");
  const rows = useMemo(() => fdiBreakdown(store, country, "inward", kind, "position"), [store, country, kind]);
  const years = [...new Set(rows.map(r => r.period))].sort().reverse();
  const publishedYears = [...new Set(rows.filter(r => r.value !== null).map(r => r.period))].sort();
  const year = years.includes(selectedYear) ? selectedYear : publishedYears.at(-1) ?? years[0];
  const chosen = rows.filter(r => r.period === year);
  return <details className="mt-4 border-t border-[var(--line)] pt-3">
    <summary className={headingClass + " cursor-pointer"}>{t("对内头寸涉及哪些伙伴经济体和行业？", "Which partner economies and resident industries hold inward positions?")}</summary>
    <p className="mt-2 text-sm">{t("全部实体的方向性对内头寸。直接对手方指与居民企业直接发生投资关系的一方；最终投资经济体按控制链顶端的投资者所在地归属。五个报告国公布了部分最终投资明细：德国、奥地利、捷克、匈牙利和罗马尼亚。", "Directional inward positions for all entities. The immediate counterpart is the investor directly linked to the resident enterprise. The ultimate economy is assigned by the investor at the top of the control chain. Germany, Austria, Czechia, Hungary and Romania publish some ultimate-investor detail.")}</p>
    <p className="mt-1 text-sm">{t("这里只列入已收录的伙伴和居民企业行业。地区合计与其成员重叠，行业小计与子行业也重叠。不能跨重叠类别加总。", "Coverage is limited to the partners and resident activities in the extract. Regional aggregates overlap their members, and industry subtotals overlap their subcategories. Adding these groups would double-count holdings.")}</p>
    <div className="mt-3 flex flex-wrap items-end gap-3 text-sm">
      <label>{t("分组口径", "Breakdown")}<select className="field-control mt-1" value={kind}
        onChange={e => { setKind(e.target.value as Breakdown); setSelectedYear(""); }}>
        {(Object.keys(breakdownOptions) as Breakdown[]).map(k => <option value={k} key={k}>{t(breakdownOptions[k][0], breakdownOptions[k][1])}</option>)}
      </select></label>
      {years.length > 0 && <label>{t("参考年", "Reference year")}
        <select className="field-control mt-1" value={year} onChange={e => setSelectedYear(e.target.value)}>
          {years.map(y => <option value={y} key={y}>{y}</option>)}
        </select>
      </label>}
    </div>
    <p className="mt-2 text-sm">{publishedYears.length
      ? t("至少一项数值已公布的年份", "Years with at least one published value") + " · " + publishedYears.join(", ")
      : t("本国此项分组没有已公布的数值。", "No published values for this country and breakdown.")}</p>
    {chosen.length > 0 && <table className="mt-2 w-full text-sm">
      <caption className="pb-2 text-left">{t(breakdownOptions[kind][0], breakdownOptions[kind][1])} · {year}</caption>
      <thead><tr><th className={cellClass} scope="col">{t("分类", "Category")}</th><th className={cellClass} scope="col">{t("对内头寸", "Inward position")}</th></tr></thead>
      <tbody>{chosen.map(row => <tr key={row.id} className={rowClass}>
        <th scope="row" className={cellClass + " font-normal"}>{fdiBreakdownLabel(row, kind, locale)}</th>
        <td className={cellClass}><span className="tabular-nums">
          {row.value === null ? "—" : localeNumber(row.value, locale, { maximumFractionDigits: 12 })} {fdiUnitLabel(row.unit, locale)}
        </span><span className={"block " + muted}>{row.period} · {sourceStatus(row, locale)}</span>
          <span className={"block " + muted}>{sourceLink(store, row)}</span></td>
      </tr>)}</tbody>
    </table>}
  </details>;
}

export function CountryFdiStructure({ country, locale }: CountryProps) {
  const section = useRef<HTMLElement>(null);
  const [store, setStore] = useState<FdiStore | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const t = (zh: string, en: string) => language(locale, zh, en);

  useEffect(() => {
    let active = true;
    function load() {
      loadFdiStore().then(result => { if (active) setStore(result); }).catch(() => { if (active) setFailed(true); });
    }
    let observer: IntersectionObserver | undefined;
    if (section.current && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) { observer?.disconnect(); load(); }
      }, { rootMargin: "180px" });
      observer.observe(section.current);
    } else load();
    return () => { active = false; observer?.disconnect(); };
  }, [attempt]);

  return <section ref={section} id="fdi-structure" className="editorial-panel mt-7 min-w-0 scroll-mt-28 p-4" aria-labelledby="country-fdi-title">
    <h2 id="country-fdi-title" className="text-xl font-semibold">{t("外国直接投资结构", "Foreign direct investment structure")}</h2>
    {country === "serbia" && <p className="mt-2 text-sm">{t("此处使用 Eurostat 收录的塞尔维亚观测。塞尔维亚国家银行的国内序列未纳入本节。", "This section uses Eurostat’s observations for Serbia. The National Bank of Serbia’s national series is outside this collection.")}</p>}
    {store ? <>
      <PositionRatios store={store} country={country} locale={locale} />
      <InstrumentComposition store={store} country={country} locale={locale} />
      <GeographicAndIndustryDetail store={store} country={country} locale={locale} />
    </> : failed ? <p className="mt-2 text-sm" role="alert">{t("投资数据加载失败。", "The investment data could not be loaded. ")}
      <button type="button" className="underline" onClick={() => { setFailed(false); setAttempt(a => a + 1); }}>{t("重试", "Try again")}</button>
    </p> : <p role="status" className="mt-2 text-sm">{t("正在加载投资数据…", "Loading investment observations…")}</p>}
    {store && <p className="mt-3 text-xs text-[var(--muted)]" data-fdi-attribution>{fdiAttribution(store, locale)}</p>}
  </section>;
}
