"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { runElectricity, type ElectricityInput, type ElectricityObservation } from "@/lib/atlasModels/electricity";
import type { Country } from "@/types/Country";

type Props = { records: ElectricityObservation[]; countries: Country[]; initialCountry?: string };
type Sector = ElectricityInput["sector"];
type Result = ReturnType<typeof runElectricity>;

export function AtlasElectricityForm({ records, countries, initialCountry }: Props) {
  const locale = useLocale();
  const en = locale === "en";
  const [country, setCountry] = useState(
    countries.some(row => row.slug === initialCountry) ? initialCountry! :
    countries.some(row => row.slug === "serbia") ? "serbia" : countries[0]?.slug ?? "",
  );
  const [sector, setSector] = useState<Sector>("household");
  const [chosenYear, setYear] = useState<number | null>(null);
  const [shock, setShock] = useState("20");
  const [volumes, setVolumes] = useState({ household: "3000", non_household: "1000" });
  const [halfShare, setHalfShare] = useState("50");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const household = sector === "household";
  const indicator = household ? "household_electricity_price" : "industrial_electricity_price";
  const years = [...new Set(records.filter(row => row.country_slug === country && row.indicator === indicator
    && row.value !== null).map(row => row.year))].sort((a, b) => b - a);
  const year = chosenYear !== null && years.includes(chosenYear) ? chosenYear : years[0];
  const unit = household ? "kWh" : "MWh";
  const volume = volumes[sector];

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(null);
    setError("");
    const quantity = volume.trim() === "" ? undefined : Number(volume);
    const min = household ? 2500 : 500;
    const max = household ? 5000 : 2000;
    if (quantity !== undefined && (quantity < min || quantity >= max)) {
      const low = min.toLocaleString(locale);
      const high = max.toLocaleString(locale);
      setError(en ? `Enter annual use from ${low} to below ${high} ${unit}, or leave it blank for a unit price.`
        : `年用电量须达到 ${low} 且低于 ${high} ${unit}；留空可计算单价。`);
      return;
    }
    try {
      setResult(runElectricity(records, {
        country, year, sector, shockPercent: Number(shock), firstHalfShare: Number(halfShare) / 100,
        annualKwh: quantity === undefined ? undefined : quantity * (household ? 1 : 1000),
      }));
    } catch {
      setError(en ? "A result is unavailable for these inputs. Check the price change, country and year."
        : "这组输入无法计算，请检查调价幅度、国家和年份。");
    }
  }

  const annual = result?.annualCostEur;
  const amounts = annual ?? (household ? result?.unitPriceEurPerKwh : result?.unitPriceEurPerMwh);
  function formatAmount(value: number, signed = false) {
    const currency = new Intl.NumberFormat(locale, {
      style: "currency", currency: "EUR", minimumFractionDigits: 2,
      maximumFractionDigits: annual ? 2 : household ? 6 : 4, signDisplay: signed ? "exceptZero" : "auto",
    }).format(value);
    return annual ? currency : `${currency}/${unit}`;
  }

  return (
    <section className="my-6 max-w-4xl" data-atlas-electricity>
      <form onSubmit={calculate} onChange={() => { setResult(null); setError(""); }}>
        <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <label>{en ? "Country" : "国家"}
            <select className="field-control mt-1" value={country} onChange={e => setCountry(e.target.value)}>
              {countries.map(row => <option key={row.slug} value={row.slug}>{en ? row.name : row.name_zh}</option>)}
            </select>
          </label>
          <label>{en ? "Price year" : "电价年份"}
            <select className="field-control mt-1" value={year ?? ""} onChange={e => setYear(Number(e.target.value))} disabled={!years.length}>
              {years.length ? years.map(value => <option key={value}>{value}</option>) : <option value="">—</option>}
            </select>
          </label>
          <label>{en ? "Customer type" : "用户类型"}
            <select className="field-control mt-1" value={sector} onChange={e => setSector(e.target.value as Sector)}>
              <option value="household">{en ? "Household" : "居民"}</option>
              <option value="non_household">{en ? "Non-household" : "非居民"}</option>
            </select>
          </label>
          <label>{en ? "Price change (%)" : "电价变动（%）"}
            <input className="field-control mt-1" type="number" min="-100" step="any" required value={shock} onChange={e => setShock(e.target.value)}/>
          </label>
          <label>{en ? `Annual use (${unit}, optional)` : `年用电量（${unit}，选填）`}
            <input className="field-control mt-1" type="number" step="any" min="0" value={volume}
              onChange={e => setVolumes({ ...volumes, [sector]: e.target.value })}/>
          </label>
          <label>{en ? "Used in first half of year (%)" : "上半年用电占比（%）"}
            <input className="field-control mt-1" type="number" min="0" max="100" step="any" required value={halfShare} onChange={e => setHalfShare(e.target.value)}/>
          </label>
        </div>
        <button className="cta-dark mt-5 rounded px-4 py-2 font-semibold" type="submit" disabled={!years.length}>
          {en ? "Calculate" : "计算"}
        </button>
      </form>
      {!years.length && <p className="mt-4" role="status">{en ? "No electricity price is available for this selection." : "当前选择没有可用电价。"}</p>}
      <div aria-live="polite" aria-atomic="true">
        {error && <p className="mt-4" role="alert">{error}</p>}
        {amounts && <div className="mt-6 border-t border-[var(--line)] pt-5">
          <h3 className="font-semibold">{annual
            ? en ? "Change in annual spending, including tax" : "全年含税电费变化"
            : en ? "Change in price, including tax" : "含税单价变化"}</h3>
          <p className="mt-1 break-words text-3xl font-semibold tabular-nums" data-cost-change>{formatAmount(amounts.change, true)}</p>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {en ? "Before" : "调整前"} {formatAmount(amounts.baseline)} · {en ? "After" : "调整后"} {formatAmount(amounts.scenario)}
          </p>
        </div>}
      </div>
    </section>
  );
}
