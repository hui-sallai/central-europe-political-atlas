"use client";

import { useEffect, useState } from "react";
import { localeNumber, type Locale } from "@/i18n/config";
import type { Observation } from "@/types/Observation";
import { fatsObservation, loadFatsResearch, type FatsStore } from "@/lib/fatsResearch";
import { fatsCellStatus, fatsEligibilityLabel, fatsReasonLabel } from "@/lib/fatsLabels";
import { fatsExplorerHref } from "@/lib/fatsNavigation";
import { figaroReasonLabel, figaroValue } from "@/lib/figaroResearch";
import { FigaroDisclosure as ResearchDisclosure, FigaroSource, figaroHref, useFigaro } from "./FigaroShared";
import { workspaceToolLink } from "./workspaceLinks";

export type ElectricityPrice = Pick<Observation,"indicator"|"country_slug"|"year"|"value"|"source_name">;
type Scope = {country:string; geo:string; year:number; locale:Locale};

const sectors = [
  {code:"C20", ebs:"C20", en:"Chemicals", zh:"化学品"},
  {code:"C23", ebs:"C22_C23", en:"Non-metallic minerals", zh:"非金属矿物"},
  {code:"C24", ebs:"C24_C25", en:"Basic metals", zh:"基本金属"},
];

function SectorFigures({country,geo,locale,year}:Scope) {
  const en = locale === "en";
  const {store, error, retry} = useFigaro();
  const [fats,setFats] = useState<FatsStore>();
  const [failed,setFailed] = useState(false);
  function loadFats() {
    loadFatsResearch().then(setFats).catch(() => setFailed(true));
  }
  useEffect(loadFats,[]);
  function percent(value:number) { return localeNumber(value,locale,{maximumFractionDigits:2}) + "%"; }
  const loading = en ? "Loading…" : "正在加载…";
  const retryLabel = en ? "Load failed. Retry" : "加载失败，重试";
  return <section className="space-y-4 text-sm" data-energy-industry>
    <p>{en ? "Energy balances and NACE industries differ. Chemicals cover C20–C21 in the energy balance. Iron and steel and non-ferrous metals are separate branches within C24. From 2021, FATS groups C23 with C22 and C24 with C25." :
      "能源平衡表与 NACE 行业边界不同。化工用能对应 C20–C21。钢铁与有色金属是 C24 内的不同分支。2021 年起，FATS 将 C23 与 C22、C24 与 C25 分别合并。"}</p>
    <div>
      <h4 className="font-semibold">FIGARO · {year}{year === 2024 && (en ? " · first estimate" : " · 初步估计")}</h4>
      <p>{en ? "Domestic value added as a share of the industry's gross exports to all destinations (Atlas ratio)." :
        "国内增加值占该行业向全球出口总额的比重（Atlas 计算）。"}</p>
      {error ? <button className="underline" onClick={retry}>{retryLabel}</button> : !store ? <p role="status">{loading}</p> : <>
        <ul>{sectors.map(s => {
          const result = figaroValue(store,"gvc_dva_share",geo,s.code,"TOTAL",year);
          return <li key={s.code}>{s.code} · {en ? s.en : s.zh} · {result.value === null ?
            figaroReasonLabel(result.reason,locale) : <a className="underline"
              href={figaroHref(locale,{series:"gvc_dva_share",geo,industry:s.code,counterpart:"TOTAL",year})}>{percent(result.value)}</a>}</li>;
        })}</ul>
        <FigaroSource tables={["naio_10_fgdm","naio_10_fgte"]} store={store} geo={geo} locale={locale}/>
      </>}
    </div>
    <div>
      <h4 className="font-semibold">FATS · {year}</h4>
      <p>{en ? "Employment in foreign-controlled enterprises as a share of all employment in the published industry." :
        "外国控制企业就业人数占所列行业全部就业人数的比重。"}</p>
      {failed ? <button className="underline" onClick={()=>{setFailed(false);loadFats();}}>{retryLabel}</button> : !fats ? <p role="status">{loading}</p> : <>
        <ul>{sectors.map(s => {
          const industry = year >= 2021 ? s.ebs : s.code;
          const selection = {industry, framework:year >= 2021 ? "ifats_ebs" : "ifats_fats", measure:"employment"} as const;
          const result = fatsObservation(fats,selection,country,year);
          return <li key={s.code}>{industry} · {result.share === null ? fatsReasonLabel(result.reason,locale) :
            <><a className="underline" href={fatsExplorerHref(locale,{...selection,countries:[country],year})}>{percent(result.share)}</a>
              {" · "}{fatsEligibilityLabel(result.eligibility,locale)}</>}
            {[result.numerator,result.denominator].some(c=>c?.flag) &&
              <> · {fatsCellStatus(result.numerator,locale)} / {fatsCellStatus(result.denominator,locale)}</>}
          </li>;
        })}</ul>
        <p className="mt-2">{fats.manifest.disclosure[locale]}</p>
      </>}
    </div>
  </section>;
}

export function EnergyIndustry({prices,...scope}:Scope & {prices:ElectricityPrice[]}) {
  const {year,country,locale} = scope;
  const en = locale === "en";
  return <section className="space-y-3" data-energy-prices>
    <h4 className="font-semibold">{en ? "Electricity prices" : "电价"} · {year} · EUR/kWh</h4>
    <p className="text-sm">{en ? "Atlas annual mean of the two Eurostat semester prices." : "Atlas 取 Eurostat 上、下半年价格的算术平均值。"}</p>
    <ul className="text-sm">{["industrial_electricity_price","household_electricity_price"].map((indicator,i)=>{
      const price = prices.find(p=>p.country_slug===country && p.indicator===indicator && p.year===year);
      const href = workspaceToolLink("/data/",locale,{compare_countries:country,comparison_indicator:"annual:"+indicator,comparison_period:year});
      return <li key={indicator}><a className="underline" href={href}>{i===0 ? (en ? "Industrial" : "工业") : (en ? "Household" : "居民")}</a>
        {" · "}{price?.value != null ? localeNumber(price.value,locale,{maximumFractionDigits:6}) + " · " + price.source_name :
          en ? "No annual profile value for this year" : "该年无年度档案值"}</li>;
    })}</ul>
    <a className="inline-block text-sm underline" href={workspaceToolLink("/data/",locale,{
      compare_countries:country,comparison_indicator:"macro:hicp_energy_annual_rate:yoy_rate",compare_frequency:"monthly",
      compare_from:year+"-01",compare_to:year+"-12"
    })}>{en ? "Monthly HICP energy inflation · year-on-year (%)" : "月度 HICP 能源价格同比涨幅（%）"}</a>
    <ResearchDisclosure id="energy-sectors" title={en ? "Industry evidence · FIGARO and FATS" : "行业证据 · FIGARO 与 FATS"}>
      <SectorFigures {...scope}/>
    </ResearchDisclosure>
  </section>;
}
