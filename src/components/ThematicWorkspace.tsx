"use client";
import { EnergyFundingContext } from "./EnergyFundingContext";
import type { ElectricityPrice } from "./EnergyIndustry";
import { FigaroContext } from "./FigaroContext";
import { TradeProductContext } from "./TradeProductContext";
import Link from "next/link";
import {useEffect,useState} from "react";
import {localizedRoute,type Locale} from "@/i18n/config";
import type {Bi,CoverageRow,EventMapping,FundingRecord,InvestmentRecord,Theme,indicatorCatalogue} from "@/lib/thematicResearch";
import {ThematicCase,type ThematicCaseData} from "./ThematicCase";
import {FatsActivityContext} from "./FatsActivityContext";
import {FdiThematicCoverage} from "./FdiThematicCoverage";
import {ThematicEvidence} from "./ThematicEvidence";
import {policyIndicator} from "@/lib/policyObservationWindow";
import {panelGate} from "@/lib/panelData";
import {workspaceToolLink} from "./workspaceLinks";

import {ThematicInvestments,type ProjectCitation} from "./ThematicInvestments";

type Props={
  highlights:Record<string,{id:string;label:string;period:string;figure:string|null;href:string}[]>;
  citations:ProjectCitation[];
  prices?:ElectricityPrice[];
  theme:Theme;locale:Locale;cases:ThematicCaseData[];countries:{id:string;name:string}[];coverage:CoverageRow[];
  mappings:EventMapping[];catalogue:typeof indicatorCatalogue;limitations:Record<string,Bi>;
  investments:InvestmentRecord[];funding:(FundingRecord&{sourceUrl?:string;sourceTitle?:string;programmeTitle:string})[];
  applicability:{country:string;programmes:Record<string,string>}[];programmes:Record<string,string>;
  themeNav:{id:string;title:string}[];stages:Record<string,string>;
};
function PolicyWindowEntry({data, selection, name, locale}: {
  data: ThematicCaseData; selection: string[]; name: (country: string) => string; locale: Locale;
}) {
  const [chosenPeer, setChosenPeer] = useState("");
  const event = data.events.find(row => row.event_id === data.record.extends?.event_id);
  const indicator = event && policyIndicator(event.event_id);
  const milestone = indicator && data.milestones.find(row => row.id === indicator.defaultStage);
  if (!event || !indicator || !milestone?.event_date) return null;
  const en = locale === "en";
  const peers = selection.filter(country => country !== event.country);
  const peer = peers.length === 1 ? peers[0] : peers.includes(chosenPeer) ? chosenPeer : "";
  const href = workspaceToolLink("/models/", locale, {
    tab: "run", skill: "event_window_analysis", country: event.country, event: event.event_id,
    section: "case", policy_anchor: milestone.id, policy_peer: peer,
  }) + "#policy-observations";
  const title = data.record.title[en ? "en" : "zh"];
  const series = indicator.label[en ? "en" : "zh"];
  return <div className="space-y-1 text-sm">
    {peers.length > 1 && <label className="block">
      {en ? "Compare the case country with" : "案例国家的比较对象"}
      <select className="field-control ml-2" value={peer} onChange={e => setChosenPeer(e.currentTarget.value)}>
        <option value="">{en ? "Case country only" : "仅查看案例国家"}</option>
        {peers.map(id => <option key={id} value={id}>{name(id)}</option>)}
      </select>
    </label>}
    <Link className="font-semibold underline" data-theme-policy-window href={href}>
      {title} · {en ? `Compare monthly observations around ${milestone.event_date}` : `比较 ${milestone.event_date} 前后的月度观测`}
    </Link>
    <p>{series} · {name(event.country)}{peer && (en ? ` and ${name(peer)}` : `与${name(peer)}`)}</p>
  </div>;
}

