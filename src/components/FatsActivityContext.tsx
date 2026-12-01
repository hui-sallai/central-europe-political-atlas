"use client";
import { TradeProductContext } from "./TradeProductContext";

import { useEffect, useMemo, useState } from "react";
import { localeNumber, type Locale } from "@/i18n/config";
import { fatsControllers, fatsObservation, fatsSource, fatsYears, loadFatsResearch,
  type FatsFramework, type FatsMeasure, type FatsObservation, type FatsStore } from "@/lib/fatsResearch";
import { fatsMeasureLabel, fatsEligibilityLabel, fatsCellStatus, fatsReasonLabel } from "@/lib/fatsLabels";
import { fatsExplorerHref } from "@/lib/fatsNavigation";
import { fdiExplorerHref, fdiHistory, fdiSource, fdiStatusLabel, loadFdiStore, type FdiStore } from "@/lib/fdiResearch";
import { inwardPartnerShares } from "@/lib/fatsFdiContext";

type Country = { id: string; name: string };
type Context = "country" | "investment" | "industry";
const tr = (l: Locale, en: string, zh: string) => l === "en" ? en : zh;
const measures: FatsMeasure[] = ["employment", "value_added", "turnover", "enterprises"];
const cellStyle = "border-t border-[var(--line)] py-2 pr-4 text-left align-top";
const notice = "text-sm text-[var(--muted)]";
const business = (f: FatsFramework) => f === "ifats_ebs" ? "B-S_X_O_S94" : "B-N_S95_X_K";
function Source({ observation: o, store, locale }: { observation: FatsObservation; store: FatsStore; locale: Locale }) {
  const cells = [o.numerator, o.denominator];
  const queries = [...new Set(cells.flatMap(c => c ? [c.query] : []))];
  return <span className="block text-xs">
    {cells.map((cell, i) => <span key={i}>{i === 0 ? tr(locale, "Numerator", "分子") : tr(locale, " / denominator", " / 分母")} · {fatsCellStatus(cell,locale)}</span>)}
    {queries.map(q => { const s = fatsSource(store, q); return <a className="ml-2 underline" href={s.url} key={q} title={s.title}>Eurostat {s.table} · {s.retrieved.slice(0,10)}</a>; })}
  </span>;
}

