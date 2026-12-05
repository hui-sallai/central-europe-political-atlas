"use client";

import { useState } from "react";
import type { Locale } from "@/i18n/config";
import { localeNumber } from "@/i18n/config";
import type { DebtCountry } from "@/components/workspaceAnalyses";

type Part = { key: "deficit" | "growth" | "stockFlow" | "other"; color: string };

const WIDTH = 760, HEIGHT = 280, M = { top: 16, right: 12, bottom: 34, left: 44 };

export function DebtDynamicsPanel({ data, countries, locale, initialCountry = "hungary" }: { data: DebtCountry[]; countries: { id: string; name: string }[]; locale: Locale; initialCountry?: string }) {
  const en = locale === "en";
  const [country, setCountry] = useState(data.some((entry) => entry.country === initialCountry) ? initialCountry : data[0]?.country);
  const entry = data.find((item) => item.country === country);
  const name = (slug: string) => countries.find((item) => item.id === slug)?.name ?? slug;
  const labels = {
    deficit: en ? "Deficit" : "赤字",
    growth: en ? "Nominal GDP growth" : "名义 GDP 增长",
    stockFlow: en ? "Stock-flow and other" : "存量流量调整及其他",
    other: en ? "Growth, stock-flow and other" : "增长、存量流量调整及其他",
    change: en ? "Change in debt ratio" : "债务率变化",
  };
  const signed = (value: number | null) => value === null ? "—" : `${value > 0 ? "+" : ""}${localeNumber(value, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
  if (!entry) return null;
  const rows = entry.rows;
  const parts = (row: (typeof rows)[number]): { part: Part; value: number }[] => row.growth === null
    ? [{ part: { key: "deficit", color: "var(--chart-accent)" }, value: row.deficit }, { part: { key: "other", color: "var(--chart-faint)" }, value: row.other }]
    : [{ part: { key: "deficit", color: "var(--chart-accent)" }, value: row.deficit }, { part: { key: "growth", color: "var(--chart-sors)" }, value: row.growth }, { part: { key: "stockFlow", color: "var(--chart-faint)" }, value: row.stockFlow ?? 0 }];
  const stacks = rows.map((row) => {
    let up = 0, down = 0;
    return { row, bars: parts(row).map(({ part, value }) => { const from = value >= 0 ? up : down; if (value >= 0) up += value; else down += value; return { part, value, from, to: from + value }; }), up, down };
  });
  const top = Math.max(1, ...stacks.map((stack) => Math.max(stack.bars.reduce((t, b) => Math.max(t, b.to, b.from), 0), stack.row.change)));
  const bottom = Math.min(-1, ...stacks.map((stack) => Math.min(stack.bars.reduce((t, b) => Math.min(t, b.to, b.from), 0), stack.row.change)));
  const firstYear = rows[0]?.year ?? 0, lastYear = rows.at(-1)?.year ?? 0, span = Math.max(1, lastYear - firstYear + 1);
  const plotW = WIDTH - M.left - M.right, plotH = HEIGHT - M.top - M.bottom, band = plotW / span;
  const x = (year: number) => M.left + (year - firstYear) * band;
  const y = (value: number) => M.top + (top - value) / (top - bottom) * plotH;
  const step = Math.ceil((top - bottom) / 6 / 5) * 5 || 5;
  const ticks: number[] = []; for (let v = Math.ceil(bottom / step) * step; v <= top; v += step) ticks.push(v);
  const yearStep = span > 20 ? 5 : span > 10 ? 2 : 1;
  const legend: Part["key"][] = rows.some((row) => row.growth !== null) ? (rows.some((row) => row.growth === null) ? ["deficit", "growth", "stockFlow", "other"] : ["deficit", "growth", "stockFlow"]) : ["deficit", "other"];
  const legendColor: Record<Part["key"], string> = { deficit: "var(--chart-accent)", growth: "var(--chart-sors)", stockFlow: "var(--chart-faint)", other: "var(--chart-faint)" };
  const seam = entry.gaps.filter((gap) => gap.reason === "vintage_seam").map((gap) => gap.year);

  return (
    <section className="editorial-section mt-8" aria-labelledby="debt-dynamics-title" data-workspace-debt-dynamics>
      <h2 id="debt-dynamics-title" className="text-2xl font-semibold">{en ? "What moved the debt ratio" : "债务率变化的来源"}</h2>
      <label className="mt-4 block max-w-xs text-sm font-semibold">{en ? "Country" : "国家"}
        <select className="field-control mt-2" value={country} onChange={(event) => setCountry(event.target.value)} data-debt-country>
          {data.map((item) => <option key={item.country} value={item.country}>{name(item.country)}</option>)}
        </select>
      </label>
      <figure className="mt-5">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full" role="img" aria-label={en ? `${name(entry.country)}: annual change in the government debt ratio and its parts, ${firstYear}–${lastYear}, percentage points of GDP` : `${name(entry.country)}：${firstYear}–${lastYear} 年政府债务率的年度变化及其组成，单位为 GDP 百分点`}>
          {ticks.map((tick) => <g key={tick}><line x1={M.left} x2={WIDTH - M.right} y1={y(tick)} y2={y(tick)} stroke="var(--line)" strokeWidth={tick === 0 ? 1.5 : 1} /><text x={M.left - 6} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{tick}</text></g>)}
          {stacks.map(({ row, bars }) => (
            <g key={row.year}>
              {bars.map((bar) => <rect key={bar.part.key} x={x(row.year) + band * 0.18} width={band * 0.64} y={y(Math.max(bar.from, bar.to))} height={Math.max(0, Math.abs(y(bar.from) - y(bar.to)))} fill={bar.part.color}><title>{`${row.year} · ${labels[bar.part.key]}: ${signed(bar.value)}`}</title></rect>)}
              <circle cx={x(row.year) + band / 2} cy={y(row.change)} r={3.2} fill="var(--ink)"><title>{`${row.year} · ${labels.change}: ${signed(row.change)}`}</title></circle>
            </g>
          ))}
          {seam.map((year) => <line key={year} x1={x(year) + band / 2} x2={x(year) + band / 2} y1={M.top} y2={HEIGHT - M.bottom} stroke="var(--muted)" strokeDasharray="2 3" />)}
          {Array.from({ length: span }, (_, i) => firstYear + i).filter((year) => (year - firstYear) % yearStep === 0).map((year) => <text key={year} x={x(year) + band / 2} y={HEIGHT - M.bottom + 16} textAnchor="middle" fontSize="11" fill="var(--muted)">{year}</text>)}
        </svg>
        <figcaption className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--muted)]">
          {legend.map((key) => <span key={key} className="inline-flex items-center gap-2"><span aria-hidden className="inline-block h-3 w-3" style={{ background: legendColor[key] }} />{labels[key]}</span>)}
          <span className="inline-flex items-center gap-2"><span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--ink)]" />{labels.change}</span>
        </figcaption>
      </figure>
      <details className="mt-5 text-sm">
        <summary className="cursor-pointer font-semibold">{en ? "Values (percentage points of GDP)" : "数值（GDP 百分点）"}</summary>
        <div className="mt-3 overflow-x-auto" role="region" tabIndex={0} aria-label={en ? "Debt decomposition table (scrollable)" : "债务分解表（可横向滚动）"}>
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead><tr><th scope="col" className="py-2">{en ? "Year" : "年份"}</th><th scope="col" className="py-2 text-right">{en ? "Debt, % GDP" : "债务，% GDP"}</th><th scope="col" className="py-2 text-right">{labels.change}</th><th scope="col" className="py-2 text-right">{labels.deficit}</th><th scope="col" className="py-2 text-right">{labels.growth}</th><th scope="col" className="py-2 text-right">{labels.stockFlow}</th></tr></thead>
            <tbody>{rows.slice().reverse().map((row) => (
              <tr key={row.year} className="border-t border-[var(--line)]"><th scope="row" className="py-2 font-normal">{row.year}</th><td className="metric-number py-2 text-right">{localeNumber(row.debt, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td><td className="metric-number py-2 text-right">{signed(row.change)}</td><td className="metric-number py-2 text-right">{signed(row.deficit)}</td><td className="metric-number py-2 text-right">{signed(row.growth)}</td><td className="metric-number py-2 text-right">{row.growth === null ? signed(row.other) : signed(row.stockFlow)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </details>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-semibold">{en ? "How this is calculated" : "计算方法"}</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--muted)]">
          <li>{en ? "Change in gross debt (% GDP) = deficit (% GDP) + everything else. It is an accounting identity on published Eurostat ratios, not an explanation of why debt changed." : "总债务率变化（% GDP）= 赤字（% GDP）+ 其他所有因素。这是对 Eurostat 公布比率的会计恒等式，不解释债务变化的原因。"}</li>
          <li>{en ? "Where the country used the euro in both years, nominal GDP growth is separated out: −debt(t−1) × g ÷ (1 + g). Elsewhere GDP in euro mixes in exchange-rate changes, so growth stays inside “other”." : "两年都使用欧元的国家，会单独列出名义 GDP 增长效应：−债务(t−1) × g ÷ (1 + g)。其他国家的欧元 GDP 含汇率变动，增长效应留在“其他”中。"}</li>
          <li>{en ? `Years up to 2020 and from 2021 come from different published vintages; the change across that seam is not computed${seam.length ? ` (${seam.join(", ")})` : ""}. Inputs are rounded to 0.1, so the remainder carries rounding.` : `2020 年及以前与 2021 年起的数据来自不同发布版本，跨越该接缝的变化不计算${seam.length ? `（${seam.join("、")}）` : ""}。输入保留一位小数，余项包含舍入误差。`}</li>
        </ul>
      </details>
    </section>
  );
}
