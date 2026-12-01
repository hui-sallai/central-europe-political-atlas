"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { localeNumber, type Locale } from "@/i18n/config";
import { getCountry } from "@/lib/data";
import { figaroReasonLabel, figaroValue, type FigaroSeries, type FigaroStore } from "@/lib/figaroResearch";
import { FigaroDisclosure, FigaroSource, figaroHref, figaroIndustryLabel, figaroPartnerLabel,
  figaroSeriesLabel, useFigaro } from "./FigaroShared";
import { ResearchTimeSeriesChart } from "./ResearchTimeSeriesChart";

const SectorEvidence = dynamic(() => import("./FigaroSectorEvidence").then(m => m.FigaroSectorEvidence));
const origins = ["DE", "EU_EX_DE", "CN", "US", "JP", "KR", "RU", "REST_ORIGINS"];
const destinations = ["DE", "EU_EX_DE", "US", "CN"];
const all = "TOTAL";
const industries = ["C29", "C26", "C27"] as const;
type CountryOption = { id: string; name: string };
type View = { store: FigaroStore; locale: Locale; geo: string; industry: string; year: number };
const format = (v: number | null, locale: Locale) => v === null ? "—" : localeNumber(v, locale, {maximumFractionDigits: 2}) + "%";

function Percent({ view, series, partner, bar = false }: {view: View; series: FigaroSeries; partner: string; bar?: boolean}) {
  const {store, geo, industry, year, locale} = view;
  const result = figaroValue(store, series, geo, industry, partner, year);
  const {value} = result;
  if (value === null && partner === geo) {
    return <span>{locale === "en" ? "Domestic · outside scope" : "国内 · 不在统计范围"}</span>;
  }
  return <a className="inline-flex items-center gap-2 underline" title={result.reason ? figaroReasonLabel(result.reason,locale) : undefined} href={figaroHref(locale, {geo, series, industry, counterpart:partner, year})}>
    {bar && value !== null && value >= 0 && value <= 100 && <meter className="w-16 sm:w-24" min={0} max={100} value={value} aria-hidden="true"/>}
    {format(value, locale)}
  </a>;
}

function History({view}: {view: View}) {
  const {store, geo, locale} = view;
  const en = locale === "en";
  const exposure = geo === "RS";
  const measures: FigaroSeries[] = exposure ? ["gvc_partner_exposure_gdp"] : ["gvc_backward", "gvc_forward"];
  const unit = exposure ? (en ? "% of GDP" : "占 GDP 的百分比") : (en ? "% of gross exports" : "占出口总额的百分比");
  const series = measures.map((id, i) => ({
    id, label:figaroSeriesLabel(id, locale), color:i ? "var(--chart-sors)" : "var(--chart-accent)",
    dash:i ? "5 3" : undefined,
    points:store.periods.map(year => {
      const o = figaroValue(store, id, geo, all, exposure ? "EU27_2020" : all, year);
      return {x:year, y:o.value, unit, source:"Eurostat FIGARO · " + o.tables.join(" / "),
        status:o.firstEstimate ? (en ? "First estimate" : "首次估计") : undefined};
    }),
  }));
  return <ResearchTimeSeriesChart interactive detailTable title={exposure
    ? (en ? "Exposure to the EU27" : "对欧盟 27 国的经济敞口")
    : (en ? "Backward and forward GVC participation" : "全球价值链的后向与前向参与")}
    description={en ? "Eurostat published indicators, 2010–2024. The 2024 observation is a first estimate."
      : "欧盟统计局公布的指标，2010–2024 年。2024 年观测为首次估计。"}
    series={series} xKind="number" xLabel={en ? "Year" : "年份"} yLabel={unit}/>;
}

