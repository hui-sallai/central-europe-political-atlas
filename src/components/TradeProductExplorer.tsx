"use client";

import { useEffect, useState } from "react";
import { localeNumber, type Locale } from "@/i18n/config";
import { useLocale } from "@/i18n/LocaleProvider";
import type { Country } from "@/types/researchData";
import {
  loadTradeProducts, tradeCommonYears, tradeHistoryBreak, tradeMetrics, tradePartnerBasisLabel,
  tradePartners, tradeProducts, tradeReasonLabel, tradeResult, tradeSourceQuery,
  type TradeMetric, type TradeSelection, type TradeStore,
} from "@/lib/tradeProductResearch";
import { tradeProductLabel } from "@/lib/tradeProductLabels";
import { ResearchTimeSeriesChart } from "./ResearchTimeSeriesChart";
import { ScrollableTableRegion } from "./ScrollableTableRegion";
import { TradeProductSources } from "./TradeProductSources";

type Reporter = Pick<Country, "slug" | "name" | "name_zh">;
const classifications = { hs2: "HS2", hs46: "HS4/HS6", cpa: "CPA 2.2", bec4: "BEC Rev. 4" };
const measures: Record<TradeMetric, [string,string]> = {
  value: ["贸易额（欧元）","Trade value (EUR)"], mass: ["净重（公斤）","Net mass (kg)"],
  product_share: ["占本国同向货物贸易的份额","Share of national merchandise trade"],
  partner_share: ["伙伴占该商品贸易的份额","Partner share of product trade"],
  balance: ["商品贸易差额","Merchandise trade balance"], unit_value: ["单位价值（欧元/公斤）","Unit value (EUR/kg)"],
  product_hhi: ["商品集中度区间","Product concentration interval"], partner_hhi: ["伙伴集中度区间","Partner concentration interval"],
  eu27_rca: ["出口专业化（欧盟27国参照）","Export specialisation (EU27 reference)"],
  atlas10_rca: ["出口专业化（Atlas 十国参照）","Export specialisation (Atlas-10 reference)"],
};
const palette = ["#246a87","#a6453c","#64803c","#8753a1","#b06d20","#287e71","#756047","#385982","#813458","#666"];
const control = "field-control mt-1 block w-full min-w-0";
const partnerNames: Record<string,[string,string]> = { WORLD:["世界","World"],INT_EU27_2020:["欧盟27国内部（固定成员）","Intra-EU27 (fixed membership)"],EXT_EU27_2020:["欧盟27国外部（固定成员）","Extra-EU27 (fixed membership)"] };

function partnerName(code:string,locale:Locale) {
  const aggregate = partnerNames[code];
  if (aggregate) return aggregate[locale === "en" ? 1 : 0];
  const region = code === "XS" ? "RS" : code === "UK" ? "GB" : code;
  return /^[A-Z]{2}$/.test(region) ? new Intl.DisplayNames([locale],{type:"region"}).of(region) ?? code : code;
}

function changeSelection(changes:Record<string,string>) {
  const url = new URL(location.href);
  for (const [key,value] of Object.entries(changes)) {
    if (value) url.searchParams.set(key,value);
    else url.searchParams.delete(key);
  }
  if (url.href === location.href) return;
  history.pushState(history.state,"",url);
  dispatchEvent(new PopStateEvent("popstate"));
}

function Selector({label,value,entries,onChange}:{label:string;value:string;entries:[string,string][];onChange:(value:string)=>void}) {
  return <label className="min-w-0 text-sm">{label}<select className={control} value={value} onChange={event=>onChange(event.target.value)}>
    {!entries.some(([code])=>code===value) && <option value={value}>{value || "—"}</option>}
    {entries.map(([code,name])=><option key={code} value={code}>{name}</option>)}
  </select></label>;
}

