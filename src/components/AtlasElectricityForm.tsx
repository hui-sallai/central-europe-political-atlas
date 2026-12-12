"use client";

import { atlasCalculation, electricityCredit, eurostatTerms } from "@/lib/atlasModels/attribution";
import { useEffect, type FormEvent } from "react";
import { useQuestionAnchor } from "./useQuestionAnchor";
import { useScenarioParameters } from "./useScenarioParameters";
import { BarMeter } from "./ResearchCharts";
import { MethodResultDownload } from "./MethodResultDownload";
import { atlasModels } from "@/lib/atlasModels/catalog";
import { useLocale } from "@/i18n/LocaleProvider";
import { runElectricity, type ElectricityInput, type ElectricityObservation } from "@/lib/atlasModels/electricity";
import type { Country } from "@/types/Country";

type Props = { records: ElectricityObservation[]; countries: Country[]; initialCountry?: string };
type Sector = ElectricityInput["sector"];
type Result = ReturnType<typeof runElectricity>;

// Compare the displayed cents with the same decimal rounding used for EUR amounts.
const centFormat = new Intl.NumberFormat("en", { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2 });
const displayedCents = (value: number) => Number(centFormat.format(value).replace(".", ""));

export function AtlasElectricityForm({ records, countries, initialCountry }: Props) {
  const anchor = useQuestionAnchor("electricity-question");
  const locale = useLocale();
  const en = locale === "en";
  const { query, update } = useScenarioParameters();
  const country = query.get("country") ?? initialCountry ?? "serbia";
  const sectorParam = query.get("sector") ?? "household";
  const household = sectorParam === "household";
  const sector: Sector = household ? "household" : "non_household";
  const indicator = household ? "household_electricity_price" : "industrial_electricity_price";
  const years = [...new Set(records.filter(row => row.country_slug === country && row.indicator === indicator
    && row.value !== null).map(row => row.year))].sort((a, b) => b - a);
  const yearParam = query.get("year") ?? String(years[0] ?? "");
  const year = Number(yearParam);
  const unit = household ? "kWh" : "MWh";
  const shock = query.get("shock") ?? "20";
  const volume = query.get("annual_use") ?? (household ? "3000" : "1000");
  const halfShare = query.get("first_half_share") ?? "50";
  const selectedCountry = countries.find(row => row.slug === country);
  const countryName = en ? selectedCountry?.name : selectedCountry?.name_zh;
  const validCountry = selectedCountry !== undefined;
  const validSector = ["household", "non_household"].includes(sectorParam);
  const validYear = years.includes(year) && /^\d{4}$/.test(yearParam);
  const run = query.get("run");
  useEffect(() => {
    if (run === null) update({ run: "1" });
  }, [run, update]);
  function edit(fields: Record<string, string | null>) { update({ ...fields, run: run === "0" ? "0" : "1" }); }
  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update({ country, year: yearParam, sector: sectorParam, shock, annual_use: volume, first_half_share: halfShare, run: "1" });
  }
  let result: Result | null = null;
  let error = "";
  const quantity = volume.trim() === "" ? undefined : Number(volume);
  const min = household ? 2500 : 500;
  const max = household ? 5000 : 2000;
  const band = `${min.toLocaleString(locale)} ≤ ${unit} < ${max.toLocaleString(locale)}`;
  const invalidUse = quantity !== undefined && (!Number.isFinite(quantity) || quantity < min || quantity >= max);
  const invalidShock = !shock.trim() || !Number.isFinite(Number(shock)) || Number(shock) < -100;
  const invalidShare = !halfShare.trim() || !Number.isFinite(Number(halfShare)) || Number(halfShare) < 0 || Number(halfShare) > 100;
  if (!validCountry || !validSector || !validYear) {
    error = en ? "No published tariff matches the selected country, customer type and year. Choose an available combination."
      : "所选国家、用户类型和年份没有匹配的已公布电价，请选择可用组合。";
  } else if (run === "1" && !invalidUse && !invalidShock && !invalidShare) {
    try {
      result = runElectricity(records, { country, year, sector, shockPercent: shock.trim() ? Number(shock) : NaN,
          firstHalfShare: halfShare.trim() ? Number(halfShare) / 100 : NaN,
          annualKwh: quantity === undefined ? undefined : quantity * (household ? 1 : 1000) });
    } catch {
      error = en ? "Could not calculate this tariff. Check the period and amounts." : "无法按此电价计算，请检查时期和数值。";
    }
  }

  const annual = result?.annualCostEur;
  const roundingGap = annual && displayedCents(annual.baseline) + displayedCents(annual.change) !== displayedCents(annual.scenario);
  const amounts = annual ?? (household ? result?.unitPriceEurPerKwh : result?.unitPriceEurPerMwh);
  function formatAmount(value: number, signed = false) {
    const currency = new Intl.NumberFormat(locale, {
      style: "currency", currency: "EUR", minimumFractionDigits: 2,
      maximumFractionDigits: annual ? 2 : household ? 6 : 4, signDisplay: signed ? "exceptZero" : "auto",
    }).format(value);
    return annual ? currency : `${currency}/${unit}`;
  }

  const customer = household ? (en ? "household" : "居民") : (en ? "non-household" : "非居民");
  const question = volume.trim() === ""
    ? en ? `What would one ${unit} of ${customer} electricity cost in ${countryName}?` : `${countryName}${customer}用电调价后每 ${unit} 多少钱？`
    : en ? `How would a price change affect an annual ${customer} electricity bill in ${countryName}?` : `电价调整后，${countryName}${customer}用户的全年电费会怎样变化？`;

  return (
    <section id="electricity-question" tabIndex={-1} ref={anchor} className="my-6 max-w-4xl scroll-mt-4" data-atlas-electricity>
      <h2 className="text-xl font-semibold">{validCountry && validSector ? question : atlasModels["electricity-cost"].question[locale]}</h2>
      <p className="my-3 text-sm">{en
        ? "Half-year tariffs are weighted by use. Leave annual use blank to see the price per unit."
        : "电价按两半年的用电比例加权。年用电量留空时显示单价。"}</p>
      <div aria-live="polite" aria-atomic="true">
        {error && <p className="mt-4" role="alert">{error}</p>}
        {!error && run === "1" && !result && <p className="mt-4 text-sm">
          {en ? "Calculation paused. Correct the highlighted input to update the result." : "计算已暂停，修正标出的输入后会自动更新结果。"}
        </p>}
        {amounts && result && <div className="mt-6 border-t border-[var(--line)] pt-5">
          <h3 className="font-semibold">{annual
            ? en ? "Change in annual spending, including tax" : "全年含税电费变化"
            : en ? "Change in price, including tax" : "含税单价变化"}</h3>
          <p className="mt-1 break-words text-3xl font-semibold tabular-nums" data-cost-change key={amounts.change}>{formatAmount(amounts.change, true)}</p>
          <p className="mt-2" data-model-answer>{annual
            ? en
              ? `For a ${customer} customer in ${countryName} using ${Number(volume).toLocaleString(locale)} ${unit} per year, the assumed ${result.shockPercent}% change to ${result.year} prices would take the annual bill from ${formatAmount(amounts.baseline)} to ${formatAmount(amounts.scenario)}.`
              : `按${countryName} ${result.year} 年${customer}电价计算，若调价幅度为 ${result.shockPercent}%，年用电 ${Number(volume).toLocaleString(locale)} ${unit} 的用户全年电费将从 ${formatAmount(amounts.baseline)} 变为 ${formatAmount(amounts.scenario)}。`
            : en
              ? `At ${countryName}’s ${result.year} ${customer} tariff, the assumed ${result.shockPercent}% price change would take the unit price from ${formatAmount(amounts.baseline)} to ${formatAmount(amounts.scenario)}.`
              : `按${countryName} ${result.year} 年${customer}电价计算，若调价幅度为 ${result.shockPercent}%，单价将从 ${formatAmount(amounts.baseline)} 变为 ${formatAmount(amounts.scenario)}。`}</p>
          {roundingGap && <p className="mt-2 text-sm text-[var(--muted)]" data-bill-rounding>{en
            ? "The change uses unrounded amounts. Subtracting the two bills shown can give a difference of €0.01."
            : "电费变化按未取整的金额计算。两笔电费分别四舍五入到分后再相减，结果可能相差 0.01 欧元。"}</p>}
        </div>}
      </div>
      <form className="mt-4" onSubmit={calculate}>
        <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <label>{en ? "Country" : "国家"}
            <select className="field-control mt-1" value={country} onChange={e => edit({ country: e.target.value })}>
              {!validCountry && <option value={country}>{country} —</option>}
              {countries.map(row => <option key={row.slug} value={row.slug}>{en ? row.name : row.name_zh}</option>)}
            </select>
          </label>
          <label>{en ? "Price year" : "电价年份"}
            <select className="field-control mt-1" value={yearParam} onChange={e => edit({ year: e.target.value })} disabled={!years.length}>
              {!validYear && yearParam && <option value={yearParam}>{yearParam} —</option>}
              {years.length ? years.map(value => <option key={value}>{value}</option>) : <option value="">—</option>}
            </select>
          </label>
          <label>{en ? "Customer type" : "用户类型"}
            <select className="field-control mt-1" value={sectorParam} onChange={e => edit({ sector: e.target.value, annual_use: null })}>
              {!validSector && <option value={sectorParam}>{sectorParam} —</option>}
              <option value="household">{en ? "Household" : "居民"}</option>
              <option value="non_household">{en ? "Non-household" : "非居民"}</option>
            </select>
          </label>
          <div>
            <label>{en ? "Price change (%)" : "电价变动（%）"}
              <input className="field-control mt-1" type="number" min="-100" step="any" required value={shock}
                aria-invalid={invalidShock} aria-describedby={invalidShock ? "tariff-change" : undefined} onChange={e => edit({ shock: e.target.value })}/>
            </label>
            {invalidShock && <p id="tariff-change" role="alert">{en ? "Enter a change of −100% or more." : "请输入不低于 −100% 的变动幅度。"}</p>}
          </div>
          <div>
            <label>{en ? `Annual use (${unit}, optional)` : `年用电量（${unit}，选填）`}
              <input className="field-control mt-1" type="number" step="any" min={min} value={volume}
                aria-invalid={invalidUse} aria-describedby="tariff-range" onChange={e => edit({ annual_use: e.target.value })}/>
            </label>
            <p id="tariff-range" className="mt-1 text-sm text-[var(--muted)]" role={invalidUse ? "alert" : undefined}>
              {invalidUse ? (en ? "Outside this tariff band. " : "超出电价适用范围。") : (en ? "Tariff band · " : "用量范围 · ")}
              {band}{invalidUse && (en ? ". Leave blank for the unit price." : "，留空可查看单价。")}
            </p>
          </div>
          <div>
            <label>{en ? "Used in first half of year (%)" : "上半年用电占比（%）"}
              <input className="field-control mt-1" type="number" min="0" max="100" step="any" required value={halfShare}
                aria-invalid={invalidShare} aria-describedby={invalidShare ? "tariff-share" : undefined} onChange={e => edit({ first_half_share: e.target.value })}/>
            </label>
            {invalidShare && <p id="tariff-share" role="alert">{en ? "Enter a share from 0% to 100%." : "请输入 0% 至 100% 之间的占比。"}</p>}
          </div>
        </div>
        {run === "0" && <button className="cta-dark mt-5 rounded px-4 py-2 font-semibold" type="submit" disabled={!validCountry || !validSector || !validYear}>
          {en ? "Calculate" : "计算"}
        </button>}
      </form>
      {!years.length && <p className="mt-4" role="status">{en ? "No electricity price is available for this selection." : "当前选择没有可用电价。"}</p>}
      {result && amounts && <div>
          <figure className="my-4 space-y-2" aria-label={en ? "Spending or price at fixed consumption" : "用量固定时的支出或单价"}>
            {(["baseline", "scenario"] as const).map(key => {
              const label = key === "baseline" ? (en ? "Before" : "调整前") : (en ? "After" : "调整后");
              return <div key={key}><span className="text-sm">{label} · {formatAmount(amounts[key])}</span>
                <BarMeter value={amounts[key]} max={Math.max(amounts.baseline, amounts.scenario) || 1} label={label} /></div>;
            })}
            <figcaption className="text-sm">{result.year} · <a href={eurostatTerms} className="underline">Eurostat {result.trace.dataset}</a> · {result.trace.band} · {atlasCalculation[en ? "en" : "zh-CN"]}</figcaption>
          </figure>
          <MethodResultDownload filename="electricity-cost.json" result={{ model: "electricity-cost", version: atlasModels["electricity-cost"].version, attribution: electricityCredit([result.trace.dataset]), result }} />
      </div>}
    </section>
  );
}
