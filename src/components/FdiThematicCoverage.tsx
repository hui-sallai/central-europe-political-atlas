"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { localeNumber, localizedRoute, type Locale } from "@/i18n/config";
import {
  fdiAttribution,
  fdiBreakdown, fdiCommonYears, fdiExplorerHref, fdiHistory, fdiSeries, fdiStatusLabel,
  fdiUnitLabel, loadFdiStore, type FdiRow, type FdiStore,
} from "@/lib/fdiResearch";

type Country = { id: string; name: string };

function publishedPeriods(rows: FdiRow[]) {
  return [...new Set(rows.filter(r => r.value !== null).map(r => r.period))].sort();
}

export function FdiThematicCoverage({locale, countries}: {locale: Locale; countries: Country[]}) {
  const en = locale === "en";
  const t = (english: string, chinese: string) => en ? english : chinese;
  const [series, setSeries] = useState("fdi_inward_position");
  const [year, setYear] = useState("");
  const [store, setStore] = useState<FdiStore>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    loadFdiStore().then(data => { if (active) setStore(data); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  const ids = countries.map(c => c.id);
  const histories = countries.map(c => store ? fdiHistory(store, series, c.id) : []);
  const periods = [...new Set(histories.flatMap(rows => rows.map(r => r.period)))].sort();
  const common = store ? fdiCommonYears(store, series, ids) : [];
  // Retain an explicitly chosen year when the country filter removes every observation for it.
  const options = year && !periods.includes(year) ? [...periods, year].sort() : periods;
  const period = year ? Number(year) : undefined;
  const headlineIds = ["fdi_inward_position", "fdi_outward_position", "fdi_inward_flow"];

  return <section className="editorial-panel space-y-3 p-4" data-fdi-theme-coverage>
    <h2 className="text-2xl font-semibold">{t("Published direct investment series", "已公布的直接投资序列")}</h2>
    {store && countries.length === 1 && <div>
      <dl className="grid gap-3 text-sm sm:grid-cols-3" data-theme-highlights aria-live="polite">
        {headlineIds.map(id => {
          const label = fdiSeries.find(s => s.id === id)!.label[en ? "en" : "zh"];
          const rows = fdiHistory(store, id, ids[0]);
          const row = year ? rows.find(r => r.period === year) : rows.findLast(r => r.value !== null);
          const date = row?.period ?? year;
          const status = fdiStatusLabel(row?.status ?? "missing", locale);
          return <div key={id} data-theme-metric={id}>
            <dt><Link className="underline" href={fdiExplorerHref(locale, ids, id, date ? Number(date) : undefined, date ? Number(date) : undefined)}>{label}</Link></dt>
            <dd>{row?.value == null ? status : <>
              <strong className="text-lg tabular-nums">{localeNumber(row.value, locale)}</strong> {fdiUnitLabel(row.unit, locale)}
              {row.status !== "official" && " · " + status}
            </>}{date && " · " + date}</dd>
          </div>;
        })}
      </dl>
      <p className="mt-1 text-xs text-[var(--muted)]">{t("Eurostat · directional basis, all entities", "欧盟统计局 · 方向口径，全部实体")} · BPM6/BD4
        {!year && t(" · latest published year by series", " · 各序列最新公布年份")}</p>
    </div>}
    <p>{t("Inspect inward and outward positions, flows, instruments and published ratios, including available SPE breakdowns. Check which years each country actually published before comparing values.", "查看内向与外向头寸、流量、投资工具和已公布的比率，包括可得的特殊目的实体（SPE）明细。比较数值前，可先核对各国实际公布的年份。")}</p>
    <div className="flex flex-wrap gap-3">
      <label>{t("FDI series", "FDI 序列")} <select className="field-control max-w-full" value={series} onChange={e => setSeries(e.target.value)}>
        {fdiSeries.map(s => <option key={s.id} value={s.id}>{s.label[en ? "en" : "zh"]} · {s.framework}</option>)}
      </select></label>
      <label>{t("Reference year", "参照年份")} <select className="field-control" value={year} onChange={e => setYear(e.target.value)}>
        <option value="">{t("All years", "全部年份")}</option>
        {options.map(p => <option key={p}>{p}</option>)}
      </select></label>
    </div>
    {!store && <p role="status" aria-busy={!failed} className={failed ? undefined : "min-h-56"}>{failed ? t("The published FDI file could not be opened.", "未能打开已公布的 FDI 文件。") : t("Loading published observations…", "正在加载已公布的观测值…")}
      {failed && <button className="ml-2 underline" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>{t("Try again", "重试")}</button>}</p>}
    {store && <>
      <p data-fdi-theme-common aria-live="polite">{t("Years published by every selected country", "所有所选国家均已公布的年份")} · {common.filter(y => !year || String(y) === year).join(", ") || t("No common published year for this selection. Individual histories are available below.", "此选择没有共同公布年份。各国历史覆盖见下方。")}</p>
      <Link className="underline" data-fdi-theme-explorer href={fdiExplorerHref(locale, ids, series, period, period)}>{t("Open this selection in Data Explorer", "在数据浏览器打开此选择")}</Link>
      <details><summary className="cursor-pointer font-semibold">{t("Country coverage and investment structure", "各国覆盖与投资结构")}</summary>
        <p className="mt-2 text-sm">{t("Partner and resident-industry coverage below refers to inward positions. Immediate counterparts and ultimate investing economies have different meanings. Regional groups overlap and industry subtotals include constituent activities.", "下列伙伴经济体和居民行业明细的覆盖对应内向头寸。直接对手方与最终投资经济体口径不同。区域组合可能重叠，行业小计包含其下属活动。")}</p>
        <ul className="mt-2 grid gap-3 md:grid-cols-2">{countries.map((c, i) => {
          const rows = histories[i];
          const row = rows.find(r => r.period === year);
          const availability = year ? fdiStatusLabel(row?.status ?? "missing", locale) :
            publishedPeriods(rows).join(", ") || t("No published year", "无已公布年份");
          return <li key={c.id} className="border-t py-2 text-sm" data-fdi-theme-country={c.id}>
            <strong>{c.name}</strong> · {availability}
            {(["immediate", "ultimate", "activity"] as const).map(kind => {
              const breakdown = fdiBreakdown(store, c.id, "inward", kind);
              const years = publishedPeriods(breakdown.filter(r => !year || r.period === year));
              const label = kind === "immediate" ? t("Immediate counterpart", "直接对手方") : kind === "ultimate" ? t("Ultimate investor", "最终投资经济体") : t("Resident industry", "居民行业");
              return <p key={kind}>{label} · {years.join(", ") || t("No published detail for this selection", "此选择无已公布明细")}</p>;
            })}
            <div className="mt-1 flex flex-wrap gap-x-3">
              <Link className="underline" href={fdiExplorerHref(locale, [c.id], series, period, period)}>{t("Inspect this series", "查看此序列")}</Link>
              <Link className="underline" href={localizedRoute("/countries/" + c.id + "/", locale) + "#fdi-structure"}>{t("Inspect investment structure", "查看投资结构")}</Link>
            </div>
          </li>;
        })}</ul>
      </details>
    </>}
    <p className="text-sm">{t("The event reviews below distinguish evidence classes A–E. An announcement, permit, subsidy, loan or acquisition supplies dated context. FDI values come exclusively from admitted Eurostat observations.", "下方事件保留 A–E 证据分类。公告、许可、补贴、贷款或收购提供有日期的背景。FDI 数值仅取自准入的欧盟统计局观测。")}</p>
    {store && <p className="mt-3 text-xs text-[var(--muted)]" data-fdi-attribution>{fdiAttribution(store, locale)}</p>}
  </section>;
}
