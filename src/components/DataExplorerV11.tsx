"use client";
import { ObservationProvenance } from "./DataRefreshTransparency";
import dynamic from "next/dynamic";
import { NationalComparisonWorkspace, liabilityDefinition, liabilityLabel, useAnnualHistory } from "./NationalComparisonWorkspace";
import { SourceAttributionNote } from "@/components/SourceAttributionNote";
import { LocalizedContent } from "@/i18n/LocalizedContent";
import { useLocale } from "@/i18n/LocaleProvider";
import { englishText } from "@/i18n/reviewedText";
import { englishUnit } from "@/i18n/presentation";

import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Country, Indicator, Observation } from "@/types/researchData";
import { getResearchPackageFilename } from "@/lib/releaseMetadata";
import { MacroDriverWorkbench } from "@/components/MacroDriverWorkbench";
import { HistoricalCoverage, useHistoricalCoverage } from "./HistoricalCoverage";
import { DataAvailabilitySummary } from "./DataAvailabilitySummary";
import { ResearchTimeSeriesChart } from "@/components/ResearchTimeSeriesChart";
import { monthlyHistoryFor, useMonthlyHistory } from "@/components/useMonthlyHistory";
import { sorsSeriesLabels, useSerbiaSors } from "@/components/useSerbiaSors";
import { SerbiaSorsMonthlyPanel } from "@/components/SerbiaSorsMonthlyPanel";
import { CopyCitationButton } from "@/components/CopyCitationButton";
import { PLATFORM_NAME, PLATFORM_VERSION } from "@/lib/releaseMetadata";
import { formatNumber } from "@/lib/format";
import { ResearchSnapshotExport } from "@/components/ResearchSnapshotExport";
import { currentSnapshotUrl, sourceInstitution, csvCell } from "@/lib/researchSnapshot";
import { NotebookCollect } from "./NotebookCollect";
import type { RefreshManifest } from "@/lib/refreshProvenance";
import type { ComparisonCatalog } from "@/lib/nationalComparison";
import type { MonthlyComparisonCoverage } from "@/lib/monthlyComparisonHandoff";
import { MonthlyComparisonHandoff } from "./MonthlyComparisonHandoff";

const EnergyFundingExplorer = dynamic(() => import("./EnergyFundingContext").then(module => module.EnergyFundingExplorer));
const FigaroExplorer = dynamic(() => import("./FigaroExplorer").then(module => module.FigaroExplorer));
const TradeProductExplorer = dynamic(() => import("./TradeProductExplorer").then(module => module.TradeProductExplorer));
const FatsExplorer = dynamic(() => import("./FatsExplorer").then(module => module.FatsExplorer));
const FdiExplorer = dynamic(() => import("./FdiExplorer").then(module => module.FdiExplorer));