export function ThematicWorkspace({highlights,prices,theme,locale,cases,countries,coverage,mappings,catalogue,limitations,investments,citations,funding,applicability,programmes,themeNav,stages}:Props) {
  const en=locale==="en", lang=en?"en":"zh", t=(a:string,b:string)=>en?a:b;
  const [selection,setSelection]=useState<string[]>([]),[caseId,setCaseId]=useState(""),[eventId,setEventId]=useState(""),[warning,setWarning]=useState(false);
  useEffect(()=>{
    function restore(){
      const params=new URLSearchParams(location.search), raw=params.get("countries")??params.get("country");
      // Keep only ids copied from the country list, never the raw query text: these ids build links.
      const requested=raw?raw.split(","):[];
      const ids=requested.flatMap(id=>countries.filter(c=>c.id===id).map(c=>c.id));
      const valid=ids.length===requested.length && new Set(ids).size===ids.length;
      setWarning(!valid); setSelection(valid?ids:[]);setCaseId(params.get("case")??"");setEventId(params.get("event")??"");
    }
    restore();window.addEventListener("popstate",restore);return ()=>window.removeEventListener("popstate",restore);
  },[countries]);
  const active=selection.length?selection:countries.map(c=>c.id);
  const name=(id:string)=>countries.find(c=>c.id===id)?.name??id;
  function change(ids:string[],nextCase:string,nextEvent=""){
    const url=new URL(location.href);
    for(const key of ["country","countries","case","case_window","case_series","event"])url.searchParams.delete(key);
    if(ids.length)url.searchParams.set(ids.length===1?"country":"countries",ids.join(","));
    if(nextCase)url.searchParams.set("case",nextCase);if(nextEvent)url.searchParams.set("event",nextEvent);
    history.pushState(null,"",url);setSelection(ids);setCaseId(nextCase);setEventId(nextEvent);setWarning(false);
  }
  const visibleCases=cases.filter(c=>[...c.record.countries,...c.record.context_countries].some(id=>active.includes(id)));
  const selectedCase=visibleCases.find(c=>c.record.case_id===caseId);
  const group = theme.theme_id === "energy_dependency_transition" ? "energy" :
    theme.theme_id === "eu_funding_development" ? "eu_funding" : null;
  const panelPreset = group === "energy" ? "energy" :
    ["fdi_production_networks", "industrial_policy_strategic_investment"].includes(theme.theme_id) ? "production" : null;
  const panelLink = panelPreset && workspaceToolLink("/models/", locale, {
    tab: "run", skill: "panel_econometrics", panel_layer: "exploratory", panel_preset: panelPreset,
    panel_lags: panelPreset === "energy" ? "energy_dependency:2" : "fats_manuf_emp_pre2021:1,gvc_backward:2",
    panel_countries: selection.length === 1 ? undefined : selection.join(","),
  });
  const fundingCase = selectedCase && ["eu-rrf-funding-stages","cz-repowereu-energy-transition"].includes(caseId);
  const caseCountries = countries.filter(c=>selectedCase?.record.countries.includes(c.id));
  const activeCaseCountries = caseCountries.filter(c=>active.includes(c.id));
  const filteredFunding=funding.filter(f=>active.includes(f.country));
  const filteredProjects=investments.filter(i=>active.includes(i.country));
  const figures=selection.length===1 ? highlights[selection[0]] : [];
  return <main className="page-shell space-y-5" data-thematic-workspace={theme.theme_id}>
    <header className="max-w-4xl"><Link className="text-sm underline" href={localizedRoute("/workspaces/",locale)}>{t("Research Workspaces","研究工作区")}</Link>
    <h1 className="text-3xl sm:text-4xl my-4 font-semibold">{theme.title[lang]}</h1><p>{theme.description[lang]}</p>
    <details className="mt-3"><summary>{t("Research questions and limitations","研究问题与限制")}</summary><ul className="list-disc pl-5">{[...theme.research_questions,...theme.limitations,...theme.not_held].map(v=><li key={v.en}>{v[lang]}</li>)}</ul></details></header>
    <fieldset className="min-w-0 border-y border-[var(--line)] py-3"><legend className="font-semibold">{t("Filter by country","按国家筛选")}</legend>
    <div className="flex flex-wrap gap-x-4 gap-y-2">{countries.map(c=><label key={c.id}><input type="checkbox" checked={selection.includes(c.id)} onChange={()=>change(selection.includes(c.id)?selection.filter(id=>id!==c.id):[...selection,c.id],"")}/> {c.name}</label>)}</div>
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
      <p aria-live="polite" data-thematic-scope-summary>{selection.length?selection.map(name).join(" · "):t("Showing all countries.","显示全部国家。")} · <a href="#theme-cases" className="font-semibold underline" data-theme-case-count>{t(`${visibleCases.length} ${visibleCases.length===1?"published case":"published cases"}`,`${visibleCases.length} 个已发布案例`)}</a>{investments.length>0?` · ${t(`${filteredProjects.length} ${filteredProjects.length===1?"project record":"project records"}`,`${filteredProjects.length} 条项目记录`)}`:""}{theme.theme_id==="eu_funding_development"?` · ${t(`${filteredFunding.length} ${filteredFunding.length===1?"financing record":"financing records"}`,`${filteredFunding.length} 条融资记录`)}`:""}</p>
      {selection.length>0?<button type="button" data-clear-thematic-countries className="text-xs font-semibold underline" onClick={()=>change([],caseId,eventId)}>{t("Clear country filter","清除国家筛选")}</button>:null}
    </div></fieldset>
    {figures.length>0 && <div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2 md:grid-cols-3" data-theme-highlights>
        {figures.map(row=><div key={row.id} data-theme-metric={row.id}>
          <dt>{row.figure===null?row.label:<a className="underline" href={row.href}>{row.label}</a>}</dt>
          <dd><strong className="text-lg tabular-nums">{row.figure??t("No published value","无已公布值")}</strong> · {row.period}</dd>
        </div>)}
      </dl>
      <p className="mt-1 text-xs text-[var(--muted)]">{group==="energy" ? t("Eurostat · latest year of total energy dependency", "欧盟统计局 · 以能源进口依赖度最新年份为准") :
        group==="eu_funding" ? t("European Commission / Eurostat · figures have different scopes and cannot be added.", "欧盟委员会 / 欧盟统计局 · 口径不同，不能相加。") :
        t("Latest available year for each indicator.", "各指标分别采用最新可用年份。")}</p>
    </div>}
    {theme.theme_id==="fdi_production_networks" && <FdiThematicCoverage locale={locale} countries={countries.filter(c=>active.includes(c.id))}/>}
    {group === "energy" && <Link className="inline-block font-semibold text-[var(--accent)]" data-theme-electricity-model
      href={workspaceToolLink("/models/", locale, {tab: "run", skill: "electricity-cost", country: selection[0], question: "electricity", run: "1"}) + "#electricity-question"}>
      {selection.length ? t(`Calculate the change in electricity spending in ${name(selection[0])}`, `计算${name(selection[0])}电费变化`) : t("Calculate the change in electricity spending", "计算电费变化")}
    </Link>}
    {panelLink && <div className="text-sm">
      <Link className="font-semibold underline" href={panelLink} data-theme-panel-link>
        {panelPreset === "energy" ? t("Compare industrial performance with energy dependency in the same year and two years earlier", "比较工业表现与同期、滞后两年能源依赖的关联") :
          t("Compare export specialisation with same-year and lagged foreign control and value-chain participation", "比较出口专业化与同期、滞后外资控制及价值链参与的关联")}
      </Link>
      {selection.length === 1 ? <p className="mt-1">
        {t(`The topic is filtered to ${name(selection[0])}. This regression opens the multi-country sample; countries with usable observations are listed in the result.`,
          `专题当前选中${name(selection[0])}。回归使用多国样本，页面列出实际有可用观测的国家。`)}
      </p> : selection.length > 1 && selection.length < panelGate.minimum_countries && <p className="mt-1">
        {t(`You can inspect coverage for your selection. Estimation requires observations from at least ${panelGate.minimum_countries} countries.`,
          `可查看所选国家的样本覆盖。估计需要至少 ${panelGate.minimum_countries} 个国家的可用观测。`)}
      </p>}
    </div>}
    {visibleCases.filter(c => c.record.extends && (!caseId || caseId === c.record.case_id)).map(c =>
      <PolicyWindowEntry key={c.record.case_id} data={c} selection={selection} name={name} locale={locale}/>)}
    {(theme.theme_id==="fdi_production_networks" || theme.theme_id==="industrial_policy_strategic_investment") && <FatsActivityContext countries={countries.filter(c=>active.includes(c.id))} context={theme.theme_id==="fdi_production_networks"?"investment":"industry"} locale={locale}/>}
    {theme.theme_id==="industrial_policy_strategic_investment" && <TradeProductContext kind="industry"
      locale={locale} countries={countries.filter(c=>active.includes(c.id))}/>}
    {(theme.theme_id==="industrial_policy_strategic_investment" || theme.theme_id==="fdi_production_networks") && <FigaroContext kind="industry"
      locale={locale} countries={countries.filter(c=>active.includes(c.id))}/>}
    {group && <EnergyFundingContext group={group} view="workspace" locale={locale} prices={prices}
      countries={countries.filter(c=>active.includes(c.id))}/>}
    {warning&&<p role="alert">{t("Unrecognised country selection. Showing all countries.","无法识别国家选择，现显示全部国家。")}</p>}
    <section id="theme-cases" tabIndex={-1}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-2xl font-semibold">{t("Research cases","研究案例")}</h2>{caseId?<button type="button" data-clear-thematic-case className="text-xs font-semibold underline" onClick={()=>change(selection,"",eventId)}>{t("Clear selected case","关闭当前案例")}</button>:null}</div>
    <div className="my-3 grid gap-3 sm:grid-cols-2">{visibleCases.map(c=><button className="min-w-0 border-b border-[var(--line)] py-3 text-left hover:underline aria-pressed:font-semibold aria-pressed:text-[var(--accent)]" aria-pressed={caseId===c.record.case_id} key={c.record.case_id} onClick={()=>change(selection,c.record.case_id,eventId)}>
    <strong>{c.record.title[lang]}</strong><span className="mt-1 block text-sm text-[var(--muted)]">{c.record.research_question[lang]}</span></button>)}</div>
    {!visibleCases.length&&<p>{t("No published case for this selection.","所选范围暂无已发布案例。")}</p>}
    {fundingCase && <EnergyFundingContext key={caseId} group="eu_funding" view="case" locale={locale}
      countries={activeCaseCountries.length ? activeCaseCountries : caseCountries}/>}
    {selectedCase?<ThematicCase key={selectedCase.record.case_id} data={selectedCase} locale={locale}/>:caseId?<p role="status">{t("This case is unavailable for the selected theme and countries.","所选主题与国家下无此案例。")}</p>:null}</section>
    <details className="border-t border-[var(--line)] pt-3"><summary className="font-semibold">{t("Compare evidence coverage by country","比较各国证据覆盖")}</summary>
    {group && <p className="mt-2 text-sm">{t("Each covered indicator family has at least one numeric observation. Coverage varies by period and category.","每类已覆盖指标至少有一项数值观测。具体覆盖随时期和分类而异。")}</p>}
    <ul className="mt-3 grid gap-3 sm:grid-cols-2">{coverage.filter(c=>active.includes(c.country)).map(c=><li key={c.country}><Link className="underline" href={localizedRoute('/countries/'+c.country+'/',locale)}>{name(c.country)}</Link> · {c.theme_applicable?
      t(`${c.data_admitted.admitted}/${c.data_admitted.defined} indicators with observations · ${c.investment_records} investment records · ${c.funding_records} financing records`,`${c.data_admitted.admitted}/${c.data_admitted.defined} 项指标有观测 · ${c.investment_records} 条投资记录 · ${c.funding_records} 条融资记录`):null} {c.note?.[lang]}</li>)}</ul></details>
    {investments.length>0&&<ThematicInvestments locale={locale} themeId={theme.theme_id} records={filteredProjects} terms={stages} citations={citations} countryNames={Object.fromEntries(countries.map(c=>[c.id,c.name]))}/>}
    {theme.theme_id==="eu_funding_development"&&<section><h2 className="text-2xl font-semibold">{t("Programme financing by stage · documentary evidence","按阶段查看项目资金 · 文件证据")}</h2>
    <details className="my-3"><summary>{t("Programme applicability and document coverage","计划适用范围与文件覆盖")}</summary>{applicability.filter(a=>active.includes(a.country)).map(a=><p key={a.country}>{name(a.country)} · {Object.entries(a.programmes).map(([id,status])=>programmes[id]+" ("+(status==="not_applicable"?t("not applicable","不适用"):status.startsWith("admitted:")?t("records available","有记录"):t("no admitted record","无准入记录"))+")").join(" · ")}</p>)}</details>
    {filteredFunding.length===0&&<p>{t("No financing documents for this selection.","所选范围无已收录的融资文件。")}</p>}
    {filteredFunding.map(f=><details key={f.record_id} className="my-2 border-b pb-2"><summary>{name(f.country)} · {f.status_date} · {f.programmeTitle} · {stages[f.stage]} · {f.amount===null?t("Amount not stated","金额未说明"):f.amount.toLocaleString(en?"en":"zh-CN")+" "+f.currency}</summary>
    <p>{f.note[lang]}</p><p>{f.funding_period==="not_stated"?t("Funding period not stated","资助期间未说明"):f.funding_period} · {f.category==="grants"?t("Grant","赠款"):f.category==="loans"?t("Loan","贷款"):f.category==="mixed"?t("Mixed instruments","混合工具"):t("Instrument not stated","工具未说明")}{f.amount_precision==="rounded_as_published"?t(" · rounded as published"," · 按公布精度取整"):""}</p>
    <p>{stages[f.evidence_status]}{f.price_basis==="nominal"?t(" · Nominal amount"," · 名义金额"):""}</p>
    {f.sourceUrl&&<a className="underline" href={f.sourceUrl}>{f.sourceTitle??t("Source","来源")}</a>}</details>)}</section>}
    {group && <p className="text-sm">{t("Event reviews describe the evidence available when reviewed. The December 2026 statistical extracts above provide separate national context.","事件审阅反映审阅当时的证据范围。上方 2026 年 12 月提取的统计数据单独提供全国背景。")}</p>}
    <ThematicEvidence theme={theme} countries={active} locale={locale} catalogue={catalogue} mappings={mappings} limitations={limitations} eventId={eventId||undefined}/>
    <details className="text-sm"><summary>{t("Download the verified research tables (CSV)","下载已核实的研究表格（CSV）")}</summary>
    <p>{t("Complete tables for all themes and countries, from the recorded research revisions.","表格含所有主题和国家，链接指向对应的研究版本。")}</p>
    <ul>{[["coverage_matrix",t("Country and theme coverage","国家与主题覆盖")],["event_indicator_mappings",t("Reviewed event relationships","已审阅的事件关联")],["eu_funding_records",t("Financing stages","资金阶段")],["evidence_windows",t("Descriptive observation windows","描述性观测窗口")]].map(([file,title])=><li key={file}><a className="underline" href={"https://raw.githubusercontent.com/hui-sallai/central-europe-political-atlas/"+(file==="coverage_matrix"?"03a4d719c3ed29fa3497dd173ac590950559cfb1":"e3d5da237deaa691c8542843be90a69e1a5e8cf8")+"/docs/research-themes/"+file+".csv"}>{title}</a></li>)}</ul></details>
    <nav aria-label={t("Research themes","研究主题")} className="flex flex-wrap gap-3">{themeNav.filter(n=>n.id!==theme.theme_id).map(n=><Link className="text-sm underline" key={n.id} href={localizedRoute('/workspaces/'+n.id+'/',locale)+(selection.length?'?'+new URLSearchParams({countries:selection.join(',')}):'')}>{n.title}</Link>)}</nav>
  </main>;
}
