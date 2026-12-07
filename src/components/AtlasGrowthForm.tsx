"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { runGrowthEmployment, type GrowthEmploymentObservation } from "@/lib/atlasModels/growthEmployment";
import { panelGate } from "@/lib/panelData";
import type { Country } from "@/types/Country";

interface Props {
  records: GrowthEmploymentObservation[];
  countries: Country[];
}

type Estimate = ReturnType<typeof runGrowthEmployment>;

export function AtlasGrowthForm({ records, countries }: Props) {
  const locale = useLocale();
  const en = locale === "en";
  const rawYears = [...new Set(records.map(row => row.year))].sort((a, b) => a - b);
  const years = rawYears.filter(year => rawYears.includes(year - 1));
  const [startYear, setStartYear] = useState(years[0]);
  const [endYear, setEndYear] = useState(years[years.length - 1]);
  const available = new Set(records.map(row => row.country));
  const options = countries.filter(country => available.has(country.slug));
  const [selection, setSelection] = useState(options.map(country => country.slug));
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [error, setError] = useState("");

  function clearResult() {
    setEstimate(null);
    setError("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearResult();
    if (selection.length < panelGate.minimum_countries) {
      setError(en ? `Select at least ${panelGate.minimum_countries} countries.` : `请至少选择 ${panelGate.minimum_countries} 个国家。`);
      return;
    }
    if (!years.length || endYear - startYear + 1 < panelGate.minimum_years) {
      setError(en ? `Choose a period of at least ${panelGate.minimum_years} years.` : `请选择至少 ${panelGate.minimum_years} 年的时期。`);
      return;
    }
    try {
      setEstimate(runGrowthEmployment(records, { countries: selection, startYear, endYear }));
    } catch {
      setError(en ? "An estimate is unavailable for this sample. Try more countries or a longer period." : "当前样本无法估计。可增加国家或延长时期后再试。");
    }
  }

  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 3, maximumFractionDigits: 3, signDisplay: "exceptZero" });
  const signed = (value: number) => number.format(value).replace("-", "−");

  return (
    <div className="mt-6 max-w-3xl">
      <form onSubmit={submit} onChange={clearResult}>
        <details className="mb-4">
          <summary className="w-fit cursor-pointer py-2 font-semibold">
            {en ? `Countries (${selection.length} selected)` : `国家（已选 ${selection.length} 个）`}
          </summary>
          <fieldset className="grid grid-cols-2 gap-x-3 py-2 sm:grid-cols-3">
            <legend className="sr-only">{en ? "Countries" : "国家"}</legend>
            {options.map(country => (
              <label key={country.slug} className="flex items-center gap-2 py-2 text-sm">
                <input type="checkbox" checked={selection.includes(country.slug)}
                  onChange={event => setSelection(event.target.checked
                    ? [...selection, country.slug] : selection.filter(slug => slug !== country.slug))} />
                {en ? country.name : country.name_zh}
              </label>
            ))}
          </fieldset>
        </details>
        <div className="flex flex-wrap items-end gap-4">
          <label>{en ? "Start year" : "起始年份"}
            <select className="field-control mt-1 block" value={startYear} onChange={event => setStartYear(Number(event.target.value))}>
              {years.map(year => <option key={year} value={year}>{year}</option>)}
            </select>
          </label>
          <label>{en ? "End year" : "结束年份"}
            <select className="field-control mt-1 block" value={endYear} onChange={event => setEndYear(Number(event.target.value))}>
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
            <p className="mt-2 text-sm tabular-nums">
              {en ? "Approximate 95% confidence interval" : "近似 95% 置信区间"} [{signed(estimate.confidenceInterval95.lower)}, {signed(estimate.confidenceInterval95.upper)}]
              {en ? " percentage points" : " 个百分点"}
            </p>
            <p className="mt-2 text-sm text-[var(--muted)]">
              {en ? `${estimate.diagnostics.countries} countries · ${estimate.diagnostics.year_coverage} · ${estimate.sample.included} country-years`
                : `${estimate.diagnostics.countries} 国 · ${estimate.diagnostics.year_coverage} · ${estimate.sample.included} 个国家年度观测`}
            </p>
            <p className="mt-3">{interpretation(estimate, en)}</p>
          </section>
        )}
      </div>
    </div>
  );
}

function interpretation(estimate: Estimate, en: boolean) {
  const { lower, upper } = estimate.confidenceInterval95;
  if (lower <= 0 && upper >= 0) {
    return en ? "After accounting for differences between countries and common changes across years, the direction of the relationship is unclear in this sample."
      : "扣除国家间的平均差异和各年共同波动后，这组样本对关系的方向给不出清晰判断。";
  }
  const direction = upper < 0;
  return en ? `After accounting for country and year differences, faster growth was associated with a ${direction ? "lower" : "higher"} annual change in unemployment in this sample.`
    : `扣除国家间的平均差异和各年共同波动后，在这组样本中，经济增长较快的年份对应的失业率年度变化较${direction ? "低" : "高"}。`;
}
