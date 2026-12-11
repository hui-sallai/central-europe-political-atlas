"use client";

import { growthCredit, worldBankTerms } from "@/lib/atlasModels/attribution";
import { useEffect, useMemo, type FormEvent } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { runGrowthEmployment, type GrowthEmploymentObservation } from "@/lib/atlasModels/growthEmployment";
import { niceTicks } from "./ResearchTimeSeriesChart";
import { MethodResultDownload } from "./MethodResultDownload";
import { atlasModels } from "@/lib/atlasModels/catalog";
import { useQuestionAnchor } from "./useQuestionAnchor";
import { useScenarioParameters } from "./useScenarioParameters";
import { panelGate } from "@/lib/panelData";
import type { Country } from "@/types/Country";

interface Props {
  records: GrowthEmploymentObservation[];
  countries: Country[];
}

type Estimate = ReturnType<typeof runGrowthEmployment>;

export function AtlasGrowthForm({ records, countries }: Props) {
  const anchor = useQuestionAnchor("growth-question");
  const locale = useLocale();
  const en = locale === "en";
  const rawYears = [...new Set(records.map(row => row.year))].sort((a, b) => a - b);
  const years = rawYears.filter(year => rawYears.includes(year - 1));
  const { query, update } = useScenarioParameters();
  const requestedFrom = query.get("growth_from") ?? String(years[0]);
  const requestedTo = query.get("growth_to") ?? String(years.at(-1));
  const inPeriod = years.filter(year => year >= Number(requestedFrom) && year <= Number(requestedTo));
  const startYear = inPeriod[0];
  const endYear = inPeriod[inPeriod.length - 1];
  const clipped = inPeriod.length > 0 && (startYear !== Number(requestedFrom) || endYear !== Number(requestedTo));

  const options = useMemo(() => {
    const available = new Set(records.map(row => row.country));
    return countries.filter(country => available.has(country.slug));
  }, [countries, records]);
  const countryParam = query.get("growth_countries");
  const selection = useMemo(() => countryParam === null ? options.map(c => c.slug)
    : countryParam.split(",").filter(Boolean), [countryParam, options]);
  const run = query.get("run");
  const origin = countries.find(c => c.slug === query.get("country"));
  useEffect(() => {
    if (run === null) update({ run: "1" });
  }, [run, update]);

  function edit(fields: Record<string, string>) {
    update({ ...fields, run: "0" }, run === "1" ? "push" : "replace");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update({ run: "1", growth_countries: selection.join(","), growth_from: requestedFrom, growth_to: requestedTo });
  }

  const { estimate, error } = useMemo((): { estimate?: Estimate; error?: string } => {
    if (new Set(selection).size !== selection.length || selection.some(slug => !options.some(c => c.slug === slug))) {
      return {error: en ? "The link contains an unknown or repeated country. Choose a valid country sample." : "链接包含无效或重复的国家，请重新选择样本。"};
    }
    if (run !== "1") return {};
    if (selection.length < panelGate.minimum_countries) {
      return {error: en ? `Select at least ${panelGate.minimum_countries} countries.` : `请至少选择 ${panelGate.minimum_countries} 个国家。`};
    }
    if (startYear === undefined || endYear === undefined || endYear - startYear + 1 < panelGate.minimum_years) {
      return {error: en ? `Choose a period of at least ${panelGate.minimum_years} years.` : `请选择至少 ${panelGate.minimum_years} 年的时期。`};
    }
    try {
      return {estimate: runGrowthEmployment(records, { countries: selection, startYear, endYear })};
    } catch {
      return {error: en ? "An estimate is unavailable for this sample. Try more countries or a longer period." : "当前样本无法估计。可增加国家或延长时期后再试。"};
    }
  }, [records, selection, startYear, endYear, options, run, en]);

  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 3, maximumFractionDigits: 3, signDisplay: "exceptZero" });
  const smallNumber = new Intl.NumberFormat(locale, { maximumSignificantDigits: 3, signDisplay: "exceptZero" });
  const signed = (value: number) => (value !== 0 && Math.abs(value) < 0.001 ? smallNumber : number)
    .format(value).replace("-", "−");

  return (
    <section id="growth-question" tabIndex={-1} ref={anchor} className="mt-6 max-w-3xl scroll-mt-4">
      <h2 className="text-xl font-semibold">{en
        ? "In the selected countries and years, how did unemployment rates change when GDP grew faster?"
        : "在所选国家和年份，GDP 增长较快时，失业率的年度变化有何不同？"}</h2>
      <p className="my-3 text-sm">{en ? "Country and year fixed-effects regression" : "国家和年份固定效应回归"}
        {origin && (en ? ` · Topic country: ${origin.name}` : ` · 专题国家：${origin.name_zh}`)}
        {en ? ` · At least ${panelGate.minimum_countries} countries and ${panelGate.minimum_years} years`
          : ` · 至少 ${panelGate.minimum_countries} 国、${panelGate.minimum_years} 年`}</p>
      {(clipped || !inPeriod.length) && <p className="mb-3 text-sm" role="status">{en
        ? `Selected period: ${requestedFrom}–${requestedTo}. ${inPeriod.length ? "Matched annual changes cover " + startYear + "–" + endYear + "." : "There are no matched annual changes in that range."}`
        : `所选时期为 ${requestedFrom}–${requestedTo}。${inPeriod.length ? "有配对年度变化的时期为 " + startYear + "–" + endYear + "。" : "此范围没有配对的年度变化。"}`}</p>}
      <form onSubmit={submit}>
        <details className="mb-4">
          <summary className="w-fit cursor-pointer py-2 font-semibold">
            {en ? `Countries (${selection.length} selected)` : `国家（已选 ${selection.length} 个）`}
          </summary>
          <fieldset className="grid grid-cols-2 gap-x-3 py-2 sm:grid-cols-3">
            <legend className="sr-only">{en ? "Countries" : "国家"}</legend>
            {options.map(country => (
              <label key={country.slug} className="flex items-center gap-2 py-2 text-sm">
                <input type="checkbox" checked={selection.includes(country.slug)}
                  onChange={event => edit({ growth_countries: options.filter(c =>
                    c.slug === country.slug ? event.target.checked : selection.includes(c.slug)).map(c => c.slug).join(",") })} />
                {en ? country.name : country.name_zh}
              </label>
            ))}
          </fieldset>
        </details>
        <div className="flex flex-wrap items-end gap-4">
          <label>{en ? "Start year" : "起始年份"}
            <select className="field-control mt-1 block" value={startYear ?? requestedFrom} onChange={event => edit({ growth_from: event.target.value })}>
              {!inPeriod.length && !years.includes(Number(requestedFrom)) && <option value={requestedFrom}>{requestedFrom} —</option>}
              {years.map(year => <option key={year} value={year}>{year}</option>)}
            </select>
          </label>
          <label>{en ? "End year" : "结束年份"}
            <select className="field-control mt-1 block" value={endYear ?? requestedTo} onChange={event => edit({ growth_to: event.target.value })}>
              {!inPeriod.length && !years.includes(Number(requestedTo)) && <option value={requestedTo}>{requestedTo} —</option>}
              {years.map(year => <option key={year} value={year}>{year}</option>)}
            </select>
          </label>
          <button type="submit" className="cta-dark rounded-lg px-5 py-3 font-semibold">
            {en ? "Estimate association" : "估计关联"}
          </button>
        </div>
      </form>
      {error && <p role="alert" className="mt-4">{error}</p>}
      <div aria-live="polite" aria-atomic="true">
        {estimate && (
          <section data-atlas-growth-result="" className="mt-6 border-t border-[var(--line)] pt-5">
            <h3 className="text-base font-semibold">
              {en ? "Annual change in unemployment per 1 percentage point of faster GDP growth"
                : "GDP 增速每高 1 个百分点，对应的失业率年度变化"}
            </h3>
            <p className="mt-1 text-3xl font-semibold tabular-nums">
              {signed(estimate.coefficient)} <span className="text-base">{en ? "percentage points" : "个百分点"}</span>
            </p>
            <p className="mt-2 font-medium tabular-nums">
              {en ? "Approximate 95% confidence interval" : "近似 95% 置信区间"} [{signed(estimate.confidenceInterval95.lower)}, {signed(estimate.confidenceInterval95.upper)}]
              {en ? " percentage points" : " 个百分点"}
            </p>
            <p className="mt-2" data-model-answer>{interpretation(estimate, en, signed(estimate.coefficient))}</p>
            <p className="mt-1 text-sm">{en ? "With few country clusters, the interval is approximate." : "国家聚类数较少，区间为近似估计。"}</p>
            <p className="mt-2 text-sm text-[var(--muted)]">
              {en ? `${estimate.diagnostics.countries} countries · ${estimate.diagnostics.year_coverage} · ${estimate.sample.included} country-years`
                : `${estimate.diagnostics.countries} 国 · ${estimate.diagnostics.year_coverage} · ${estimate.sample.included} 个国家年度观测`}
            </p>
            <GrowthInterval estimate={estimate} en={en} />
            <p className="text-sm" data-sample-countries>{en ? "Estimation sample: " : "估计样本："}{options
              .filter(country => estimate.points.some(point => point.country === country.slug))
              .map(country => en ? country.name : country.name_zh).join(en ? ", " : "、")}</p>
            <p className="text-sm">
              <a href={worldBankTerms} className="underline">{en ? "Source: World Bank WDI, including ILO estimates" : "来源为世界银行 WDI，含国际劳工组织估计"}</a> · <a href={growthCredit.licence_url} className="underline">{growthCredit.licence}</a></p>
            <MethodResultDownload filename="growth-unemployment.json" result={{ model: "growth-unemployment", version: atlasModels["growth-unemployment"].version, attribution: growthCredit, result: { parameters: { countries: selection, startYear, endYear }, ...estimate } }} />
          </section>
        )}
      </div>
    </section>
  );
}