function subscribeToNavigation(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

const MOBILE_CARD_LIMIT = 120;
// The desktop annual table renders the first rows of the current sort; the full view is one click away and every
// download still uses all filtered rows. Keeps the default page light after the historical recovery.
const DESKTOP_ROW_LIMIT = 150;

// A single-country source view may differ from the multi-country comparison above it.
// Preserve the main selection and old standalone links while keeping these controls independent.
function writeSourceFilters(prefix: "raw" | "hf", fields: Record<string, string>) {
  const url = new URL(window.location.href);
  if (!["", "annual", "compare", "high_frequency", "macro_drivers"].includes(url.searchParams.get("tab") ?? "")) return;
  for (const [k,v] of Object.entries(fields)) {
    const key = `${prefix}_${k}`;
    if (v !== "") url.searchParams.set(key, v);
    else url.searchParams.delete(key);
  }
  if (url.href !== location.href) window.history.replaceState(null, "", url);
}

function formatValue(value: number | null) {
  return formatNumber(value);
}

// high_frequency_runtime.json row layout (schema high-frequency-runtime-v1.31)
type HfRuntimeRow = [string, string, string, string, number | null, string, string, string, string, string, string, string];

const hfIndicatorLabels: Record<string, string> = {
  hicp_monthly_index: "HICP 月度指数",
  hicp_annual_rate: "HICP 年通胀率",
  unemployment_rate_monthly: "月度失业率（季调）",
  industrial_production_index: "工业生产指数（季调日历调整）",
};

// Readable axis titles for Eurostat unit codes in the high-frequency runtime (codes stay in the table and CSV).
const hfUnitLabels: Record<string, string> = { RCH_A: "同比变化率（%）", I15: "指数（2015=100）", I21: "指数（2021=100）", PC_ACT: "占劳动力比例（%）" };

function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const content = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function HighFrequencyDataView({ countries,refreshManifest,monthlyCoverage }: { countries: Country[];refreshManifest?:RefreshManifest;monthlyCoverage:MonthlyComparisonCoverage }) {
  const locale = useLocale();
  const { inventory: coverageInventory, error: coverageError } = useHistoricalCoverage();
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const [records, setRecords] = useState<HfRuntimeRow[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [countrySlug, setCountrySlug] = useState("hungary");
  const [indicator, setIndicator] = useState("hicp_annual_rate");
  const [yearFrom, setYearFrom] = useState("all");
  const [yearTo, setYearTo] = useState("all");
  const [sortDirection, setSortDirection] = useState<"desc" | "asc">("desc");
  const [includeHistory, setIncludeHistory] = useState(true);
  const monthlyHistory = useMonthlyHistory(basePath);
  const [urlReady, setUrlReady] = useState(false);
  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get("tab") !== "high_frequency") return;
      const sourceMetric = params.get("comparison_indicator");
      setCountrySlug(params.get("hf_country") ?? params.get("country") ?? params.get("compare_countries")?.split(",")[0] ?? "hungary");
      setIndicator(params.get("hf_indicator") ?? params.get("indicator") ?? (sourceMetric?.startsWith("monthly:") ? sourceMetric.slice(8) : "hicp_annual_rate"));
      setYearFrom(params.get("hf_from") ?? params.get("from") ?? "all");
      setYearTo(params.get("hf_to") ?? params.get("to") ?? "all");
      setSortDirection((params.get("hf_sort") ?? params.get("sort")) === "asc" ? "asc" : "desc");
      setIncludeHistory((params.get("hf_history") ?? params.get("history")) !== "0");
      setUrlReady(true);
    };
    const timer = window.setTimeout(restore, 0);
    window.addEventListener("popstate", restore);
    return () => { window.clearTimeout(timer); window.removeEventListener("popstate", restore); };
  }, [countries]);
  useLayoutEffect(() => {
    if (!urlReady || new URLSearchParams(location.search).get("tab") !== "high_frequency") return;
    writeSourceFilters("hf", {country: countrySlug, indicator, from: yearFrom, to: yearTo, sort: sortDirection, history: includeHistory ? "1" : "0"});
  }, [urlReady, countrySlug, indicator, yearFrom, yearTo, sortDirection, includeHistory]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${basePath}/research-data/high_frequency_runtime.json`, { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error(String(response.status)); return response.json(); })
      .then((payload: { records: HfRuntimeRow[] }) => { setRecords(payload.records); setLoadState("ready"); })
      .catch((loadError) => { if (!(loadError instanceof DOMException && loadError.name === "AbortError")) setLoadState("error"); });
    return () => controller.abort();
  }, [basePath]);

  const sourceReady = urlReady && loadState === "ready" && (!includeHistory || monthlyHistory.state === "ready");
  const countryMap = useMemo(() => new Map(countries.map((item) => [item.slug, item])), [countries]);
  const formalSeries = useMemo(() => records.filter((row) => row[1] === countrySlug && row[3] === indicator), [records, countrySlug, indicator]);
  // Phase H descriptive history (ids start with "hist:"); shaped like runtime rows so filters, sort and CSV apply alike.
  const historySeries = useMemo(() => {
    const template = formalSeries.find((row) => row[4] !== null);
    return monthlyHistoryFor(monthlyHistory.data, indicator, countrySlug).map((point): HfRuntimeRow => [`hist:monthly:${countrySlug}:${indicator}:${point.period}`, countrySlug, point.period, indicator, point.value, "", point.source.unit, template?.[7] ?? "", template?.[8] ?? "", "", point.source.source, "历史描述性"]);
  }, [countrySlug, formalSeries, indicator, monthlyHistory.data]);
  const series = useMemo(() => includeHistory ? [...historySeries, ...formalSeries] : formalSeries, [formalSeries, historySeries, includeHistory]);
  const isHistory = (row: HfRuntimeRow) => row[0].startsWith("hist:");
  const years = useMemo(() => [...new Set(series.filter(row => row[4] !== null).map((row) => Number(row[2].slice(0, 4))))].sort((a, b) => a - b), [series]);
  const rows = useMemo(() => series
    .filter((row) => row[4] !== null && (yearFrom === "all" || Number(row[2].slice(0, 4)) >= Number(yearFrom)) && (yearTo === "all" || Number(row[2].slice(0, 4)) <= Number(yearTo)))
    .sort((a, b) => sortDirection === "desc" ? b[2].localeCompare(a[2]) : a[2].localeCompare(b[2])), [series, sortDirection, yearFrom, yearTo]);
  const monthNumber = (period: string) => Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7)) - 1;
  const monthLabel = (n: number) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
  const coverage = useMemo(() => { const c = coverageOf(series.map((row) => ({ period: monthNumber(row[2]), value: row[4] }))); return { ...c, earliest: c.earliest === null ? null : monthLabel(c.earliest), latest: c.latest === null ? null : monthLabel(c.latest), missing: c.missing.map(monthLabel) }; }, [series]);
  const chartSource = series.filter(row => (yearFrom === "all" || Number(row[2].slice(0,4)) >= Number(yearFrom)) && (yearTo === "all" || Number(row[2].slice(0,4)) <= Number(yearTo)));
  const chartPoints = [...chartSource].filter((row) => !isHistory(row)).sort((a, b) => a[2].localeCompare(b[2])).map((row) => ({ x: row[2], y: row[4], unit: row[6], source: row[10], status: row[11] }));
  const historyPoints = [...chartSource].filter(isHistory).sort((a, b) => a[2].localeCompare(b[2])).map((row) => ({ x: row[2], y: row[4], unit: row[6], source: row[10], status: row[11] }));

  return (
    <LocalizedContent>{<div className="mt-5" data-snapshot-scope="high-frequency">
      <fieldset disabled={!urlReady} className="grid gap-4 border-y border-[var(--line)] py-5 md:grid-cols-2 xl:grid-cols-4">
        <label className="text-xs font-semibold text-[var(--muted)]">国家
          <select className="field-control mt-2" value={countrySlug} onChange={(event) => setCountrySlug(event.target.value)}>{!countries.some(c => c.slug === countrySlug) ? <option value={countrySlug} disabled>{locale === "en" ? "Unavailable reporting country" : "不可用报告国"}: {countrySlug}</option> : null}{countries.map((country) => <option key={country.slug} value={country.slug}>{locale === "en" ? country.name : `${country.name_zh} / ${country.name}`}</option>)}</select>
        </label>
        <label className="text-xs font-semibold text-[var(--muted)]">指标
          <select className="field-control mt-2" value={indicator} onChange={(event) => setIndicator(event.target.value)}>{!Object.hasOwn(hfIndicatorLabels, indicator) ? <option value={indicator} disabled>{locale === "en" ? "Unavailable source indicator" : "不可用来源指标"}: {indicator}</option> : null}{Object.entries(hfIndicatorLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold text-[var(--muted)]">起始年份
            <select className="field-control mt-2" value={yearFrom} onChange={(event) => setYearFrom(event.target.value)}><option value="all">最早</option>{yearFrom !== "all" && !years.includes(Number(yearFrom)) ? <option value={yearFrom} disabled>{locale === "en" ? "Requested year" : "请求年份"}: {yearFrom}</option> : null}{years.map((item) => <option key={item} value={item}>{item}</option>)}</select>
          </label>
          <label className="text-xs font-semibold text-[var(--muted)]">结束年份
            <select className="field-control mt-2" value={yearTo} onChange={(event) => setYearTo(event.target.value)}><option value="all">最新</option>{yearTo !== "all" && !years.includes(Number(yearTo)) ? <option value={yearTo} disabled>{locale === "en" ? "Requested year" : "请求年份"}: {yearTo}</option> : null}{years.map((item) => <option key={item} value={item}>{item}</option>)}</select>
          </label>
        </div>
        <label className="text-xs font-semibold text-[var(--muted)]">排序
          <select className="field-control mt-2" value={sortDirection} onChange={(event) => setSortDirection(event.target.value as "desc" | "asc")}><option value="desc">月份：新 → 旧</option><option value="asc">月份：旧 → 新</option></select>
        </label>
      </fieldset>

      <MonthlyComparisonHandoff countries={countries} country={countrySlug} indicator={indicator} fromYear={yearFrom} toYear={yearTo} coverage={monthlyCoverage} ready={urlReady && loadState === "ready"} />
      {historySeries.length ? <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[var(--line)] py-4 text-sm" data-history-layer="high-frequency"><label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={includeHistory} onChange={(event) => setIncludeHistory(event.target.checked)} /> 包含历史描述性数据（{historySeries[0][2]} – {historySeries.at(-1)![2]}）</label><span className="text-xs text-[var(--muted)]">历史段仅供描述研究，从定义一致的官方起点开始；正式高频模型基线仍为 2015 年起的冻结序列。</span></div> : monthlyHistory.state === "ready" && formalSeries.length ? <p className="border-b border-[var(--line)] py-3 text-xs text-[var(--muted)]">该国家与指标暂无安全的历史描述性回填（定义断点需方法复核）。</p> : null}
      <HistoricalCoverage inventory={coverageInventory} error={coverageError} country={countrySlug} indicator={indicator} frequency="monthly" periods={series.filter(r=>r[4]!==null).map(r=>r[2])} />
      <DataAvailabilitySummary points={series.map(r => ({period:monthNumber(r[2]),value:r[4],status:r[11]}))} from={yearFrom === "all" ? undefined : Number(yearFrom)*12} to={yearTo === "all" ? undefined : Number(yearTo)*12+11} frequency="monthly" formatPeriod={monthLabel} unit={series[0]?.[6] ?? ""} onUseAvailable={() => { if(years.length) {setYearFrom(String(years[0]));setYearTo(String(years.at(-1)));} }} />
      {refreshManifest?<ObservationProvenance manifest={refreshManifest} country={countrySlug} rows={rows.map(r=>({period:r[2],value:r[4],unit:r[6],status:r[11],dataset:isHistory(r)?"monthly_history":"high_frequency",indicator:r[3]}))}/>:null}
      {loadState === "ready" && series.length ? (
        <div className="mt-5 grid gap-4" data-coverage-summary="high-frequency">
          <ResearchTimeSeriesChart interactive title={`${locale === "en" ? countryMap.get(countrySlug)?.name ?? countrySlug : countryMap.get(countrySlug)?.name_zh ?? countrySlug} · ${locale === "en" ? englishText(hfIndicatorLabels[indicator] ?? indicator) : hfIndicatorLabels[indicator] ?? indicator}`} series={[{ id: "hf", label: locale === "en" ? "Current published observations (not frozen model inputs)" : "当前发布观测（非冻结模型输入）", color: "var(--chart-accent)", points: chartPoints }, ...(historyPoints.length ? [{ id: "history", label: "历史描述性（自最早可比官方时期起，不进入模型）", color: "var(--chart-muted)", dash: "6 4", points: historyPoints }] : [])]} xKind="month" xLabel="月份" legend={historyPoints.length > 0} yLabel={(() => { const unit = series.find((row) => row[4] !== null)?.[6] ?? ""; return hfUnitLabels[unit] ? `${hfUnitLabels[unit]} · ${unit}` : unit; })()} latestMarker height={260} />
          <details className="editorial-panel p-4 text-sm"><summary className="cursor-pointer font-semibold">{locale === "en" ? "Research details: data layers and historical coverage" : "研究详情：数据层与历史覆盖"}</summary><dl className="mt-3 grid content-start gap-3">
            <div><dt className="text-xs text-[var(--muted)]">覆盖范围</dt><dd className="metric-number font-semibold">{coverage.earliest ?? "—"} → {coverage.latest ?? "—"}</dd></div>
            <div><dt className="text-xs text-[var(--muted)]">可用月份</dt><dd className="metric-number font-semibold">{coverage.available}</dd></div>
            <div><dt className="text-xs text-[var(--muted)]">缺失月份</dt><dd className="metric-number font-semibold">{coverage.missing.length ? coverage.missing.join("、") : "无"}</dd></div>
            <p className="text-xs leading-5 text-[var(--muted)]">覆盖范围含历史描述性段{includeHistory && historySeries.length ? `（${historySeries.length} 个月）` : "（未包含）"}；正式高频模型基线自 2015 年起保持冻结；缺失月份不会显示为 0。</p>
          </dl></details>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--muted)]">
          {loadState === "loading" ? "正在加载高频数据…" : loadState === "error" ? "高频数据不可用" : <>当前视图 <strong className="text-[var(--foreground)]">{rows.length}</strong> 条月度观测</>}
        </p>
        <div className="flex flex-wrap gap-2">
          {includeHistory && monthlyHistory.state === "error" && <button className="underline" type="button" onClick={()=>location.reload()}>{locale === "en" ? "Monthly history failed to load. Retry" : "月度历史数据读取失败，重新加载"}</button>}
          <ResearchSnapshotExport disabled={!sourceReady} chart create={() => ({
            title: `${countryMap.get(countrySlug)?.name_zh ?? countrySlug} · ${hfIndicatorLabels[indicator]}`, view_type: "high_frequency", page_path: "/data/",
            shareable_view_url: currentSnapshotUrl("/data/",{records:"1",tab:"high_frequency",country:countrySlug,indicator,from:yearFrom,to:yearTo,history:includeHistory?"1":"0",sort:sortDirection}), countries: [countrySlug], indicators: [indicator],
            filters: { country: countrySlug, indicator, from: yearFrom, to: yearTo, sort: sortDirection, history: includeHistory, eligible_rows: "non_null_visible_rows" },
            limitations: [],
            rows: rows.map((row) => {
              const point = isHistory(row) ? monthlyHistoryFor(monthlyHistory.data, indicator, countrySlug).find((item) => item.period === row[2]) : undefined;
              const dataset = row[10].replace(/^Eurostat\s+/, "");
              const url = point?.source.source_url ?? `https://ec.europa.eu/eurostat/databrowser/view/${encodeURIComponent(dataset)}/default/table`;
              return { id: row[0], country: row[1], indicator: row[3], period: row[2], value: row[4], unit: row[6], layer: isHistory(row) ? "historical_descriptive" : "formal_observation", status: row[11], value_semantics: row[7], seasonal_adjustment: row[8],
                source: { institution: sourceInstitution(row[10], url), dataset, source_url: url, source_code: row[9], unit: row[6], definition: point?.source.definition ?? row[7], status: row[11], source_layer: isHistory(row) ? "historical_descriptive" : "formal_observation" } };
            }),
          })} />
          <button type="button" disabled={!sourceReady} onClick={() => downloadCsv(
            `high-frequency-${countrySlug}-${indicator}.csv`,
            ["country", "indicator", "period", "value", "unit", "value_semantics", "seasonal_adjustment", "source", "status", "layer"],
            rows.map((row) => [row[1], row[3], row[2], row[4], row[6], row[7], row[8], row[10], row[11], isHistory(row) ? "historical_descriptive" : "formal_observation"]),
          )} className="rounded border border-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50">下载当前高频筛选结果（CSV）</button>
          <a href={`${basePath}/research-data/${getResearchPackageFilename()}`} className="rounded-full cta-dark px-4 py-2 text-sm font-semibold">下载完整研究数据包（ZIP）</a>
        </div>
      </div>

      {loadState === "ready" ? (
        <div className="data-table-desktop data-table-viewport mt-5" tabIndex={0} role="region" aria-label="高频月度观测表（可滚动）">
          <table className="research-data-table w-full min-w-[860px] text-left text-sm">
            <thead><tr>{["国家", "指标", "月份", "数值", "单位", "来源", "状态"].map((header) => <th key={header} className="px-3 py-3">{header}</th>)}</tr></thead>
            <tbody>{rows.map((row) => (
              <tr key={row[0]}>
                <td className="px-3 py-2">{countryMap.get(row[1])?.name_zh ?? row[1]}</td>
                <td className="px-3 py-2 font-semibold">{hfIndicatorLabels[row[3]] ?? row[3]}</td>
                <td className="metric-number px-3 py-2">{row[2]}</td>
                <td className="metric-number px-3 py-2 font-semibold">{formatValue(row[4])}</td>
                <td className="px-3 py-2">{row[6]}</td>
                <td className="px-3 py-2">{row[10]}</td>
                <td className="px-3 py-2">{isHistory(row) ? <span className="inline-block rounded border border-dashed border-[var(--muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--muted)]" data-layer="history">历史描述性</span> : row[11]}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : null}

      {loadState === "ready" && rows.length ? <SourceAttributionNote className="mt-3" sources={[...new Set(rows.map((row) => String(row[10])))]} /> : null}

      {loadState === "ready" && rows.length ? (
        <div className="data-card-mobile mt-5 grid gap-3">
          {rows.slice(0, MOBILE_CARD_LIMIT).map((row) => <article key={row[0]} className="editorial-panel p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">{hfIndicatorLabels[row[3]] ?? row[3]}</h3><p className="mt-1 text-xs text-[var(--muted)]">{row[2]} · {row[6]}</p></div><p className="metric-number font-semibold text-[var(--accent)]">{formatValue(row[4])}</p></div><div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3 text-xs"><span>{row[10]}</span><span>{row[11]}</span></div></article>)}
          {rows.length > MOBILE_CARD_LIMIT ? <p className="text-xs text-[var(--muted)]">移动端显示最近 {MOBILE_CARD_LIMIT} 条；完整 {rows.length} 条请下载 CSV。</p> : null}
        </div>
      ) : null}

      {loadState === "ready" && !rows.length ? <p className="mt-5 border-y border-[var(--line)] py-8 text-center text-sm text-[var(--muted)]">当前筛选条件没有观测值；缺失月份不会显示为 0。</p> : null}
      {countrySlug === "serbia" ? <SerbiaSorsMonthlyPanel basePath={basePath} refreshManifest={refreshManifest} /> : null}
    </div>}</LocalizedContent>
  );
}

// Published annual observations and descriptive history; model membership is governed by frozen registries.
type AnnualRow = { restriction?: string; id: string; country_slug: string; indicator: string; year: number; value: number | null; unit: string; status: string; source_name: string; source_url: string; reliability: string; updated_at: string; layer: "formal" | "history" | "sors"; cross_country_comparable?: boolean; source_code?: string; original_unit?: string | null; original_value?: number; comparable_within_segment?: boolean };
const sourceLayers = { formal: "formal_observation", history: "historical_descriptive", sors: "serbia_sors_descriptive" } as const;

const historyOnlyIndicatorLabels: Record<string, string> = {
  gdp_per_capita_pps: "人均 GDP（购买力标准 PPS）",
  trade_openness: "贸易开放度（进出口 / GDP）",
  labour_productivity_growth: "实际劳动生产率增长（每就业者）",
  compensation_per_employee_eur: "人均雇员报酬（名义，欧元）",
};
const valueStatusLabels: Record<string, string> = { official: "官方", provisional: "初步", estimated: "估计", calculated: "计算", low_reliability: "低可靠性" };
const layerLabels = { formal: "正式观测", history: "历史描述性", sors: "塞尔维亚官方统计（SORS）" } as const;

/** Coverage over a contiguous period axis: missing = periods with no non-null value between first and last. */
export function coverageOf(periods: { period: number; value: number | null }[]) {
  const observed = [...new Set(periods.filter((p) => p.value !== null).map((p) => p.period))].sort((a, b) => a - b);
  if (!observed.length) return { earliest: null, latest: null, available: 0, missing: [] as number[] };
  const have = new Set(observed);
  const missing: number[] = [];
  for (let p = observed[0]; p <= observed.at(-1)!; p += 1) if (!have.has(p)) missing.push(p);
  return { earliest: observed[0], latest: observed.at(-1)!, available: new Set(observed).size, missing };
}

function LegacyDataExplorer({ countries, indicators, observations,refreshManifest,monthlyCoverage = {} }: { countries: Country[]; indicators: Indicator[]; observations: Observation[];refreshManifest?:RefreshManifest;monthlyCoverage?:MonthlyComparisonCoverage }) {
  const locale = useLocale();
  const { inventory: coverageInventory, error: coverageError } = useHistoricalCoverage();
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const [dataset, setDataset] = useState<"annual" | "high_frequency" | "macro_drivers">("annual");
  const [countrySlug, setCountrySlug] = useState("poland");
  const [indicatorId, setIndicatorId] = useState("all");
  const [yearFrom, setYearFrom] = useState("all");
  const [yearTo, setYearTo] = useState("all");
  const [sortDirection, setSortDirection] = useState<"desc" | "asc">("desc");
  const [latestOnly, setLatestOnly] = useState(false);
  const [includeHistory, setIncludeHistory] = useState(true);
  const [search, setSearch] = useState("");
  const [expandedView, setExpandedView] = useState<string | null>(null);
  const {history, historyState} = useAnnualHistory(dataset === "annual");
  const [includeSors, setIncludeSors] = useState(true);
  const needsSors = countrySlug === "serbia" && includeSors && dataset === "annual";
  const sors = useSerbiaSors(basePath, needsSors);
  const [urlReady, setUrlReady] = useState(false);

  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      setDataset(tab === "high_frequency" || tab === "macro_drivers" ? tab : "annual");
      const get = (field: string) => params.get(`raw_${field}`) ?? params.get(field);
      setSortDirection(get("sort") === "asc" ? "asc" : "desc");
      setLatestOnly(get("latest") === "1");
      setIncludeHistory(get("history") !== "0");
      setIncludeSors(get("sors") !== "0");
      setSearch(params.has("raw_country") ? params.get("raw_q") ?? "" : params.get("q") ?? "");
      const country = get("country") ?? params.get("compare_countries")?.split(",")[0];
      const indicator = get("indicator") ?? params.get("comparison_indicator")?.replace(/^annual:/, "");
      const selectedYear = params.has("raw_country") ? null : params.get("year");
      const from = get("from");
      const to = get("to");
      setCountrySlug(country && countries.some((item) => item.slug === country) ? country : "poland");
      setIndicatorId(indicator && (indicators.some((item) => item.id === indicator) || Object.hasOwn(historyOnlyIndicatorLabels, indicator) || Object.hasOwn(sorsSeriesLabels, indicator)) ? indicator : "all");
      setYearFrom("all");
      setYearTo("all");
      if (selectedYear && /^\d{4}$/.test(selectedYear)) { setYearFrom(selectedYear); setYearTo(selectedYear); }
      if (from && /^\d{4}$/.test(from)) setYearFrom(from);
      if (to && /^\d{4}$/.test(to)) setYearTo(to);
      setUrlReady(true);
    };
    const timeoutId = window.setTimeout(restore, 0);
    window.addEventListener("popstate", restore);
    return () => { window.clearTimeout(timeoutId); window.removeEventListener("popstate", restore); };
  }, [countries, indicators]);

  useLayoutEffect(() => {
    if (!urlReady || dataset !== "annual") return;
    writeSourceFilters("raw", {country:countrySlug, indicator:indicatorId, from:yearFrom, to:yearTo,
      sort:sortDirection, latest:latestOnly ? "1" : "0", history:includeHistory ? "1" : "0", sors:includeSors ? "1" : "0", q:search.trim()});
  }, [urlReady, dataset, countrySlug, indicatorId, yearFrom, yearTo, sortDirection, latestOnly, includeHistory, includeSors, search]);

  const indicatorMap = useMemo(() => new Map(indicators.map((item) => [item.id, item])), [indicators]);
  const indicatorName = useCallback((id: string, language = locale) => {
    if (id === "fdi_inflow") return liabilityLabel[language];
    const indicator = indicatorMap.get(id);
    const zh = indicator?.name_zh ?? historyOnlyIndicatorLabels[id] ?? sorsSeriesLabels[id] ?? id;
    if (language === "zh-CN") return zh;
    return indicator?.name ?? sors.series?.find(s => s.display_indicator === id)?.label ?? englishText(zh);
  }, [indicatorMap, locale, sors.series]);
  const countryRows = useMemo<AnnualRow[]>(() => {
    const formal = observations.filter((item) => item.country_slug === countrySlug).map((item): AnnualRow => ({ id: item.id, country_slug: item.country_slug, indicator: item.indicator, year: item.year, value: item.value, unit: item.unit, status: item.status, restriction: item.applicability_status === "not_applicable" || item.comparability_status === "not_applicable" ? "not_applicable" : item.comparability_status === "definition_mismatch" ? "definition_mismatch" : undefined, source_name: item.source_name, source_url: item.source_url, reliability: item.source_reliability, updated_at: item.updated_at, layer: "formal" }));
    const past = includeHistory && history ? history.records.filter((row) => row[0] === countrySlug).map((row): AnnualRow => ({ id: `hist:annual:${row[0]}:${row[1]}:${row[2]}`, country_slug: row[0], indicator: row[1], year: row[2], value: row[3], unit: row[4], status: valueStatusLabels[row[5]] ?? row[5], source_name: history.sources[row[6]].dataset, source_url: history.sources[row[6]].url, reliability: "A", updated_at: "", layer: "history" })) : [];
    // Serbia: SORS annual series as their own layer (Serbia-only, cross-country flag from the audited mapping).
    const official = countrySlug === "serbia" && includeSors && sors.series ? sors.series.filter((item) => item.store === "annual").flatMap((item) => item.points.map((point): AnnualRow => ({ id: `serbia:${item.key}:${point[0]}`, country_slug: "serbia", indicator: item.display_indicator, year: Number(point[0]), value: point[1], unit: item.unit ?? "", status: point[1] === null ? "欧元换算暂缓（汇率断点）" : `${item.status_legend[point[3]] ?? point[3]}${point[4] ? "" : " · 序列断点前"}`, source_name: `SORS ${item.dataset}`, source_url: item.source_url, reliability: "A", updated_at: "", layer: "sors", cross_country_comparable: point[5] === 1, source_code: item.key, original_unit: item.original_unit, original_value: point[2], comparable_within_segment: point[4] === 1 }))) : [];
    return [...formal, ...past, ...official];
  }, [countrySlug, history, includeHistory, includeSors, observations, sors.series]);
  const availableIndicatorIds = useMemo(() => [...new Set(countryRows.map((item) => item.indicator))].sort((a, b) => indicatorName(a).localeCompare(indicatorName(b), locale)), [countryRows, indicatorName, locale]);
  const availableYears = useMemo(() => [...new Set(countryRows.filter(item => (indicatorId === "all" || item.indicator === indicatorId) && item.value !== null).map((item) => item.year))].sort((a, b) => a - b), [countryRows, indicatorId]);
  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = countryRows
      .filter((item) => indicatorId === "all" || item.indicator === indicatorId)
      .filter((item) => (yearFrom === "all" || item.year >= Number(yearFrom)) && (yearTo === "all" || item.year <= Number(yearTo)))
      .filter((item) => !query || [indicatorName(item.indicator, "zh-CN"), indicatorName(item.indicator, "en"), item.indicator, item.source_name].some((value) => value?.toLowerCase().includes(query)));
    const latest = latestOnly ? new Map<string, number>() : null;
    if (latest) for (const item of filtered) if (item.value !== null) latest.set(item.indicator, Math.max(latest.get(item.indicator) ?? -Infinity, item.year));
    return filtered
      .filter((item) => !latest || latest.get(item.indicator) === item.year)
      .sort((a, b) => (sortDirection === "desc" ? b.year - a.year : a.year - b.year) || a.indicator.localeCompare(b.indicator));
  }, [countryRows, indicatorId, indicatorName, latestOnly, search, sortDirection, yearFrom, yearTo]);
  const coverage = useMemo(() => {
    const byIndicator = new Map<string, AnnualRow[]>();
    for (const item of countryRows) { if (!byIndicator.has(item.indicator)) byIndicator.set(item.indicator, []); byIndicator.get(item.indicator)!.push(item); }
    return [...byIndicator.entries()].map(([id, items]) => ({ id, unit: items.find((item) => item.value !== null)?.unit ?? items[0].unit, ...coverageOf(items.map((item) => ({ period: item.year, value: item.value }))), pending: items.filter((item) => item.value === null && !item.restriction && /pending|待发布|待接入/.test(item.status)).map((item) => item.year).sort((a, b) => a - b), historyYears: items.filter((item) => item.layer === "history").length, sorsYears: items.filter((item) => item.layer === "sors" && item.value !== null).length, formalYears: items.filter((item) => item.layer === "formal" && item.value !== null).length }))
      .sort((a, b) => indicatorName(a.id).localeCompare(indicatorName(b.id), locale));
  }, [countryRows, indicatorName, locale]);
  const selectedCoverage = indicatorId === "all" ? null : coverage.find((item) => item.id === indicatorId) ?? null;
  const chartRows = indicatorId === "all" ? [] : [...rows].sort((a, b) => a.year - b.year);
  const viewKey = [countrySlug, indicatorId, yearFrom, yearTo, sortDirection, latestOnly, includeHistory, includeSors, search].join("|");
  const showAllRows = expandedView === viewKey;
  const tableRows = showAllRows ? rows : rows.slice(0, DESKTOP_ROW_LIMIT);

  const sourceReady = urlReady && (!includeHistory || historyState === "ready") && (!needsSors || sors.state === "ready");
  const failed = (includeHistory && historyState === "error") || (needsSors && sors.state === "error");
  const sourceCountry = countries.find(c=>c.slug === countrySlug);
  const countryLabel = (locale === "en" ? sourceCountry?.name : sourceCountry?.name_zh) ?? countrySlug;
  const scopeYears = rows.length ? [...new Set([rows[0].year, rows[rows.length-1].year])].sort().join("–") : "—";

  function downloadCurrentView() {
    if (!sourceReady) return;
    downloadCsv(
      `observations-${countrySlug}-${indicatorId}-${yearFrom}-${yearTo}.csv`,
      ["country", "indicator", "year", "value", "unit", "status", "layer", "source", "source_url", "updated_at"],
      rows.map((item) => [item.country_slug, item.indicator, item.year, item.value, item.unit, item.status, sourceLayers[item.layer], item.source_name, item.source_url, item.updated_at]),
    );
  }

  // Citation for one observation: source, value with unit and status, source URL, platform version, access date, view URL.
  const collectObservation = async (item: AnnualRow) => {
    const { notebookObservation } = await import("./notebookEvidence");
    const layer = sourceLayers[item.layer];
    const params = new URLSearchParams({ records: "1", tab: "annual", country: item.country_slug, indicator: item.indicator, from: String(item.year), to: String(item.year), history: item.layer === "history" ? "1" : "0", sors: item.layer === "sors" ? "1" : "0" });
    const labels = {
      "zh-CN": `${indicatorName(item.indicator, "zh-CN")} · ${item.country_slug} · ${item.year}`,
      en: `${indicatorName(item.indicator, "en")} · ${item.country_slug} · ${item.year}`,
    };
    return { ...notebookObservation({ id: item.id, country: item.country_slug, indicator: item.indicator, period: String(item.year), value: item.value, unit: item.unit, layer, status: item.status, cross_country_comparable: item.cross_country_comparable, source: { institution: sourceInstitution(item.source_name,item.source_url), dataset: item.source_name, source_url: item.source_url, source_layer: layer, unit: item.unit, original_unit: item.original_unit ?? undefined, updated_at: item.updated_at, source_code: item.layer === "sors" ? sors.series?.find(s => s.key === item.source_code)?.original_code : item.source_code } }, currentSnapshotUrl(`${locale === "en" ? "/en" : ""}/data/`) .split("?")[0] + `?${params}`, labels[locale]), labels };
  };
  const citationFor = (item: AnnualRow) => {
    const country = countries.find((c) => c.slug === item.country_slug)?.name_zh ?? item.country_slug;
    const accessed = new Date().toLocaleDateString("sv-SE"); // local calendar date, YYYY-MM-DD
    const view = currentSnapshotUrl(`${locale === "en" ? "/en" : ""}/data/`, {records:"1",tab:"annual",country:item.country_slug,indicator:item.indicator,from:item.year,to:item.year,history:item.layer==="history"?"1":"0",sors:item.layer==="sors"?"1":"0"});
    if (locale === "en") {
      const unit = item.unit ? " " + englishUnit(item.unit) : "";
      const value = item.value === null ? "—" : String(item.value);
      return `${item.source_name}. ${countryLabel}, ${indicatorName(item.indicator)} (${item.indicator}), ${item.year}. ${value}${unit}. ${englishText(item.status)} · ${englishText(layerLabels[item.layer])}. ${item.source_url} · ${PLATFORM_NAME} ${PLATFORM_VERSION.split(" ")[0]}, accessed ${accessed}. ${view}`;
    }
    return `${item.source_name}. ${country}，${indicatorName(item.indicator)}（${item.indicator}），${item.year}：${displayValue(item)}${item.unit ? ` ${item.unit}` : ""}；状态：${item.status}；数据层：${layerLabels[item.layer]}。来源：${item.source_url}。经 ${PLATFORM_NAME}（${PLATFORM_VERSION.split(" ")[0]}）检索，访问日期 ${accessed}${view ? `，${view}` : ""}。`;
  };
  const displayValue = (item: AnnualRow) => item.value === null && item.layer === "sors" ? "—" : formatValue(item.value);
  const comparabilityNote = (item: AnnualRow) => item.layer === "sors" && item.cross_country_comparable === false ? <span className="mt-1 block text-[10px] text-[var(--muted)]" data-cross-country="false">不可跨国比较（仅作塞尔维亚描述）</span> : null;
  const layerBadge = (layer: AnnualRow["layer"]) => <span className={layer === "formal" ? "inline-block rounded border border-[var(--line)] px-2 py-0.5 text-[10px] font-semibold" : layer === "sors" ? "inline-block rounded border border-dotted border-[var(--chart-sors)] px-2 py-0.5 text-[10px] font-semibold text-[var(--chart-sors)]" : "inline-block rounded border border-dashed border-[var(--muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--muted)]"} data-layer={layer}>{layerLabels[layer]}</span>;

  return (
    <LocalizedContent>{<section className="mt-7" data-snapshot-scope="annual">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="数据集选择">
        {([["annual", "年度核心数据"], ["high_frequency", "高频国内数据"], ["macro_drivers", "宏观驱动数据"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={dataset === id} onClick={() => {
            if (dataset === id) return;
            const url = new URL(window.location.href);
            url.searchParams.set("tab", id);
            window.history.pushState(null, "", url);
            setDataset(id);
          }}
            className={dataset === id ? "rounded-full bg-[var(--cta-bg)] px-4 py-2 text-sm font-semibold text-[var(--cta-fg)]" : "rounded border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold"}>
            {label}
          </button>
        ))}
      </div>

      {dataset === "high_frequency" ? <HighFrequencyDataView countries={countries} refreshManifest={refreshManifest} monthlyCoverage={monthlyCoverage} /> : dataset === "macro_drivers" ? <MacroDriverWorkbench countries={countries} compact /> : (
        <>
      <fieldset disabled={!urlReady} className="grid gap-4 border-y border-[var(--line)] py-5 md:grid-cols-2 xl:grid-cols-4">
        <label className="text-xs font-semibold text-[var(--muted)]">国家
          <select className="field-control mt-2" value={countrySlug} onChange={(event) => setCountrySlug(event.target.value)}>{countries.map((country) => <option key={country.slug} value={country.slug}>{locale === "en" ? country.name : `${country.name_zh} / ${country.name}`}</option>)}</select>
        </label>
        <label className="text-xs font-semibold text-[var(--muted)]">指标
          <select className="field-control mt-2" value={indicatorId} onChange={(event) => setIndicatorId(event.target.value)}><option value="all">全部指标</option>{indicatorId !== "all" && !availableIndicatorIds.includes(indicatorId) && <option value={indicatorId} disabled>{indicatorName(indicatorId)}</option>}{availableIndicatorIds.map((id) => <option key={id} value={id} title={id === "fdi_inflow" ? liabilityDefinition[locale] : undefined}>{indicatorName(id)}</option>)}</select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold text-[var(--muted)]">起始年份
            <select className="field-control mt-2" value={yearFrom} onChange={(event) => setYearFrom(event.target.value)}><option value="all">最早</option>{yearFrom !== "all" && !availableYears.includes(Number(yearFrom)) ? <option value={yearFrom}>{locale === "en" ? "Requested year" : "请求年份"}: {yearFrom}</option> : null}{availableYears.map((item) => <option key={item} value={item}>{item}</option>)}</select>
          </label>
          <label className="text-xs font-semibold text-[var(--muted)]">结束年份
            <select className="field-control mt-2" value={yearTo} onChange={(event) => setYearTo(event.target.value)}><option value="all">最新</option>{yearTo !== "all" && !availableYears.includes(Number(yearTo)) ? <option value={yearTo}>{locale === "en" ? "Requested year" : "请求年份"}: {yearTo}</option> : null}{availableYears.map((item) => <option key={item} value={item}>{item}</option>)}</select>
          </label>
        </div>
        <label className="text-xs font-semibold text-[var(--muted)]">搜索
          <input className="field-control mt-2" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="指标或来源" />
        </label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-[var(--line)] py-4 text-sm">
        <label className="flex items-center gap-2 font-semibold">排序
          <select className="field-control" value={sortDirection} onChange={(event) => setSortDirection(event.target.value as "desc" | "asc")}><option value="desc">年份：新 → 旧</option><option value="asc">年份：旧 → 新</option></select>
        </label>
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={latestOnly} onChange={(event) => setLatestOnly(event.target.checked)} /> 仅显示每个指标的最新值</label>
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={includeHistory} onChange={(event) => setIncludeHistory(event.target.checked)} /> 包含历史描述性数据（自最早可比官方时期起）</label>
        {countrySlug === "serbia" ? <label className="flex items-center gap-2 font-semibold" data-sors-layer="annual"><input type="checkbox" checked={includeSors} onChange={(event) => setIncludeSors(event.target.checked)} /> 包含塞尔维亚官方统计（SORS）</label> : null}
        <span className="text-xs text-[var(--muted)]">{includeHistory && historyState === "loading" ? "正在加载历史数据…" : includeHistory && historyState === "error" ? "历史数据不可用，仅显示正式观测" : "历史描述性数据仅供描述研究，不进入任何模型、指数或情景计算。"}</span>
      </div>

      {indicatorId === "fdi_inflow" && <p className="my-3 text-sm">{liabilityDefinition[locale]}</p>}
      {includeSors && countrySlug === "serbia" ? <p className="mt-3 text-xs">{locale === "en" ? "The annual coverage panel applies to the registered Eurostat contract. SORS observations retain their separate definitions and comparability notes." : "年度覆盖说明对应登记的 Eurostat 数据契约；SORS 观测保留各自定义与可比性说明。"}</p> : null}
      {indicatorId !== "all" ? <HistoricalCoverage inventory={coverageInventory} error={coverageError} country={countrySlug} indicator={indicatorId} periods={countryRows.filter(r=>r.indicator===indicatorId&&r.layer!=="sors"&&r.value!==null).map(r=>String(r.year))} /> : null}
      {refreshManifest&&indicatorId!=="all"?<ObservationProvenance manifest={refreshManifest} country={countrySlug} rows={rows.map(r=>({period:String(r.year),value:r.value,unit:r.unit,status:r.status,dataset:r.layer==="sors"?"serbia_sors_annual":r.layer==="history"?"annual_history":"annual_observations",indicator:r.source_code??r.indicator,updated:r.updated_at,original:r.original_value,originalUnit:r.original_unit}))}/>:null}
      {indicatorId !== "all" ? <DataAvailabilitySummary points={countryRows.filter(r => r.indicator === indicatorId).map(r => ({ period:r.year,value:r.value,status:r.restriction ?? r.status }))} from={yearFrom === "all" ? undefined : Number(yearFrom)} to={yearTo === "all" ? undefined : Number(yearTo)} frequency="annual" unit={selectedCoverage?.unit ?? ""} onUseAvailable={() => { const years = availableYears; if(years.length) {setYearFrom(String(years[0]));setYearTo(String(years.at(-1)));setLatestOnly(false);} }} /> : null}

      {selectedCoverage ? (
        <div className="mt-5 grid gap-4" data-coverage-summary="indicator">
          <ResearchTimeSeriesChart interactive
            title={`${countryLabel} · ${indicatorName(indicatorId)}`}
            description="年度时间序列；虚线为历史描述性数据，实线为正式观测；缺失年份不连线。"
            series={[
              { id: "history", label: `${layerLabels.history}`, color: "var(--chart-muted)", dash: "6 4", points: chartRows.filter((item) => item.layer === "history").map((item) => ({ x: item.year, y: item.value, unit: item.unit, source: item.source_name, sourceUrl: item.source_url, status: item.status, breakBefore: /断点|不可比/.test(item.status) })) },
              { id: "sors", label: `${layerLabels.sors}`, color: "var(--chart-sors)", dash: "2 3", markers: true, points: chartRows.filter((item) => item.layer === "sors").map((item) => ({ x: item.year, y: item.value, unit: item.unit, source: item.source_name, sourceUrl: item.source_url, status: item.status, breakBefore: /断点|不可比/.test(item.status) })) },
              { id: "formal", label: `${layerLabels.formal}`, color: "var(--chart-accent)", markers: true, points: chartRows.filter((item) => item.layer === "formal").map((item) => ({ x: item.year, y: item.value, unit: item.unit, source: item.source_name, sourceUrl: item.source_url, status: item.status, breakBefore: /断点|不可比/.test(item.status) })) },
            ].filter((series) => series.points.length)}
            xKind="number" xLabel="年份" yLabel={selectedCoverage.unit} formatX={(value) => String(Math.round(value))} height={280}
          />
          <details className="editorial-panel p-4 text-sm"><summary className="cursor-pointer font-semibold">{locale === "en" ? "Research details: data layers and historical coverage" : "研究详情：数据层与历史覆盖"}</summary><dl className="mt-3 grid content-start gap-3">
            <div><dt className="text-xs text-[var(--muted)]">覆盖范围</dt><dd className="metric-number font-semibold">{selectedCoverage.earliest ?? "—"} → {selectedCoverage.latest ?? "—"}</dd></div>
            <div><dt className="text-xs text-[var(--muted)]">可用年份</dt><dd className="metric-number font-semibold">{selectedCoverage.available}（正式 {selectedCoverage.formalYears} · 历史 {selectedCoverage.historyYears}{selectedCoverage.sorsYears ? ` · SORS ${selectedCoverage.sorsYears}` : ""}）</dd></div>
            <div><dt className="text-xs text-[var(--muted)]">{locale === "en" ? "Missing years within published coverage" : "覆盖范围内缺失年份"}</dt><dd className="metric-number font-semibold">{selectedCoverage.missing.length ? selectedCoverage.missing.join("、") : "无"}</dd></div>
            {selectedCoverage.pending.length ? <div><dt className="text-xs text-[var(--muted)]">待接入</dt><dd className="metric-number font-semibold">{selectedCoverage.pending.join("、")}</dd></div> : null}
            <p className="text-xs leading-5 text-[var(--muted)]">缺失年份不会显示为 0；历史段从定义一致的最早官方年份开始，不跨定义断点拼接。</p>
          </dl></details>
        </div>
      ) : (
        <details className="mt-5 editorial-panel p-4" data-coverage-summary="all">
          <summary className="cursor-pointer text-sm font-semibold">覆盖概览：{coverage.length} 个指标（选择单个指标可查看完整时间序列）</summary>


          <div className="data-table-viewport mt-3" tabIndex={0} role="region" aria-label="指标覆盖概览（可滚动）">
            <table className="research-data-table w-full min-w-[640px] text-left text-sm">
              <thead><tr>{["指标", "最早 → 最新", "可用年份", locale === "en" ? "Missing or pending years (distinct)" : "缺失或待接入年份（去重）", "数据层"].map((header) => <th key={header} className="px-3 py-2">{header}</th>)}</tr></thead>
              <tbody>{coverage.map((item) => <tr key={item.id}><td className="px-3 py-2"><button type="button" className="text-left font-semibold text-[var(--accent)] hover:underline" onClick={() => setIndicatorId(item.id)}>{indicatorName(item.id)}</button></td><td className="metric-number px-3 py-2">{item.earliest ?? "—"} → {item.latest ?? "—"}</td><td className="metric-number px-3 py-2">{item.available}</td><td className="metric-number px-3 py-2">{new Set([...item.missing, ...item.pending]).size}</td><td className="px-3 py-2 text-xs">正式 {item.formalYears} · 历史 {item.historyYears}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--muted)]" data-source-scope role="status">
          {locale === "en" ? "Single-country source records" : "单国原始记录"} · {countryLabel} · {scopeYears} · <strong className="text-[var(--foreground)]">{rows.length}</strong> {locale === "en" ? "rows" : "条记录"}
          {!sourceReady && (failed ? <> · <button type="button" className="underline" onClick={()=>location.reload()}>{locale === "en" ? "Incomplete source load. Retry before exporting" : "来源读取不完整，重新加载后导出"}</button></> : locale === "en" ? " · Waiting for all selected sources…" : " · 正在读取所选来源…")}
          {needsSors && sors.state === "ready" && !sors.snapshotReady && (locale === "en" ? " · Archived source codes unavailable. Snapshot disabled." : " · 原始来源代码暂不可用，暂不提供快照。")}
        </p>
        <div className="flex flex-wrap gap-2">
          <ResearchSnapshotExport chart={indicatorId !== "all"} disabled={!sourceReady || (needsSors && !sors.snapshotReady)} create={() => ({
            title: `${countryLabel} · ${locale === "en" ? "Annual descriptive view" : "年度描述性视图"}`, view_type: "annual", page_path: "/data/", shareable_view_url: currentSnapshotUrl("/data/",{records:"1",tab:"annual",country:countrySlug,indicator:indicatorId,from:yearFrom,to:yearTo,latest:latestOnly?"1":"0",history:includeHistory?"1":"0",sors:includeSors?"1":"0",q:search,sort:sortDirection}),
            countries: [countrySlug], indicators: [...new Set(rows.map((item) => item.indicator))], filters: { country: countrySlug, indicator: indicatorId, from: yearFrom, to: yearTo, latest: latestOnly, history: includeHistory, sors: includeSors, q: search, sort: sortDirection },
            limitations: [locale === "en" ? "Historical and formal observations retain separate layers. Different definitions and units remain separate." : "历史段与正式观测并列保留各自数据层；不同定义或单位不合并。"],
            rows: rows.map((item) => ({ id: item.id, country: item.country_slug, indicator: item.indicator, period: String(item.year), value: item.value, unit: item.unit, status: item.status, layer: sourceLayers[item.layer], cross_country_comparable: item.cross_country_comparable,
              original_value: item.original_value, original_unit: item.original_unit, comparable_within_segment: item.comparable_within_segment,
              source: { institution: sourceInstitution(item.source_name, item.source_url), dataset: item.source_name, source_url: item.source_url, source_code: item.layer === "sors" ? sors.series?.find((series) => series.key === item.source_code)?.original_code ?? item.source_code : item.source_code, updated_at: item.updated_at, unit: item.unit, original_unit: item.original_unit ?? undefined, reliability: item.reliability, status: item.status, source_layer: sourceLayers[item.layer] } })),
          })} />
          <button type="button" disabled={!sourceReady} onClick={downloadCurrentView} className="rounded disabled:opacity-50 disabled:cursor-not-allowed border border-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent)]">下载当前筛选结果（CSV）</button>
          <a href={`${basePath}/research-data/observations.csv`} className="rounded border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold">下载全部观测数据（CSV）</a>
          <a href={`${basePath}/research-data/${getResearchPackageFilename()}`} className="rounded-full cta-dark px-4 py-2 text-sm font-semibold">下载完整研究数据包（ZIP）</a>
        </div>
      </div>

      <div className="data-table-desktop data-table-viewport mt-5" tabIndex={0} role="region" aria-label="年度观测表（可滚动）">
        <table className="research-data-table w-full min-w-[980px] text-left text-sm">
          <thead><tr>{["指标", "年份", "数值", "单位", "数据层", "来源", "状态", "更新时间", "引用"].map((header) => <th key={header} className="px-3 py-3">{header}</th>)}</tr></thead>
          <tbody>{tableRows.map((item) => <tr key={item.id}><td className="px-3 py-3 font-semibold" title={item.indicator === "fdi_inflow" ? liabilityDefinition[locale] : undefined}>{indicatorName(item.indicator)}<span className="mt-1 block font-mono text-[10px] font-normal text-[var(--muted)]">{item.indicator}</span></td><td className="metric-number px-3 py-3">{item.year}</td><td className="metric-number px-3 py-3 font-semibold">{displayValue(item)}</td><td className="px-3 py-3">{item.unit}</td><td className="px-3 py-3">{layerBadge(item.layer)}{comparabilityNote(item)}</td><td className="px-3 py-3"><a href={item.source_url} target="_blank" rel="noreferrer" className="font-semibold text-[var(--accent)] hover:underline">{item.source_name}</a><span className="mt-1 block text-[10px] text-[var(--muted)]">{item.reliability} 级</span></td><td className="px-3 py-3">{item.status}</td><td className="metric-number px-3 py-3 text-xs">{item.updated_at || "—"}</td><td className="px-3 py-3"><CopyCitationButton text={citationFor(item)} /><NotebookCollect create={() => collectObservation(item)} /></td></tr>)}</tbody>
        </table>
      </div>
      {rows.length > DESKTOP_ROW_LIMIT ? <div className="data-table-desktop mt-3 flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]" data-annual-table-limit={showAllRows ? "all" : DESKTOP_ROW_LIMIT}>
        {showAllRows ? <span>表格显示全部 {rows.length} 条。</span> : <span>表格显示前 {DESKTOP_ROW_LIMIT} 条；完整 {rows.length} 条可展开或下载 CSV。</span>}
        <button type="button" className="rounded border border-[var(--line)] px-3 py-1 font-semibold text-[var(--accent)]" onClick={() => setExpandedView(showAllRows ? null : viewKey)}>{showAllRows ? <>仅显示前 {DESKTOP_ROW_LIMIT} 条</> : <>显示全部 {rows.length} 条</>}</button>
      </div> : null}

      <div className="data-card-mobile mt-5 grid gap-3">
        {rows.slice(0, MOBILE_CARD_LIMIT).map((item) => <article key={item.id} className="editorial-panel p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold" title={item.indicator === "fdi_inflow" ? liabilityDefinition[locale] : undefined}>{indicatorName(item.indicator)}</h3><p className="mt-1 text-xs text-[var(--muted)]">{item.year} · {item.unit}</p></div><p className="metric-number font-semibold text-[var(--accent)]">{displayValue(item)}</p></div><div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3 text-xs"><a href={item.source_url} target="_blank" rel="noreferrer" className="font-semibold text-[var(--accent)]">{item.source_name}</a>{layerBadge(item.layer)}<span>{item.status}</span></div><div className="mt-2 flex justify-end"><CopyCitationButton text={citationFor(item)} /><NotebookCollect create={() => collectObservation(item)} /></div></article>)}
        {rows.length > MOBILE_CARD_LIMIT ? <p className="text-xs text-[var(--muted)]">移动端显示前 {MOBILE_CARD_LIMIT} 条；完整 {rows.length} 条请缩小年份范围或下载 CSV。</p> : null}
      </div>

      {rows.length ? <SourceAttributionNote className="mt-3" sources={[...new Set(rows.flatMap((item) => [item.source_name, item.source_url]))]} /> : null}

      {!rows.length ? <p className="mt-5 border-y border-[var(--line)] py-8 text-center text-sm text-[var(--muted)]">当前筛选条件没有观测值；缺失记录不会显示为 0。</p> : null}
        </>
      )}

    </section>}</LocalizedContent>
  );
}

export function DataExplorerV11({catalog,...props}: Omit<Parameters<typeof LegacyDataExplorer>[0], "refreshManifest"> & {catalog:ComparisonCatalog}) {
 const en=useLocale()==='en';
 const [advanced,setAdvanced]=useState(false);
 useEffect(()=>{
  const restore=()=>setAdvanced(new URLSearchParams(location.search).get("records")==="1");
  restore();
  window.addEventListener("popstate",restore);
  return()=>window.removeEventListener("popstate",restore);
 },[]);
 function showRecords(open:boolean) {
  setAdvanced(open);
  if(open)setManifestFailed(false);
  const url=new URL(location.href);
  if(open)url.searchParams.set("records","1");else url.searchParams.delete("records");
  if(url.href!==location.href)window.history.replaceState(null,"",url);
 }
 // Source provenance is large and only needed in the collapsed source-records section, so it is fetched when that section first opens.
 const [manifest,setManifest]=useState<RefreshManifest|null>(null),[manifestFailed,setManifestFailed]=useState(false);
 useEffect(()=>{if(!advanced||manifest)return;const controller=new AbortController();
  fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/source-provenance.json`,{signal:controller.signal}).then(response=>{if(!response.ok)throw Error("source-provenance.json");return response.json();}).then((data:RefreshManifest)=>setManifest(data)).catch(()=>{if(!controller.signal.aborted)setManifestFailed(true);});
  return()=>controller.abort();},[advanced,manifest]);
 const search = useSyncExternalStore(subscribeToNavigation, () => location.search, () => "");
 const tab = new URLSearchParams(search).get("tab");
 const resourceGroup = tab === "energy" || tab === "eu_funding" ? tab : null;
 const fdiOpen = tab === "fdi", fatsOpen = tab === "fats", tradeOpen = tab === "trade", figaroOpen = tab === "figaro";
 const exportProvenance=()=>{if(!manifest)return;const u=URL.createObjectURL(new Blob([JSON.stringify(manifest,null,2)],{type:"application/json;charset=utf-8"}));const a=document.createElement("a");a.href=u;a.download="atlas-source-provenance.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 return <><nav className="data-groups mt-4 flex flex-wrap" aria-label={en ? "Data groups" : "数据组"}>
   <a className="research-tab" aria-current={fdiOpen || fatsOpen || tradeOpen || figaroOpen || resourceGroup ? undefined : "page"} href={en ? "/en/data/" : "/data/"}>{en ? "Economic observations" : "经济观测"}</a>
   <a className="research-tab" aria-current={fdiOpen ? "page" : undefined} href="?tab=fdi">{en ? "Foreign direct investment (FDI)" : "外国直接投资（FDI）"}</a>
   <a className="research-tab" aria-current={fatsOpen ? "page" : undefined} href="?tab=fats">{en ? "Foreign-controlled enterprises (FATS)" : "外资控制企业（FATS）"}</a>
   <a className="research-tab" aria-current={tradeOpen ? "page" : undefined} href="?tab=trade">{en ? "Product trade (Comext)" : "商品贸易结构（Comext）"}</a>
   <a className="research-tab" aria-current={figaroOpen ? "page" : undefined} href="?tab=figaro">{en ? "Value added (FIGARO)" : "增加值（FIGARO）"}</a>
   <a className="research-tab" aria-current={tab === "energy" ? "page" : undefined} href="?tab=energy">{en ? "Energy" : "能源"}</a>
   <a className="research-tab" aria-current={tab === "eu_funding" ? "page" : undefined} href="?tab=eu_funding">{en ? "EU funding" : "欧盟资金"}</a>
 </nav>{resourceGroup ? <EnergyFundingExplorer group={resourceGroup} locale={en?"en":"zh-CN"} countries={props.countries} search={search}/> : figaroOpen ? <FigaroExplorer countries={props.countries} search={search}/> : tradeOpen ? <TradeProductExplorer countries={props.countries} search={search}/> : fatsOpen ? <FatsExplorer countries={props.countries} search={search}/> : fdiOpen ? <FdiExplorer countries={props.countries}/> : <><NationalComparisonWorkspace catalog={catalog} countries={props.countries} indicators={props.indicators} observations={props.observations} discovery/><details className="mt-8" open={advanced} onToggle={e=>showRecords(e.currentTarget.open)}><summary className="cursor-pointer font-semibold">{en?'Original source records and existing research exports':'原始来源记录与既有研究导出'}</summary>{advanced?<><div className="mt-4 flex flex-wrap gap-4 text-sm"><button type="button" className="research-tab" data-technical-provenance-export disabled={!manifest} onClick={exportProvenance}>{en?"Download source provenance and approved refresh records (JSON)":"下载来源证据与已批准更新记录（JSON）"}</button><a className="underline" href="https://github.com/hui-sallai/central-europe-political-atlas/blob/main/src/data/data-refresh/refresh_ledger.jsonl">{en?"Technical refresh ledger":"技术更新台账"}</a></div>{manifestFailed&&!manifest?<p className="mt-3 text-sm" role="status" data-provenance-load-failed>{en?"Source provenance could not be loaded; observations remain viewable. This is not evidence that the records are missing.":"来源证据读取失败；观测值仍可查看，这不表示来源记录不存在。"}</p>:!manifest?<p className="mt-3 text-sm text-[var(--muted)]" role="status" data-provenance-loading>{en?"Loading source provenance…":"正在读取来源证据…"}</p>:null}<LegacyDataExplorer {...props} refreshManifest={manifest??undefined}/></>:null}</details></>}</>;
}
