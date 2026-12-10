"use client";

import { usePublishedResultFilters } from "./usePublishedResultFilters";
import mp from "@/data/identified-shocks/ecb_pure_monetary_policy_shock_monthly.json";
import cbi from "@/data/identified-shocks/ecb_central_bank_information_shock_monthly.json";
import { useLocale } from "@/i18n/LocaleProvider";
import { ResearchTimeSeriesChart } from "./ResearchTimeSeriesChart";

const components = { mp, cbi };

export function PublishedMonetaryShocks() {
  const en = useLocale() === "en";
  const {params, update} = usePublishedResultFilters();
  const component = params.get("component") === "cbi" ? "cbi" : "mp";
  const month = params.get("month") ?? mp.reference_period.end;
  const dataset = components[component];
  const selected = dataset.records.find(row => row.period === month);
  const unit = en ? "percentage points" : "个百分点";
  const year = month.slice(0, 4);
  const points = dataset.records.filter(row => row.period.startsWith(year)).map(row => ({x: row.period, y: row.value}));
  const filename = component === "mp" ? "ecb_pure_monetary_policy_shock_monthly.json" : "ecb_central_bank_information_shock_monthly.json";

  return <section className="editorial-panel grid gap-4 p-5" data-published-shocks>
    <h2 className="text-xl font-semibold">{en ? "Published monthly ECB shocks" : "已发布的欧洲央行月度冲击"}</h2>
    <p>{en ? "Choose a month to view the published sum of event shocks under the Jarociński–Karadi median rotation. A month without events contributes zero." : "选择月份，查看 Jarociński–Karadi 中位旋转下已发布的事件冲击月度合计。没有事件的月份记为零。"}</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <label>{en ? "Shock component" : "冲击分量"}<select className="field-control mt-2" value={component} onChange={event => update({component: event.target.value})}>
        <option value="mp">{en ? "Pure monetary policy (MP)" : "纯货币政策（MP）"}</option>
        <option value="cbi">{en ? "Central bank information (CBI)" : "央行信息（CBI）"}</option>
      </select></label>
      <label>{en ? "Observation month" : "观测月"}<select className="field-control mt-2" value={month} onChange={event => update({month: event.target.value})}>
        {!selected && <option value={month}>{month}</option>}
        {dataset.records.map(row => <option key={row.period}>{row.period}</option>)}
      </select></label>
    </div>
    <p className="metric-number text-xl" aria-live="polite" data-published-shock-value>{month} · {component.toUpperCase()} · {selected?.value ?? "—"} {unit}</p>
    {!selected && <p role="status">{en ? "Select a month in the published series (1999-01 to 2025-10)." : "请选择已发布序列中的月份（1999-01 至 2025-10）。"}</p>}
    <ResearchTimeSeriesChart title={en ? `Monthly ${component.toUpperCase()} shocks in ${year}` : `${year} 年各月 ${component.toUpperCase()} 冲击`}
      xKind="month" xLabel={en ? "Month" : "月份"} yLabel={unit} series={[{id: component, label: component.toUpperCase(), color: "var(--accent)", markers: true, points}]} />
    <a className="text-sm underline" href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/research-data/${filename}`} download>
      {en ? "Download published monthly series (JSON)" : "下载已发布月度序列（JSON）"}
    </a>
  </section>;
}