function ActivityTable({ store, country, year, framework, industries, locale }: {
  store: FatsStore; country: string; year: number; framework: FatsFramework; industries: string[]; locale: Locale;
}) {
  const t = (en: string, zh: string) => tr(locale,en,zh);
  return <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Enterprise activity table","企业活动表")}>
    <table className="w-full text-sm"><caption className="py-2 text-left font-semibold">{t("Foreign-controlled enterprise activity","外国控制企业活动")} · {year} · {framework === "ifats_ebs" ? "EBS" : "FATS"}</caption>
    <thead><tr>{[t("Industry and measure","行业与指标"),t("Foreign-controlled level","外国控制企业数值"),t("Share of all enterprises’ activity","占该行业全部企业活动的比重"),t("Scope and sources","比较范围与来源")].map(label => <th className={cellStyle} scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{industries.flatMap(industry => measures.map(measure => {
      const selection = { framework, industry, measure };
      const o = fatsObservation(store, selection, country, year);
      const unit = measure === "employment" ? t("persons","人") : measure === "enterprises" ? t("enterprises","家") : t("million EUR","百万欧元");
      return <tr key={industry + measure} data-fats-cell={industry + "/" + measure}>
        <th scope="row" className={cellStyle}><a className="underline" href={fatsExplorerHref(locale,{...selection,countries:[country],year})}>{industry} · {fatsMeasureLabel(measure, framework, locale)}</a></th>
        <td className={cellStyle}>{localeNumber(o.numerator?.value,locale)} {unit}</td><td className={cellStyle}>{o.share == null ? "—" : localeNumber(o.share,locale,{maximumFractionDigits:2})+"%"}</td>
        <td className={cellStyle}>{fatsEligibilityLabel(o.eligibility,locale)}{o.share===null && <> · {fatsReasonLabel(o.reason,locale)}</>}<Source observation={o} store={store} locale={locale}/></td></tr>;
    }))}</tbody></table></div>;
}

function Investment({store,country,year,economy,locale}:{store:FdiStore;country:string;year:number;economy:string;locale:Locale}) {
  const t = (en:string,zh:string) => tr(locale,en,zh);
  const pairs = useMemo(() => inwardPartnerShares(store,country,year,economy),[store,country,year,economy]);
  const source = fdiSource(store,"pos_partner");
  return <div data-fats-fdi className="space-y-2"><h3 className="font-semibold">{t("Financial investment positions","金融投资头寸")} · {year}</h3>
    <ul>{["fdi_inward_position_pct_gdp","fdi_inward_position_pct_gdp_nspe"].map((series,i)=>{
      const r=fdiHistory(store,series,country).find(row=>row.period===String(year));
      return <li key={series}><a className="underline" href={fdiExplorerHref(locale,[country],series,year,year)}>{i?t("Inward position excluding special-purpose entities","内向头寸（不含特殊目的实体）"):t("Inward position, all entities","全部实体内向头寸")}</a> · {r?.value != null ? localeNumber(r.value,locale)+"%":"—"} {t("of GDP","占 GDP")} · {r?fdiStatusLabel(r.status,locale)+(r.obs_flag?" ("+r.obs_flag+")":""):t("No admitted observation","无准入观测")} · <a className="underline" href={fdiSource(store,"indicators").url}>Eurostat</a></li>;
    })}</ul>
    {economy && <><p className="font-semibold">{economy} · {t("Share of the same-basis world inward position","占同口径全球内向头寸的比重")}</p>
    <ul>{(["immediate","ultimate"] as const).map(k=>{const p=pairs[k];return <li key={k} data-counterpart={k}>{k==="immediate"?t("Immediate counterpart","直接交易对手"):t("Ultimate investor","最终投资者")} · {p.share==null?"—":localeNumber(p.share,locale,{maximumFractionDigits:2})+"%"} · {[p.numerator,p.denominator].map(r=>r?fdiStatusLabel(r.status,locale)+(r.obs_flag?" ("+r.obs_flag+")":""):t("No admitted observation","无准入观测")).join(" / ")} · <a className="underline" href={source.url}>Eurostat {source.table}</a></li>;})}</ul></>}
    <p className={notice}>{t("FDI records a financial relationship from 10% of voting power. FATS allocates enterprise activity to the ultimate controller. Each percentage uses its own denominator.","FDI 按至少 10% 投票权识别直接投资关系。FATS 按最终控制者归属企业活动。各项百分比使用各自的分母。")}</p>
  </div>;
}

export function FatsActivityContext({countries,locale,context}:{countries:Country[];locale:Locale;context:Context}) {
  const [open,setOpen] = useState(false), [attempt,setAttempt]=useState(0);
  const [store,setStore]=useState<FatsStore>(), [investment,setInvestment]=useState<FdiStore>(), [failed,setFailed]=useState(false);
  const [selected,setSelected]=useState(""),[year,setYear]=useState(2024),[sector,setSector]=useState("C"),[controller,setController]=useState("");
  const selectedCountry=countries.find(c=>c.id===selected) ?? (countries.length===1?countries[0]:undefined);
  const country=selectedCountry?.id ?? "";
  const fiscal=context==="investment", framework:FatsFramework=year>=2021?"ifats_ebs":"ifats_fats", total=business(framework);
  const t=(en:string,zh:string)=>tr(locale,en,zh);
  useEffect(()=>{
    if (!open || !country) return;
    let active=true;
    Promise.all([loadFatsResearch(),fiscal?loadFdiStore():Promise.resolve(undefined)]).then(([s,f])=>{
      if(active){setStore(s);setInvestment(f);setFailed(false);}
    },()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[open,country,fiscal,attempt]);
  useEffect(()=>{
    if (!fiscal) return;
    const revealTrade = () => {
      if (location.hash === "#capital-control-trade") {
        const panel = document.getElementById("foreign-enterprise-activity") as HTMLDetailsElement | null;
        if (panel) panel.open = true;
      }
    };
    revealTrade();
    window.addEventListener("hashchange", revealTrade);
    return () => window.removeEventListener("hashchange", revealTrade);
  },[fiscal]);
  const selection={framework,industry:total,measure:"employment" as const};
  const codes=store && country ? fatsControllers(store,selection,[country]) : [];
  const validController=codes.includes(controller)?controller:"";
  const controllerObs=store&&validController?fatsObservation(store,{...selection,controller:validController},country,year):null;
  const title=context==="country"?t("Foreign-controlled enterprises","外国控制企业"):fiscal?t("Investment positions and enterprise activity in the same year","同年投资头寸与企业活动"):t("Foreign control by industry","分行业的外国控制情况");
  return <details id="foreign-enterprise-activity" data-fats-context={context} className="editorial-panel mt-5 min-w-0 scroll-mt-28 p-4" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer text-lg font-semibold">{title}</summary>
    {open&&<div className="mt-3 space-y-4">{countries.length>1 && <label>{t("Reporting country","报告国")} <select className="field-control" value={country} onChange={e=>setSelected(e.target.value)}><option value="">{t("Choose a country","选择国家")}</option>{countries.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
    {country && <><label>{t("Reference year","参照年份")} <select className="field-control" value={year} onChange={e=>setYear(Number(e.target.value))}>{[...fatsYears("ifats_ebs"),...fatsYears("ifats_fats")].sort((a,b)=>b-a).map(y=><option key={y}>{y}</option>)}</select></label>
    <p>{selectedCountry?.name} · {year} · {framework==="ifats_ebs"?t("European Business Statistics, 2021–2024","欧洲商业统计框架，2021–2024 年"):t("Historical FATS Regulation, 2008–2020","历史 FATS 法规，2008–2020 年")} · {t("Business economy","商业经济总体")} {total}</p>
    {country==="poland"&&<p className={notice}>{t("Poland’s 2008–2022 employment population covered about 62–66% of the SBS total. The 2023 total has a break (b), and foreign employment has a definition flag (d) in 2023 and 2024. Published shares and EGI use different population evidence.","波兰 2008–2022 年就业总体约为 SBS 总体的 62–66%。2023 年总数带断点标记 b，2023 和 2024 年外国控制企业就业带定义标记 d。公布的份额与 EGI 指标具有不同的总体依据。")}</p>}
    {country==="serbia"&&<p className={notice}>{t("Serbian FATS coverage starts in 2021. Earlier SBS records cannot supply enterprise activity.","塞尔维亚 FATS 自 2021 年开始覆盖。较早的 SBS 记录不能用作企业活动观测。")}</p>}
    {failed?<button type="button" className="underline" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>{t("Data could not load. Retry","数据未能载入，重试")}</button>:!store?<p role="status">{t("Loading enterprise observations…","正在载入企业观测…")}</p>:<>
      <label>{t("Manufacturing industry","制造业行业")} <select className="field-control" value={sector} onChange={e=>setSector(e.target.value)}>
       {[["C",t("All manufacturing","制造业整体")],["C27",t("Electrical equipment","电气设备")],["C29",t("Motor vehicles, trailers and semi-trailers","汽车、挂车及半挂车")],["C29_C30",t("Motor vehicles and other transport equipment","汽车及其他运输设备")]].map(([k,v])=><option key={k} value={k}>{k} · {v}</option>)}</select></label>
      <ActivityTable store={store} country={country} year={year} framework={framework} industries={[total,sector]} locale={locale}/>
      <p className={notice}>{t("The industry share divides foreign-controlled activity by all activity in the same industry. C27 covers electrical equipment, including activities beyond batteries. C29_C30 includes other transport equipment. A dash means no publishable figure for this selection.","行业份额的分子为外国控制企业活动、分母为同一行业的全部企业活动。C27 包含电池以外的电气设备。C29_C30 包含其他运输设备。破折号表示该选择没有可公布数值。")}</p>
      <label>{t("Controlling economy in the admitted extract","准入提取中的控制经济体")} <select className="field-control" value={validController} onChange={e=>setController(e.target.value)}>
        <option value="">{t("Choose a controlling economy","选择控制经济体")}</option>{codes.map(code=><option key={code} value={code}>{code} · {store.manifest.tables[framework==="ifats_ebs"?"fats_ctrl":"fats_g1b_08"]?.controlling_economies[code]?.label ?? code}</option>)}</select></label>
      {controllerObs&&<p data-controller-share><a className="underline" href={fatsExplorerHref(locale,{...selection,controller:validController,countries:[country],year})}>{t("Employment under this ultimate controller / all foreign-controlled employment","该最终控制者所属企业就业人数 / 全部外国控制企业就业人数")}</a> · {controllerObs.share==null?"—":localeNumber(controllerObs.share,locale,{maximumFractionDigits:2})+"%"}<Source observation={controllerObs} store={store} locale={locale}/></p>}
      <p className={notice}>{t("Coverage is a selected subset. Country groups overlap and cannot be added. Availability depends on the year and source cell.","仅覆盖选定经济体。经济体分组存在重叠，不得加总。可用性取决于年份和来源单元格。")}</p>
      {fiscal&&investment&&<><Investment store={investment} country={country} year={year} economy={validController} locale={locale}/>
        <TradeProductContext kind="investment" locale={locale} countries={[{id:country,name:selectedCountry?.name ?? country}]}
          fixedYear={year} bridge={{fats:store,fdi:investment,controller:validController}}/></>}
      <p className={notice}>{store.manifest.disclosure[locale]}</p>
    </>}</>}</div>}
  </details>;
}