function Origins({view}: {view: View}) {
  const {store, locale} = view;
  const en = locale === "en";
  return <div><h4 className="font-semibold">{en ? "Foreign value added by origin" : "外国增加值来源"}</h4>
    <p className="text-sm">{en ? "Atlas ratios, each as a percentage of the reporting industry's gross exports to all destinations."
      : "Atlas 计算的比率，分母均为本行业对全球的出口总额。"}</p>
    <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{origins.map(code =>
      <div key={code} className="flex items-center justify-between gap-2 border-b py-1">
        <dt>{figaroPartnerLabel(store, code, locale)}</dt>
        <dd><Percent view={view} series="gvc_fva_origin_share" partner={code} bar/></dd>
      </div>)}</dl>
    <p className="mt-2 text-sm text-[var(--muted)]">{en
      ? "FIGARO leaves a residual between gross exports and the sum of domestic and foreign value added."
      : "按 FIGARO 口径，出口总额与国内、国外增加值之和之间存在未单独公布的残差。"}</p>
  </div>;
}

function Destinations({view}: {view: View}) {
  const {store, locale} = view;
  const en = locale === "en";
  return <div className="min-w-0"><h4 className="font-semibold">{en ? "Export destinations and final demand" : "出口去向与最终需求"}</h4>
    <p className="text-sm">{en ? "The first share uses all gross exports of goods and services at basic prices. The second uses all domestic value added absorbed by foreign final use. Both are Atlas ratios."
      : "第一列份额以按基本价格计量的全部货物和服务出口为分母，第二列以被国外最终使用吸收的全部国内增加值为分母。两者均由 Atlas 计算。"}</p>
    <table className="research-data-table mt-2 w-full text-left text-sm">
      <thead><tr><th scope="col">{en ? "Economy" : "经济体"}</th><th scope="col">{en ? "Gross exports (%)" : "出口总额份额（%）"}</th>
        <th scope="col">{en ? "Value added in final use (%)" : "最终使用的增加值份额（%）"}</th></tr></thead>
      <tbody>{destinations.map(code => <tr key={code}><th scope="row">{figaroPartnerLabel(store,code,locale)}</th>
        <td><Percent view={view} series="gvc_gross_destination_share" partner={code}/></td>
        <td><Percent view={view} series="gvc_final_use_destination_share" partner={code}/></td></tr>)}</tbody>
    </table>
    <p className="mt-2 text-sm">{en ? "Domestic value added absorbed abroad (% of GDP, published)" : "国外最终使用吸收的国内增加值（占 GDP，公布值）"} ·{" "}
      <Percent view={view} series="gvc_dva_final_use_gdp" partner={all}/></p>
  </div>;
}

function Exposure({view}: {view: View}) {
  const {geo, store, locale} = view;
  const en = locale === "en";
  return <div><h4 className="font-semibold">{en ? "Value-added exposure to trading partners" : "贸易伙伴增加值敞口"}</h4>
    <p className="text-sm">{en ? "Eurostat publishes domestic value added generated through exports to each partner, directly and through third countries, as a percentage of GDP. Intra-EU exposure is published only for the EU27 aggregate."
      : "欧盟统计局公布直接或经第三国向伙伴出口所产生的本国增加值占 GDP 的比重。欧盟内部的伙伴敞口只公布欧盟 27 国合计。"}</p>
    <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">{(geo === "RS" ? ["EU27_2020"] : ["EU27_2020","US","CN"]).map(p =>
      <li key={p}>{figaroPartnerLabel(store,p,locale)} · <Percent view={view} series="gvc_partner_exposure_gdp" partner={p}/></li>)}</ul>
  </div>;
}