function Results({store,selection,chosen,reference,locale}:{store:TradeStore;selection:TradeSelection;chosen:Reporter[];reference:string|null;locale:Locale}) {
  const en = locale==="en";
  const common = tradeCommonYears(store,selection,chosen.map(c=>c.slug));
  const parsed = reference === null ? common.at(-1) : Number(reference);
  const year = parsed !== undefined && store.years.includes(parsed) && (reference===null || String(parsed)===reference) ? parsed : undefined;
  const observations = chosen.map(country=>({country,result:year===undefined ? null : tradeResult(store,selection,country.slug,year)}));
  const evidence = observations.flatMap(({result})=>result?.inputs ?? []);
  const queries = Array.from(new Set([...chosen.map(country=>tradeSourceQuery(store,selection,country.slug)),...evidence.map(cell=>cell.query)].filter((q):q is string=>Boolean(q))));
  const countryName = (country:Reporter)=>en?country.name:country.name_zh;
  const format = (n:number)=>localeNumber(n,locale,{maximumFractionDigits:6});
  const metricName = measures[selection.metric][en?1:0];
  const interval = selection.metric==="partner_hhi" || selection.metric==="product_hhi";
  const historical = chosen.map((country,i)=>({
    id:country.slug,label:countryName(country),color:palette[i % palette.length],
    points:store.years.map((y,index)=>{
      const result = tradeResult(store,selection,country.slug,y);
      const boundary = index>0 && tradeHistoryBreak(selection.classification,country.slug,store.years[index-1],y);
      return {x:y,y:result.value,breakBefore:boundary,unit:result.unit,detail:result.reason ? tradeReasonLabel(result.reason,locale) : ""};
    }),
  }));
  return <>
    <p className="mt-4 text-sm" data-product-common-years>{en?"Eligible common years":"可比共同年份"} · {common.length?common.join(", "):en?"No eligible common year for this selection.":"此选择没有符合条件的共同年份。"}</p>
    <div className="mt-3 max-w-xs"><Selector label={en?"Reference year":"参照年份"} value={reference ?? ""} entries={[
      ["",en?"Latest eligible common year":"最新可比共同年份"], ...store.years.map(y=>[String(y),String(y)] as [string,string]),
    ]} onChange={v=>changeSelection({year:v})}/></div>
    {!common.length && <ul className="mt-2 text-sm">{chosen.map(country=>{
      const history=store.years.map(y=>tradeResult(store,selection,country.slug,y));
      const years=store.years.filter((_,i)=>history[i].eligible);
      const reasons=[...new Set(history.map(r=>r.reason).filter(Boolean))];
      return <li key={country.slug}>{countryName(country)} · {years.length ? years.join(", ") : reasons.map(r=>tradeReasonLabel(r,locale)).join(" ")}</li>;
    })}</ul>}
    {reference!==null && year===undefined && <p role="alert">{en?"Unsupported reference year":"不支持的参照年份"} · {reference}</p>}
    {year!==undefined && !common.includes(year) && <p role="status">{en?"The selected year is outside the common comparison. Individual published values and coverage limits appear below.":"所选年份不在可比交集中。下表列出各国当年已公布数值及覆盖限制。"}</p>}
    {year!==undefined && <ScrollableTableRegion label={metricName}><table className="research-data-table mt-3 w-full min-w-[400px] text-left text-sm">
      <caption>{year} · {metricName}</caption><thead><tr>{[en?"Reporter":"报告国",en?"Result":"数值",en?"Scope and evidence":"口径与证据"].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{observations.map(({country,result:r})=><tr key={country.slug} data-product-result={country.slug}><th scope="row">{countryName(country)}</th>
        <td className="metric-number">{r?.interval ? `[${format(r.interval.lower)}, ${format(r.interval.upper)}]` : r?.value!=null ? `${format(r.value)} ${r.unit}` : "—"}</td>
        <td>{r?.reason && <p>{tradeReasonLabel(r.reason,locale)}</p>}
          {r?.interval && <><p>{en?"Selected coverage":"所选覆盖率"} {format(100*r.interval.coverage)}% · {en?"Residual":"未分配份额"} {format(100*r.interval.residual)}%</p>
            <p>{r.interval.approximationEligible ? (en?"The lower bound qualifies as an approximation under the 5% residual screen.":"剩余份额不超过 5%，下界可作近似值。") : (en?"Use the interval; residual coverage exceeds the approximation threshold.":"剩余份额超出近似门槛，请使用区间。")}</p></>}
          {r?.reporterContributionPct!=null && <p>{en?"Reporter share of reference exports":"报告国占参照组出口的份额"} {format(r.reporterContributionPct)}%</p>}
          {r?.status==="published_zero" && <p>{en?"Published zero":"来源公布为零"}</p>}
          <p>{tradePartnerBasisLabel(country.slug,selection.partner,selection.flow,year,locale)}</p>
          {r && r.inputs.length>0 && <details><summary>{en?"Source observations":"原始观测"} ({r.inputs.length})</summary><ul className="break-all">{r.inputs.map((c,i)=><li key={c.id+"-"+i}>{c.id} · {format(c.value)} {c.indicator}</li>)}</ul></details>}
        </td></tr>)}</tbody></table></ScrollableTableRegion>}
    {selection.metric==="unit_value" && <p className="text-sm">{en?"Unit value divides declared value by published net mass. Product mix and valuation affect EUR/kg.":"单位价值为申报金额除以公布净重；商品组合和估值均会影响每公斤欧元数。"}</p>}
    {selection.metric==="balance" && <p className="text-sm">{en?"Exports use FOB valuation and imports use CIF.":"出口按 FOB 计价，进口按 CIF 计价。"}</p>}
    {(selection.metric==="eu27_rca" || selection.metric==="atlas10_rca") && <p className="text-sm">{en?"The reference is the selected fixed group’s merchandise exports to WORLD, including trade between group members. Both the product and TOTAL must be published for each reference member.":"参照组为固定成员对世界的货物出口，含成员间贸易。每个参照成员须同时公布该商品和合计出口。"}</p>}
    {interval && <p className="text-sm">{en?"Bounds use published disjoint components and the undistributed share of the published total. The lower bound omits concentration attributable to the residual; the upper bound permits its concentration.":"区间依据互不重叠的公布分项以及总额中的剩余份额。下界只计已知分项，上界允许剩余份额集中。"}</p>}
    {!interval && historical.some(s=>s.points.some(p=>p.y!==null)) && <ResearchTimeSeriesChart title={metricName} xKind="number" xLabel={en?"Reference year":"参照年份"} yLabel={historical.flatMap(s=>s.points).find(p=>p.y!==null)?.unit || metricName} series={historical} interactive detailTable/>}
    {(selection.classification==="hs2" || selection.classification==="hs46") && <p className="text-sm">{en?"HS edition breaks: 2007, 2012, 2017 and 2022. Chapter contents can change across editions.":"HS 换版年份为 2007、2012、2017 和 2022 年，跨版本章目内容可能变化。"}</p>}
    <TradeProductSources store={store} queries={queries} locale={locale}/>
  </>;
}

function TradeView({countries,store,search,locale}:{countries:Reporter[];store:TradeStore;search:string;locale:Locale}) {
  const en=locale==="en", languageIndex=en?1:0;
  const params=new URLSearchParams(search);
  const rawClass=params.get("cls") ?? "hs2", rawFlow=params.get("flow") ?? "x";
  const classification = Object.hasOwn(classifications,rawClass)?rawClass as TradeSelection["classification"]:null;
  const products=classification?tradeProducts(store,classification):[];
  const product=params.get("product") ?? "TOTAL", partner=params.get("partner") ?? "WORLD";
  const partners=classification?tradePartners(store,classification,product):[];
  const flow=rawFlow==="m"?"imports":"exports";
  const metrics=classification?tradeMetrics(store,classification,product,partner,flow):[];
  const measure=params.get("metric") ?? "value";
  const slugs=params.get("geo")?.split(",") ?? [];
  const chosen=countries.filter(c=>slugs.includes(c.slug));
  const valid=classification && ["m","x"].includes(rawFlow) && chosen.length===slugs.length && products.includes(product) && partners.includes(partner) && metrics.includes(measure as TradeMetric);
  const invalid = [!classification && rawClass,!["m","x"].includes(rawFlow) && rawFlow,!products.includes(product) && product,!partners.includes(partner) && partner,!metrics.includes(measure as TradeMetric) && measure,chosen.length!==slugs.length && slugs.join(",")].filter(Boolean).join(" · ");
  return <>
    <fieldset className="mt-3"><legend className="font-semibold">{en?"Reporting countries":"报告国家"}</legend><div className="flex flex-wrap gap-x-4 gap-y-2">{countries.map(c=><label key={c.slug}><input type="checkbox" checked={slugs.includes(c.slug)} onChange={ev=>changeSelection({geo:(ev.target.checked?[...slugs,c.slug]:slugs.filter(s=>s!==c.slug)).join(",")})}/> {en?c.name:c.name_zh}</label>)}</div></fieldset>
    <div className="my-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Selector label={en?"Classification":"商品分类"} entries={Object.entries(classifications)} value={rawClass} onChange={v=>changeSelection({cls:v,product:"TOTAL",partner:"WORLD",metric:"value"})}/>
      <Selector label={en?"Trade flow":"贸易流向"} entries={[["x",en?"Exports":"出口"],["m",en?"Imports":"进口"]]} value={rawFlow} onChange={v=>changeSelection({flow:v})}/>
      <Selector label={en?"Product code":"商品代码"} entries={products.map(p=>[p,classification?tradeProductLabel(classification,p,locale):p])} value={product} onChange={v=>changeSelection({product:v})}/>
      <Selector label={en?"Trade partner":"贸易伙伴"} entries={partners.map(p=>[p,partnerName(p,locale)+" · "+p])} value={partner} onChange={v=>changeSelection({partner:v})}/>
      <Selector label={en?"Measure":"研究指标"} entries={metrics.map(k=>[k,measures[k][languageIndex]])} value={measure} onChange={v=>changeSelection({metric:v})}/>
    </div>
    {!valid && <p role="alert">{en?"The combination is outside the admitted selection. Change the indicated controls.":"此组合超出准入范围，请调整对应选择。"} {invalid} · <a className="underline" href="?tab=trade">{en?"Reset selection":"重置选择"}</a></p>}
    {valid && chosen.length>0 ? <Results store={store} selection={{classification,product,partner,flow,metric:measure as TradeMetric}} chosen={chosen} reference={params.get("year")} locale={locale}/> :
      <>{chosen.length===0 && <p>{en?"Select a reporting country to inspect its published history.":"选择报告国以查看其公布的历史数据。"}</p>}<TradeProductSources store={store} queries={[]} locale={locale}/></>}
  </>;
}

export function TradeProductExplorer({countries,search}:{countries:Reporter[];search:string}) {
  const locale=useLocale(), en=locale==="en";
  const [store,setStore]=useState<TradeStore|null>(null);
  const [failed,setFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let active=true;
    loadTradeProducts().then(data=>{if(active)setStore(data);},()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[attempt]);
  return <section className="mt-6 min-w-0" data-product-trade-explorer data-parse-ms={store?.timings.parseMs} data-index-ms={store?.timings.indexMs} aria-label={en?"Product trade":"商品贸易结构"}>
    <h2 className="text-2xl font-semibold">{en?"Merchandise trade by product":"分商品货物贸易"}</h2>
    {store ? <TradeView countries={countries} store={store} search={search} locale={locale}/> : failed ?
      <p role="alert">{en?"The verified trade extract could not be loaded.":"无法加载已核验的贸易数据。"} <button type="button" className="underline" onClick={()=>{setFailed(false);setAttempt(v=>v+1);}}>{en?"Try again":"重试"}</button></p> :
      <p role="status">{en?"Loading Eurostat Comext observations…":"正在加载 Eurostat Comext 观测数据…"}</p>}
  </section>;
}
