"use client";

import { useMemo, useState } from "react";
import type { Locale } from "@/i18n/config";
import { localeNumber } from "@/i18n/config";
import { balancedCountries, betaConvergence, sigmaSeries } from "@/lib/convergence";
import { compactPeriods } from "@/lib/historicalCoverage";
import type { WorkspaceSelection } from "./workspaceLinks";
import type { ConvergenceInputs } from "@/components/workspaceAnalyses";
import { ResearchTimeSeriesChart, type ChartSeries } from "./ResearchTimeSeriesChart";

const lineColors = ["var(--accent)", "var(--chart-accent)", "var(--chart-sors)", "var(--chart-muted)", "var(--chart-faint)"];
const lineDashes = [undefined, "6 3", "2 3", "8 3 2 3", "1 2"];

export function ConvergencePanel({ inputs, countries, selection, locale }: { inputs: ConvergenceInputs; selection: WorkspaceSelection; countries: { id: string; name: string }[]; locale: Locale }) {
  const en = locale === "en";
  const name = (slug: string) => countries.find((item) => item.id === slug)?.name ?? slug;
  const end = Math.max(...inputs.pps.map((row) => row.year));
  // Each start year that changes the balanced set of countries (at least three) becomes an option.
  const starts = useMemo(() => {
    const options: { year: number; countries: string[] }[] = [];
    const years = [...new Set(inputs.pps.map((row) => row.year))].sort((a, b) => a - b);
    for (const year of years) {
      const set = balancedCountries(inputs.pps, year, end);
      if (set.length >= 3 && end - year >= 3 && !options.some((option) => option.countries.join() === set.join())) options.push({ year, countries: set });
    }
    return options;
  }, [inputs.pps, end]);
  const [start, setStart] = useState(() => starts.find((option) => option.countries.length >= 8)?.year ?? starts[0]?.year ?? end);
  const chosen = starts.find((option) => option.year === start) ?? starts[0];
  const sigma = chosen ? sigmaSeries(inputs.pps, chosen.countries, chosen.year, end) : [];
  const beta = chosen ? betaConvergence(inputs.pps, chosen.countries, chosen.year, end) : null;
  const excluded = [...new Set(inputs.pps.map((row) => row.country))].filter((country) => !chosen?.countries.includes(country)).sort();
  const first = sigma[0], last = sigma.at(-1);
  const fixed = (value: number | undefined, digits = 2) => localeNumber(value ?? null, locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const whole = (value: number) => localeNumber(value, locale, { maximumFractionDigits: 0 });

  const regionalSeries: ChartSeries[] = inputs.regional.map((entry, index) => ({
    id: entry.country, label: `${name(entry.country)} (${entry.regions})`, color: lineColors[index % lineColors.length], dash: lineDashes[index % lineDashes.length],
    points: entry.points.map((point, i) => ({ x: point.year, y: point.index, breakBefore: i > 0 && point.year !== entry.points[i - 1].year + 1 })),
  }));

  const selected = selection.countries.map(country => {
    const entry = inputs.regional.find(series => series.country === country);
    const points = entry?.points.filter(point => point.year >= selection.from && point.year <= selection.to) ?? [];
    return {country, regions:entry?.regions, points, years:entry?.points.map(p => String(p.year)) ?? []};
  });
  // Show the actual intersection, including internal gaps. Never trim a country's own series.
  const overlapping = selected.length > 1
    ? selected[0].years.filter(year => selected.every(row => row.years.includes(year))) : [];
  const inRange = overlapping.filter(year => +year >= selection.from && +year <= selection.to);
  const selectedSeries: ChartSeries[] = selected.filter(row => row.points.length > 0).map((row, i) => ({
    id: row.country, label: name(row.country), color: lineColors[i], dash: lineDashes[i], markers: true,
    points: row.points.map((point, index) => ({
      x:point.year, y:point.index,
      breakBefore: index > 0 && point.year !== row.points[index - 1].year + 1,
    })),
  }));

  const availableYears = [...new Set(selectedSeries.flatMap(series => series.points.map(point => Number(point.x))))].sort((a, b) => a - b);
  const tickStride = Math.max(1, Math.ceil((availableYears.length - 1) / 4));
  const yearTicks = availableYears.filter((_, i) => i % tickStride === 0 || i === availableYears.length - 1);

  return (
    <section className="editorial-section mt-8" aria-labelledby="convergence-title" data-workspace-convergence>
      <h2 id="convergence-title" className="text-xl font-semibold">{en ? "Regional differences in GDP per capita" : "区域人均 GDP 差距"}</h2>
      {(selected.length > 1 || selected.some(row => row.points.length !== row.years.length || !row.points.length)) &&
        <div className="mt-2 text-sm leading-6 text-[var(--muted)]" data-regional-coverage role="status">
          <p>{en ? "Available index years" : "指数可用年份"} · {selected.map(row =>
            name(row.country) + " " + (row.years.length ? compactPeriods(row.years) : en ? "not covered" : "暂无覆盖")
          ).join(" / ")}</p>
          {selected.length > 1 && <p className="font-medium text-[var(--ink)]">
            {inRange.length ? (en ? "Shared years in this period" : "所选期间共同年份") + " · " + compactPeriods(inRange)
              : overlapping.length ? (en ? "No overlap in this period. Shared years outside it" : "所选期间无重叠，其他共同年份") + " · " + compactPeriods(overlapping)
              : en ? "No shared years. Available country histories are shown separately." : "没有共同年份，仅展示各国已有记录。"}
          </p>}
        </div>}
      <div className="mt-3 space-y-2" aria-live="polite">
        {selected.map(row => {
          const first = row.points[0], last = row.points.at(-1);
          return <p key={row.country} data-regional-result={row.country}>
            <strong>{name(row.country)}</strong>{" · "}
            {first && last ? <>
              {first.year !== last.year && <>{first.year}: {fixed(first.index, 3)} → </>}
              {last.year}: <strong className="metric-number">{fixed(last.index, 3)}</strong>
              {" · "}{en ? `${row.regions} regions` : `${row.regions} 个区域`}
            </> : (en ? `No comparable regional series for ${selection.from}–${selection.to}.` : `${selection.from}–${selection.to} 年无可比的区域差距数据。`)}
          </p>;
        })}
      </div>
      {selectedSeries.length > 0 && <>
        <p className="mt-2 text-sm text-[var(--muted)]">{en ? "A higher Williamson index means wider differences in regional GDP per capita, weighted by population." : "Williamson 指数越高，表示按人口加权的区域人均 GDP 差距越大。"}</p>
        <ResearchTimeSeriesChart className="mt-4 max-w-4xl max-sm:[&_svg[data-chart]]:min-w-0 max-sm:[&_svg[data-chart]_text]:text-[20px]" xTickValues={yearTicks} title={en ? "Regional GDP per capita dispersion" : "区域人均 GDP 差距变化"}
          xKind="number" xLabel={en ? "Year" : "年份"} yLabel={en ? "Williamson index" : "Williamson 指数"} includeZero series={selectedSeries} formatY={value => fixed(value, 3)}/>
      </>}
      <details className="mt-5 border-t border-[var(--line)] pt-3" data-convergence-all-countries>
        <summary className="cursor-pointer font-semibold">{en ? "Compare all countries with comparable data" : "查看所有有可比数据的国家"}</summary>
      <div className="mt-4">
        <h3 className="text-lg font-semibold">{en ? "Across countries · GDP per capita (PPS)" : "国家之间 · 人均 GDP（购买力标准）"}</h3>
        <label className="mt-3 block max-w-xs text-sm font-semibold">{en ? "From" : "起始年份"}
          <select className="field-control mt-2" value={chosen?.year ?? ""} onChange={(event) => setStart(Number(event.target.value))} data-convergence-start>
            {starts.map((option) => <option key={option.year} value={option.year}>{option.year}–{end} · {en ? `${option.countries.length} countries` : `${option.countries.length} 国`}</option>)}
          </select>
        </label>
        {chosen && first && last ? <>
          <dl className="mt-5 grid gap-x-10 gap-y-4 sm:grid-cols-3">
            <div><dt className="text-sm text-[var(--muted)]">{en ? "Coefficient of variation" : "变异系数"}</dt><dd className="metric-number mt-1 text-2xl font-semibold">{fixed(first.cv)} → {fixed(last.cv)}</dd></div>
            <div><dt className="text-sm text-[var(--muted)]">{en ? "Highest ÷ lowest" : "最高 ÷ 最低"}</dt><dd className="metric-number mt-1 text-2xl font-semibold">{fixed(first.maxMinRatio, 1)} → {fixed(last.maxMinRatio, 1)}</dd></div>
            <div><dt className="text-sm text-[var(--muted)]">{en ? "β slope (growth on initial level)" : "β 斜率（增长对初始水平）"}</dt><dd className="metric-number mt-1 text-2xl font-semibold">{beta ? fixed(beta.slope) : "—"}</dd></div>
          </dl>
          <ResearchTimeSeriesChart className="mt-6" title={en ? `Dispersion of GDP per capita (PPS), ${chosen.year}–${end}` : `人均 GDP（购买力标准）的离散程度，${chosen.year}–${end}`} xKind="number" xLabel={en ? "Year" : "年份"} yLabel={en ? "Coefficient of variation" : "变异系数"} includeZero series={[{ id: "cv", label: en ? "Coefficient of variation" : "变异系数", color: "var(--accent)", points: sigma.map((point) => ({ x: point.year, y: point.cv })) }]} formatY={(value) => fixed(value)} />
          <div className="mt-5 overflow-x-auto" role="region" tabIndex={0} aria-label={en ? "Country growth table (scrollable)" : "各国增长表（可横向滚动）"}>
            <table className="w-full min-w-[340px] text-left text-sm">
              <thead><tr><th scope="col" className="py-2">{en ? "Country" : "国家"}</th><th scope="col" className="py-2 text-right">{chosen.year}</th><th scope="col" className="py-2 text-right">{end}</th><th scope="col" className="py-2 text-right">{en ? "Average growth per year" : "年均增长"}</th></tr></thead>
              <tbody>{(beta?.points ?? []).slice().sort((a, b) => a.initial - b.initial).map((point) => (
                <tr key={point.country} className="border-t border-[var(--line)]"><th scope="row" className="py-2 font-normal">{name(point.country)}</th><td className="metric-number py-2 text-right">{whole(point.initial)}</td><td className="metric-number py-2 text-right">{whole(point.final)}</td><td className="metric-number py-2 text-right">{fixed(point.averageGrowth, 1)}%</td></tr>
              ))}</tbody>
            </table>
          </div>
          {excluded.length ? <p className="mt-3 text-sm text-[var(--muted)]">{en ? `Not included (no value for every year since ${chosen.year}): ${excluded.map(name).join(", ")}.` : `未纳入（${chosen.year} 年以来并非每年都有数值）：${excluded.map(name).join("、")}。`}</p> : null}
        </> : null}
      </div>

      <div className="mt-10">
        <h3 className="text-lg font-semibold">{en ? "Within countries · regional GDP per capita" : "国家内部 · 区域人均 GDP"}</h3>
        {regionalSeries.length ? <ResearchTimeSeriesChart className="mt-4" legend title={en ? "Population-weighted dispersion across regions (Williamson index)" : "区域间的人口加权离散程度（Williamson 指数）"} xKind="number" xLabel={en ? "Year" : "年份"} yLabel={en ? "Williamson index" : "Williamson 指数"} includeZero series={regionalSeries} formatY={(value) => fixed(value)} /> : null}
        {inputs.regionalUnavailable.length ? <p className="mt-3 text-sm text-[var(--muted)]">{en ? `Not shown (fewer than two years in which every region is comparable): ${inputs.regionalUnavailable.map(name).join(", ")}.` : `未显示（所有区域均可比的年份不足两年）：${inputs.regionalUnavailable.map(name).join("、")}。`}</p> : null}
      </div>

      </details>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-semibold">{en ? "How these are calculated" : "计算方法"}</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--muted)]">
          <li>{en ? "Countries enter only with a value in every year of the window, so the set never changes inside it." : "只有窗口内每年都有数值的国家才纳入，窗口内比较的国家集合不变。"}</li>
          <li>{en ? "Coefficient of variation: standard deviation ÷ mean, unweighted. β slope: least-squares line of average annual log growth on the log of the starting level; negative means lower starting levels grew faster. With so few countries it is a description, not an estimate." : "变异系数：标准差 ÷ 均值（不加权）。β 斜率：年均对数增长对起始水平对数的最小二乘直线；负值表示起点较低的国家增长更快。国家数量很少，仅作描述，不是估计。"}</li>
          <li>{en ? "Williamson index: population-weighted coefficient of variation of regional GDP per capita (euro), only in years when every region of the country is comparable across NUTS versions." : "Williamson 指数：区域人均 GDP（欧元）的人口加权变异系数，只使用该国所有区域在 NUTS 版本间均可比的年份。"}</li>
        </ul>
      </details>
    </section>
  );
}