function GrowthInterval({ estimate, en }: { estimate: Estimate; en: boolean }) {
  const { lower, upper } = estimate.confidenceInterval95;
  const { ticks, domain: [low, high] } = niceTicks(Math.min(0, lower), Math.max(0, upper));
  const x = (n: number) => 30 + 300 * (n - low) / (high - low || 1);
  const label = en ? "Estimated slope and approximate 95% interval (percentage points per point of GDP growth)"
    : "估计斜率及近似 95% 区间（GDP 增速每高一个百分点对应的失业率变化，百分点）";
  return <figure className="my-4 max-w-md"><figcaption className="text-sm">{label}</figcaption>
    <svg viewBox="0 0 360 70" role="img" aria-label={label} className="w-full">
      <line x1={x(0)} x2={x(0)} y1="8" y2="39" stroke="currentColor" strokeDasharray="3 3" />
      <line x1={x(lower)} x2={x(upper)} y1="23" y2="23" stroke="var(--accent)" strokeWidth="4" />
      <circle cx={x(estimate.coefficient)} cy="23" r="5" fill="currentColor" />
      {ticks.map(tick => <text key={tick} x={x(tick)} y="56" textAnchor="middle" fill="currentColor" fontSize="12">{Number(tick.toPrecision(3))}</text>)}
    </svg>
  </figure>;
}

function interpretation(estimate: Estimate, en: boolean, slope: string) {
  const { lower, upper } = estimate.confidenceInterval95;
  const includesZero = lower <= 0 && upper >= 0;
  if (en) {
    const uncertainty = includesZero ? ". The interval includes zero, leaving the direction uncertain" : "";
    return `In this sample, GDP growth that was 1 percentage point faster was associated with a ${slope} percentage-point difference in the annual change in the unemployment rate${uncertainty}.`;
  }
  const uncertainty = includesZero ? "，区间包含零，关联方向尚不确定" : "";
  return `在这组样本中，GDP 增速每高 1 个百分点，失业率年度变化平均相差 ${slope} 个百分点${uncertainty}。`;
}