function ResearchFigures({country, kind, locale}: {country: CountryOption; kind: "country"|"industry"; locale: Locale}) {
  const {store, error, retry} = useFigaro();
  const [pickedYear, setYear] = useState<number>();
  const [sector, setSector] = useState<string>(industries[0]);
  const en = locale === "en";
  const geo = getCountry(country.id)?.iso2;
  if (!geo) return null;
  if (error) return <p role="alert">{en ? "FIGARO data could not be loaded." : "无法载入 FIGARO 数据。"}{" "}
    <button className="underline" onClick={retry}>{en ? "Retry" : "重试"}</button></p>;
  if (!store) return <p role="status">{en ? "Loading FIGARO observations…" : "正在加载 FIGARO 观测数据…"}</p>;
  const year = pickedYear ?? store.periods[store.periods.length - 1];
  const scopedIndustry = kind === "industry" && geo !== "RS";
  const view = {store, locale, geo, industry:scopedIndustry ? sector : all, year};
  const sourceTables = geo === "RS" ? ["naio_10_fgtex"] : scopedIndustry ?
    ["naio_10_fgdm","naio_10_fgfoem","naio_10_fgte"] :
    ["naio_10_fggvcm","naio_10_fgfoem","naio_10_fgte","naio_10_fgdf","naio_10_fgtex"];
  return <div className="min-w-0 space-y-4" data-figaro-context={kind}>
    <div className="flex flex-wrap items-end gap-3">
      <strong>{country.name}</strong>
      <label>{en ? "FIGARO reference year" : "FIGARO 参照年份"}{" "}
        <select className="field-control" value={year} onChange={e=>setYear(Number(e.target.value))}>
          {store.periods.map(y=><option key={y} value={y}>{y}</option>)}</select></label>
      {scopedIndustry && <label>{en ? "Exporting industry" : "出口行业"}{" "}
        <select className="field-control max-w-full" value={sector} onChange={e=>setSector(e.target.value)}>
          {industries.map(i=><option key={i} value={i}>{figaroIndustryLabel(store,i,locale)}</option>)}</select></label>}
      {year === 2024 && <span className="text-sm">{en ? "2024 · first estimate" : "2024 年 · 首次估计"}</span>}
    </div>
    {geo === "RS" ? <>
      <p>{en ? "Serbia is covered only for exposure to the EU27 aggregate. Participation, foreign origins and final-use destinations are unavailable for Serbia as reporter."
        : "塞尔维亚作为报告国，仅公布对欧盟 27 国整体的敞口；其价值链参与率、外国增加值来源与最终使用地没有公布。"}</p>
      <History view={view}/><Exposure view={view}/>
    </> : scopedIndustry ? <>
      <p>{en ? "Domestic value added as a share of the industry's gross exports to the world" : "本行业国内增加值占其全球出口总额的份额"} ·{" "}
        <Percent view={view} series="gvc_dva_share" partner={all}/> · {en ? "Atlas ratio" : "Atlas 计算"}</p>
      <Origins view={view}/>
      <FigaroDisclosure id="figaro-sector-evidence" title={en ? "Compare enterprise control, investment and merchandise in the same year" : "比较同年的企业控制、投资与商品贸易"}>
        <SectorEvidence country={country.id} industry={sector} year={year} locale={locale}/>
      </FigaroDisclosure>
    </> : <>
      <History view={view}/>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">{(["gvc_backward","gvc_forward","gvc_participation"] as const).map(s =>
        <li key={s}>{figaroSeriesLabel(s,locale)} · <Percent view={view} series={s} partner={all}/></li>)}</ul>
      <Origins view={view}/><Destinations view={view}/><Exposure view={view}/>
    </>}
    <FigaroSource store={store} geo={geo} tables={sourceTables} locale={locale}/>
  </div>;
}

export function FigaroContext({countries, kind, locale}: {countries:CountryOption[]; kind:"country"|"industry"; locale:Locale}) {
  const [selected, setCountry] = useState("");
  const country = countries.length === 1 ? countries[0] : countries.find(c=>c.id === selected);
  const en = locale === "en";
  const title = kind === "country" ? (en ? "Global value chains and final demand (FIGARO)" : "全球价值链与最终需求（FIGARO）") :
    (en ? "Value added in automotive, electronics and electrical equipment exports" : "汽车、电子和电气设备出口中的增加值");
  return <FigaroDisclosure id={"figaro-" + kind} title={title}>
    {countries.length > 1 && <label className="mb-3 block">{en ? "FIGARO reporting country" : "FIGARO 报告国"}{" "}
      <select className="field-control" value={country?.id ?? ""} onChange={e=>setCountry(e.target.value)}>
        <option value="">{en ? "Choose a country" : "选择报告国"}</option>
        {countries.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label>}
    {country && <ResearchFigures key={country.id} country={country} kind={kind} locale={locale}/>}
  </FigaroDisclosure>;
}
