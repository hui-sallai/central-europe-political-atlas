"use client";
import { TradeProductContext } from "./TradeProductContext";
import { FigaroOriginNetwork } from "./FigaroOriginNetwork";
import { useEffect, useState } from "react";
import { ResearchTimeSeriesChart } from "./ResearchTimeSeriesChart";
import { NotebookCollect } from "./NotebookCollect";
import { useLocale } from "@/i18n/LocaleProvider";
import { localeNumber, localizedRoute } from "@/i18n/config";
import type { Country } from "@/types/Country";
import { shareMetric, tradeComparable, tradeCsv, tradeDifference, tradeHistory, tradeMetrics, tradeUnavailable, tradeValue, tradeYears, TRADE_SOURCE, type TradeFlow, type TradeGroup, type TradeMetric, type TradePack, type TradePartner } from "@/lib/tradeNetworkPresentation";
import { defaultTradeSession, restoreTradeSession, tradePackRevision, tradeSessionYear, tradeSessionYears, tradeSessionUrl, tradeSessionEvidence, tradeSessionCountries, validTradeSelection, tradeRegionalComparable, tradeRegionalCsv, tradeCommonYears, tradeEvidenceAvailability, type TradeSession } from "@/lib/tradeNetworkPresentation";

const partnerNames: Record<string,[string,string]>={china:["中国","China"],germany:["德国","Germany"],france:["法国","France"],italy:["意大利","Italy"],netherlands:["荷兰","Netherlands"],usa:["美国","United States"],"united-states":["美国","United States"],"united-kingdom":["英国","United Kingdom"],spain:["西班牙","Spain"],belgium:["比利时","Belgium"],"russian-federation":["俄罗斯","Russian Federation"],ukraine:["乌克兰","Ukraine"],turkiye:["土耳其","Türkiye"],switzerland:["瑞士","Switzerland"],"special-categories":["特殊类别（来源标签）","Special categories (source label)"]};
const EU=new Set(["AUT","BEL","BGR","HRV","CYP","CZE","DNK","EST","FIN","FRA","DEU","GRC","HUN","IRL","ITA","LVA","LTU","LUX","MLT","NLD","POL","PRT","ROU","SVK","SVN","ESP","SWE"]);
Object.assign(partnerNames,{azerbaijan:["阿塞拜疆","Azerbaijan"],"bosnia-herzegovina":["波斯尼亚和黑塞哥维那","Bosnia and Herzegovina"],bulgaria:["保加利亚","Bulgaria"],denmark:["丹麦","Denmark"],india:["印度","India"],iraq:["伊拉克","Iraq"],ireland:["爱尔兰","Ireland"],japan:["日本","Japan"],kazakhstan:["哈萨克斯坦","Kazakhstan"],montenegro:["黑山","Montenegro"],"north-macedonia":["北马其顿","North Macedonia"],norway:["挪威","Norway"],"rep-of-korea":["韩国","Republic of Korea"],"rep-of-moldova":["摩尔多瓦","Republic of Moldova"],"saudi-arabia":["沙特阿拉伯","Saudi Arabia"],singapore:["新加坡","Singapore"],sweden:["瑞典","Sweden"],"t-rkiye":["土耳其","Türkiye"],"viet-nam":["越南","Viet Nam"]});
const color=(p:TradePartner)=>p.partner==="china"?"var(--accent)":p.iso3&&EU.has(p.iso3)?"#2f5d8a":"var(--muted)";

export function TradeNetworkWorkbench({countries,initialCountry}:{countries:Country[];initialCountry?:string}){
  const locale=useLocale(),en=locale==="en",t=(zh:string,english:string)=>en?english:zh;
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [pack,setPack]=useState<TradePack|null>(null),[load,setLoad]=useState<"loading"|"ready"|"error">("loading");
  const [session,setSession]=useState(()=>defaultTradeSession(initialCountry??"hungary"));
  const [revision,setRevision]=useState(""),[restored,setRestored]=useState(false),[copy,setCopy]=useState<"idle"|"success"|"error">("idle");
  const {country,flow,compare,metric,from,to,partner:partnerId}=session;
  function update(patch:Partial<TradeSession>){setSession(s=>({...s,...patch,issues:[]}));setCopy("idle");}
  const setCountry=(country:string)=>update({country}),setCompare=(compare:string)=>update({compare}),setFlow=(flow:TradeFlow)=>update({flow}),setMetric=(metric:TradeMetric)=>update({metric}),setFrom=(from:number)=>update({from}),setTo=(to:number)=>update({to}),setPartner=(partner:string)=>update({partner});
  const setYear=(year:number|null)=>update({year,yearMode:year===null?"auto":"fixed"});
  useEffect(()=>{const controller=new AbortController();fetch(`${process.env.NEXT_PUBLIC_BASE_PATH??""}/research-data/network_ui_pack.json`,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error(String(r.status));return r.json();}).then(async(p:TradePack)=>{if(!Array.isArray(p.records))throw Error("Invalid pack");const hash=await tradePackRevision(p);if(!controller.signal.aborted){setPack(p);setRevision(hash);setLoad("ready");}}).catch(e=>{if(!(e instanceof DOMException&&e.name==="AbortError"))setLoad("error");});return()=>controller.abort();},[loadAttempt]);
  useEffect(()=>{if(!pack)return;const restore=()=>{setSession(restoreTradeSession(pack,new URLSearchParams(window.location.search),initialCountry??"hungary"));setRestored(true);setCopy("idle");};const timer=window.setTimeout(restore,0);window.addEventListener("popstate",restore);return()=>{window.clearTimeout(timer);window.removeEventListener("popstate",restore);};},[pack,initialCountry]);
  useEffect(()=>{if(!pack||!restored||!revision)return;const next=new URL(tradeSessionUrl(pack,session,locale,session.expectedPack||revision));const current=new URL(window.location.href);next.pathname=current.pathname;next.hash=current.hash;if(next.search!==current.search)window.history.replaceState(null,"",next.pathname+next.search+next.hash);},[pack,session,restored,revision,locale]);
  const referenceYear=tradeSessionYear(pack,session),commonPolicy=session.mode==="regional"&&session.yearSelection==="common"; const definitionsCompatible=!pack||session.mode!=="regional"||(commonPolicy?(referenceYear===null||tradeRegionalComparable(pack,session,referenceYear)):tradeRegionalComparable(pack,session));
  const schema=definitionsCompatible?(pack?.schema_version??""):"incompatible",year=referenceYear;
  const name=(slug:string)=>countries.find(c=>c.slug===slug)?.[en?"name":"name_zh"]??partnerNames[slug]?.[en?1:0]??slug.replaceAll("-"," ");
  const label:Record<TradeMetric,string>={partner_hhi:t("伙伴集中度 HHI","Trading-partner HHI"),china_share:t("中国贸易份额","China trade share"),germany_share:t("德国贸易份额","Germany trade share"),top_partner_share:t("最大伙伴份额","Top-partner share"),diversification:t("伙伴多样化（1 − HHI）","Partner diversification (1 − HHI)"),weighted_trade_volume:t("名义贸易额","Nominal trade volume"),partner_count:t("有效伙伴数量","Eligible partner count")};
  const number=(v:number,digits=2)=>localeNumber(v,locale,{maximumFractionDigits:digits});
  const unit=(m:TradeMetric)=>shareMetric(m)?"%":m==="weighted_trade_volume"?t("十亿美元（当年美元）","USD billion (current)"):m==="partner_count"?t("个伙伴","partners"):t("指数（0–1）","index (0–1)");
  const shown=(v:number|null,m:TradeMetric)=>v===null?"—":number(v*(shareMetric(m)?100:m==="weighted_trade_volume"?1e-9:1),m==="partner_count"?0:shareMetric(m)||m==="weighted_trade_volume"?2:4);
  const delta=(v:number|null,m:TradeMetric)=>v===null?"—":`${v>0?"+":v<0?"−":""}${shown(Math.abs(v),m)} ${shareMetric(m)?t("个百分点","pp"):unit(m)}`;
  const flowLabel=(f:TradeFlow)=>f==="imports"?t("进口","Imports"):t("出口","Exports");
  const imports = flow === "imports";
  const direction = flowLabel(flow);
  const englishFlow = imports ? "imports" : "exports";
  const partnerType = t(imports ? "来源地" : "目的地", imports ? "suppliers" : "destinations");
  const partnerCountry = name(metric === "china_share" ? "china" : "germany");
  const shareQuestion = t(
    imports ? `从${partnerCountry}进口的货物占多少？` : `出口到${partnerCountry}的货物占多少？`,
    `What share of goods ${englishFlow} ${imports ? "comes from" : "goes to"} ${partnerCountry}?`
  );
  const question: Record<TradeMetric,string> = {
    partner_hhi: t(`货物${direction}是否集中在少数${partnerType}？`, `How concentrated are goods ${englishFlow} across ${partnerType}?`),
    diversification: t(`货物${direction}的${partnerType}有多分散？`, `How diversified are the ${partnerType} for goods ${englishFlow}?`),
    china_share: shareQuestion, germany_share: shareQuestion,
    top_partner_share: t(`最大${partnerType}占货物${direction}的多少？`, `What share of goods ${englishFlow} ${imports ? "comes from the largest supplier" : "goes to the largest destination"}?`),
    weighted_trade_volume: t(`与有效伙伴的货物${direction}额是多少？`, `How much were goods ${englishFlow} ${imports ? "from" : "to"} eligible partners worth?`),
    partner_count: t(`记录中有多少个货物${direction}${partnerType}？`, `How many ${partnerType} are recorded for goods ${englishFlow}?`),
  };
  const shareMeaning = t(`份额按金额计算，分母是该国对全部有效伙伴的货物${direction}总额。`,
    `The percentage is a share of the value of all goods ${englishFlow} ${imports ? "from" : "to"} eligible partners.`);
  const meaning: Record<TradeMetric,string> = {
    partner_hhi: t(`HHI 是各有效${partnerType}金额份额的平方和。越接近 1，${direction}越集中。`,
      `HHI sums the squared value shares of eligible ${partnerType}. Values closer to 1 mean more concentrated ${englishFlow}.`),
    diversification: t(`该指数等于 1 减去 HHI。越接近 1，${direction}额在有效${partnerType}之间越分散。`,
      `This index equals 1 minus HHI. Values closer to 1 mean ${englishFlow} are more widely spread across eligible ${partnerType}.`),
    china_share: shareMeaning, germany_share: shareMeaning, top_partner_share: shareMeaning,
    weighted_trade_volume: t(`按各年当时的美元价格加总有效伙伴的货物${direction}额，尚未扣除价格变动。`,
      `The total covers eligible ${partnerType} and uses current US dollars, before adjustment for price changes.`),
    partner_count: t(`仅计入当年有合格货物${direction}记录的单个${partnerType}；世界和地区合计项除外。`,
      `Counts individual ${partnerType} with eligible records that year. World and regional aggregates are excluded.`),
  };
  const record=(c:string,y:number|null|undefined,f:TradeFlow=flow)=>pack?.records.find(r=>r.reporter===c&&r.year===y&&r.flow===f)??null;
  const group=record(country,year),other=compare?record(compare,year):null,valid=group&&!tradeUnavailable(group,schema);
  const reason=(g:TradeGroup|null,m?:TradeMetric)=>{
    const code=tradeUnavailable(g,schema);
    const reasons:Record<string,string>={schema:definitionsCompatible?t("不支持的数据包定义版本。","Unsupported pack definition version."):t("所选国家覆盖定义不一致，暂不比较。","Selected countries have incompatible coverage definitions; comparison withheld."),absent:t("没有该国家、年份与流向的记录。","No record for this country, year and flow."),coverage_missing:t("缺少覆盖验证记录。","Coverage verification is missing."),eligible_missing:t("有效伙伴覆盖率缺失；原始覆盖率不能替代。","Eligible coverage is missing; raw coverage cannot substitute."),coverage_failed:t("有效伙伴覆盖率未通过原有门槛。","Eligible-partner coverage failed the existing gate."),metrics_missing:t("未发布网络指标。","Network metrics are not published."),definition:t("记录定义或维度不匹配。","Record definitions or dimensions do not match.")};
    if(code)return reasons[code];
    if(m&&tradeValue(g,m,schema)===null)return m==="germany_share"&&g?.reporter==="germany"?t("德国自身的德国伙伴份额不适用。","Germany's own Germany-partner share is not applicable."):t("该指标未提供；缺失不等于零。","This metric is not supplied; missing does not mean zero.");
    return t("通过原有覆盖门槛。","Passes the existing coverage gate.");
  };
  const regional=session.mode==="regional",reporters=tradeSessionCountries(session);
  const selectionValid=definitionsCompatible&&!!pack&&validTradeSelection(pack,session)&&!session.issues.some(i=>["countries","mode"].includes(i));
  const availableCountries=countries.filter(c=>pack?.records.some(r=>r.reporter===c.slug));
  const selected=pack?.records.filter(r=>reporters.includes(r.reporter)&&r.flow===flow)??[];
  const actualYears=tradeYears(selected),allYears=[...new Set([...actualYears,...(from===null?[]:[from]),...(to===null?[]:[to])])].sort((a,b)=>a-b),start=from??actualYears[0],end=to??actualYears.at(-1),years=pack?tradeSessionYears(pack,session):[];
  const referenceYears=[...new Set([...(pack?.records??[]).filter(r=>(regional?reporters.includes(r.reporter):r.reporter===country)&&r.flow===flow).map(r=>r.year),...(year===null?[]:[year])])].sort((a,b)=>b-a);
  const graph=valid?group.top_partners.slice(0,12):[],partner=valid?group.top_partners.find(p=>p.partner===partnerId):null;
  const exportGroups=selected.filter(g=>years.includes(g.year)&&!tradeUnavailable(g,schema));
  const collectible=selectionValid&&restored&&!!revision&&selected.some(g=>years.includes(g.year)&&tradeValue(g,metric,schema)!==null&&(!commonPolicy||!pack||tradeRegionalComparable(pack,session,g.year)))&&!session.issues.some(i=>i==="year"||i==="range"||i==="year_selection");
  function draft(){if(!pack||!collectible)throw Error("No eligible selected observations");return tradeSessionEvidence(pack,session,locale,revision,Object.fromEntries(countries.map(c=>[c.slug,{en:c.name,"zh-CN":c.name_zh}])),{en:({partner_hhi:"Trading-partner HHI",china_share:"China trade share",germany_share:"Germany trade share",top_partner_share:"Top-partner share",diversification:"Partner diversification",weighted_trade_volume:"Nominal trade volume",partner_count:"Eligible partner count"})[metric],"zh-CN":({partner_hhi:"伙伴集中度 HHI",china_share:"中国贸易份额",germany_share:"德国贸易份额",top_partner_share:"最大伙伴份额",diversification:"伙伴多样化",weighted_trade_volume:"名义贸易额",partner_count:"有效伙伴数量"})[metric]});}
  async function copyLink(){if(!pack)return;try{await navigator.clipboard.writeText(tradeSessionUrl(pack,session,locale,revision));setCopy("success");}catch{setCopy("error");}}
  function exportCsv(){if(!pack||!exportGroups.length||(regional&&!selectionValid))return;const url=URL.createObjectURL(new Blob(["\uFEFF",regional?tradeRegionalCsv(pack,session):tradeCsv(pack,exportGroups,tradeMetrics)],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=`trade-network-${regional?reporters.join("-")+"-"+metric:country}-${flow}-${start}-${end}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  const changeCountry=(id:string)=>{setCountry(id);if(id===compare)setCompare("");if(!regional||session.yearMode!=="fixed")setYear(null);setPartner("");};
  const series=pack?reporters.map((c,i)=>({id:c,label:name(c),color:["var(--accent)","#2f5d8a","#387763","#946522","#85649c"][i],dash:[undefined,"6 4","2 3","10 3 2 3","12 4"][i],markers:true,points:tradeHistory(definitionsCompatible?pack:{...pack,schema_version:"incompatible"},c,flow,metric,years).map(p=>commonPolicy&&!tradeRegionalComparable(pack,session,Number(p.x))?{...p,y:null}:p).map(p=>({...p,y:p.y===null?null:p.y*(shareMetric(metric)?100:metric==="weighted_trade_volume"?1e-9:1),detail:`${name(c)} · ${p.x} · ${flowLabel(flow)} · ${p.y===null?"—":String(p.y)} ${metric==="weighted_trade_volume"?"current USD":shareMetric(metric)?"fraction (0–1)":unit(metric)} · UN Comtrade`}))})):[];
  return <div className="mt-4 grid min-w-0 gap-6" data-trade-workbench>
    <section className="min-w-0" aria-labelledby={restored ? "trade-question" : undefined}>
      {load === "ready" && restored && <header className="border-y border-[var(--line)] py-4" data-trade-answer>
        <h2 id="trade-question" className="text-xl font-semibold">{question[metric]}</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">{label[metric]} · {year ?? "—"} · {direction} · <a className="underline" href={TRADE_SOURCE}>UN Comtrade</a></p>
        {(!regional || selectionValid) && !session.issues.some(issue => ["country", "compare", "metric", "flow", "mode", "year"].includes(issue)) && <dl className="my-3 flex flex-wrap gap-x-8 gap-y-2" aria-live="polite">
          {reporters.map(id => {
            const row = record(id, year);
            const value = tradeValue(row, metric, schema);
            const largestShare = tradeValue(row, "top_partner_share", schema);
            return <div key={id}><dt className="text-sm">{name(id)}</dt><dd className="text-lg font-semibold">
              {value === null ? reason(row, metric) : <>{shown(value, metric)} {unit(metric)}
                {metric === "top_partner_share" && row?.metrics?.top_partner ? ` · ${name(row.metrics.top_partner)}` : ""}</>}
              {(metric === "partner_hhi" || metric === "diversification") && largestShare !== null && row?.metrics?.top_partner &&
                <span className="block text-sm font-normal">{t(`最大${partnerType}为${name(row.metrics.top_partner)}，占有效伙伴货物${direction}额的 ${shown(largestShare,"top_partner_share")}%。`,
                  `${name(row.metrics.top_partner)} was the largest ${imports ? "supplier" : "destination"}, accounting for ${shown(largestShare,"top_partner_share")}% of eligible goods ${englishFlow}.`)}</span>}
            </dd></div>;
          })}
        </dl>}
        <p className="mt-2 text-sm">{meaning[metric]}</p>
      </header>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label>{t("贸易指标","Trade indicator")}<select className="field-control mt-1" value={metric} onChange={e=>setMetric(e.target.value as TradeMetric)}>{tradeMetrics.map(m=><option key={m} value={m}>{label[m]}</option>)}</select></label>
        <label>{t("比较模式","Comparison mode")}<select className="field-control mt-1" value={session.mode} onChange={e=>update({mode:e.target.value as TradeSession["mode"],regional:session.regional.length?session.regional:[country,...(compare?[compare]:[])]})}><option value="standard">{t("单国／双国","Single / two countries")}</option><option value="regional">{t("区域比较（3–5国）","Regional comparison (3–5 countries)")}</option></select></label>
      </div>
      {regional?<fieldset className="mt-4 rounded-lg border border-[var(--line)] p-3"><legend className="px-2 font-semibold">{t("区域国家（选择3–5国）","Regional countries (select 3–5)")}</legend><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{availableCountries.map(c=><label key={c.slug} className="flex items-center gap-2"><input type="checkbox" checked={reporters.includes(c.slug)} disabled={!reporters.includes(c.slug)&&reporters.length>=5} onChange={e=>update({regional:e.target.checked?[...reporters,c.slug]:reporters.filter(id=>id!==c.slug)})}/>{name(c.slug)}</label>)}</div><p role="status" className="mt-2 text-sm">{reporters.length}/5 · {selectionValid?t("按选择顺序显示，不排名。","Shown in selection order, not ranked."):t("请选择3至5个国家，才能收藏或导出区域配置。","Select 3–5 countries to collect or export a regional configuration.")}</p></fieldset>:null}
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label>{regional?t("伙伴结构参照国（不改变区域选择）","Partner-view reference country (separate selection)"):t("国家 A","Country A")}<select className="field-control mt-2" value={country} onChange={e=>changeCountry(e.target.value)}>{availableCountries.map(c=><option key={c.slug} value={c.slug}>{name(c.slug)}</option>)}</select></label>
        <label>{t("参照年份","Reference year")}<select className="field-control mt-2" value={year??""} onChange={e=>{setYear(Number(e.target.value));setPartner("");}}><option value="" disabled>{t("无有效年份","No eligible year")}</option>{referenceYears.map(y=><option key={y} value={y}>{y}{!regional&&tradeUnavailable(record(country,y),schema)?t(" · 不可用"," · unavailable"):""}</option>)}</select></label>
        <label>{t("贸易流向","Trade flow")}<select className="field-control mt-2" value={flow} onChange={e=>{setFlow(e.target.value as TradeFlow);if(!regional||session.yearMode!=="fixed")setYear(null);setPartner("");}}>{(["imports","exports"] as const).map(f=><option key={f} value={f}>{flowLabel(f)}</option>)}</select></label>
        {!regional?<label>{t("国家 B","Country B")}<select className="field-control mt-2" value={compare} onChange={e=>setCompare(e.target.value)}><option value="">{t("不比较","No comparison")}</option>{availableCountries.filter(c=>c.slug!==country).map(c=><option key={c.slug} value={c.slug}>{name(c.slug)}</option>)}</select></label>:null}
      </div>
      {load==="ready"&&restored?<>
        {session.issues.length?<p role="status" className="text-sm" data-trade-url-warning>{t("链接中部分参数无效或已不在数据包内：","Some link parameters are invalid or no longer in the pack: ")}{session.issues.map(i=>({year_selection:t("年份选择模式","year selection mode"),mode:t("比较模式","comparison mode"),countries:t("区域国家（须3–5国）","regional countries (3–5 required)"),country:t("报告国","reporter"),compare:t("比较国","comparison country"),flow:t("流向","flow"),metric:t("指标","metric"),year:t("参照年份（未改为有效年份）","reference year (not replaced with an eligible year)"),range:t("历史期间","historical range"),partner:t("所选伙伴","selected partner"),pack:t("数据包标识","pack identifier")})[i]).join("、")}</p>:null}
        {session.expectedPack&&session.expectedPack!==revision?<p role="status" data-trade-pack-warning>{t("当前数据包与保存时不同；已按当前记录重新验证，不恢复旧值。缺失年份或失效覆盖保持不可用。","The current pack differs from the saved pack. Selections were revalidated; old values are not recreated. Missing periods or failed coverage remain unavailable.")}</p>:null}
      </>:null}
      {load === "error" && <button type="button" className="my-2 underline" onClick={() => { setLoad("loading"); setLoadAttempt(n => n + 1); }}>{locale === "en" ? "Retry" : "重试"}</button>}
      {load!=="ready"?<p className="mt-4" role="status">{load==="loading"?t("正在加载贸易数据…","Loading trade data…"):t("数据包加载失败，请重试或查看研究数据包。","The data pack could not be loaded. Retry or consult the research package.")}</p>:null}
    </section>
    {load==="ready"?<>
      {!valid&&!regional?<p className="card p-5" role="status" data-trade-unavailable>{year===null?t("该国家与流向没有通过覆盖门槛的年份。可在年份菜单中查看现有记录。","No year passes the coverage gate for this country and flow. Inspect recorded years in the year menu."):reason(group)}</p>:null}
      {regional?<section className="editorial-panel min-w-0 p-5" aria-labelledby="trade-regional-title">
        <h3 id="trade-regional-title" className="text-xl font-semibold">{t("区域同年指标比较","Regional same-year comparison")} · {year??"—"} · {flowLabel(flow)}</h3>
        <label className="mt-3 flex items-center gap-2"><input type="checkbox" checked={session.yearSelection==="common"&&session.yearMode==="auto"} onChange={e=>update({yearSelection:e.target.checked?"common":"latest",yearMode:"auto",year:null,partner:""})}/>{t("自动选择期间内最新共同有效年份","Automatically select latest common eligible year in period")}</label>
        <div className="mt-3 space-y-2 text-sm" data-trade-availability>
          <p>{t("所选指标的共同有效年份","Common eligible years for selected metric")}: {pack?tradeCommonYears(pack,session).join(", ")||"—":"—"}</p>
          {pack&&!tradeCommonYears(pack,session).length?<p role="status">{t("所选期间没有所有国家均有效且定义兼容的共同年份。可取消共同年份模式或手动选择年份查看部分覆盖，但不代表完整比较。","No common year in this period has eligible, compatible observations for every country. Disable common-year mode or choose a year manually for partial coverage, not a complete comparison.")}</p>:null}
          {year!==null&&pack&&!tradeCommonYears(pack,{...session,from:year,to:year}).includes(year)?<p data-trade-partial>{t("当前参照年为部分覆盖／不完整比较。","Current reference year: partial coverage / incomplete comparison.")}</p>:null}
          {pack?tradeEvidenceAvailability(pack,session).map(row=><p key={row.country}>{name(row.country)} · {t("有效年份","Eligible years")}: {row.eligible.join(", ")||"—"} · {t("缺失／排除年份","Missing / excluded years")}: {row.excluded.map(x=>x.year).join(", ")||"—"}</p>):null}
          {session.yearMode==="fixed"?<p>{t("手动参照年保持不变，不自动替换。","Explicit reference year is preserved, without automatic substitution.")}</p>:null}
        </div>
        <p className="mt-2 text-sm">{t("同年、同流向、TOTAL货物与有效伙伴分母。不替换缺失年份，不排名。","Same year, flow, TOTAL goods and eligible-partner denominator. No replacement years or rankings.")}</p>
        <div className="mt-4 overflow-x-auto" role="region" tabIndex={0} aria-label={t("区域贸易表（可横向滚动）","Regional trade table (scrollable)")}><table className="research-data-table w-full min-w-[850px] text-left text-sm" data-trade-regional><caption className="text-left">{label[metric]} · UN Comtrade</caption><thead><tr>{[t("国家","Country"),t("指标","Indicator"),t("值","Value"),t("单位","Unit"),t("实际年份","Observation year"),t("覆盖与可用性","Coverage and eligibility"),t("来源","Source")].map(h=><th key={h} scope="col" className="p-2">{h}</th>)}</tr></thead><tbody>{reporters.map(c=>{const g=record(c,year);return <tr key={c}><th scope="row" className="p-2">{name(c)}</th><td className="p-2">{label[metric]}</td><td className="p-2">{shown(tradeValue(g,metric,schema),metric)}</td><td className="p-2">{unit(metric)}</td><td className="p-2">{g?.year??"—"}{!g?` (${t("请求","requested")}: ${year??"—"})`:""}</td><td className="p-2">{reason(g,metric)} {g?.coverage?.eligible_coverage_ratio!=null?`${number(g.coverage.eligible_coverage_ratio*100)}% / ${number(g.coverage.threshold*100)}%`:""}</td><td className="p-2"><a className="underline" href={TRADE_SOURCE}>UN Comtrade</a></td></tr>;})}</tbody></table></div>
      </section>:null}
      <section className="editorial-panel min-w-0 p-5" aria-labelledby="trade-history-title">
        <h3 id="trade-history-title" className="text-xl font-semibold">{t("历史贸易比较","Historical trade comparison")}</h3><div className="mt-4 flex flex-wrap gap-4">
          <label>{t("起始年","From year")}<select className="field-control mt-2" value={start??""} onChange={e=>setFrom(Number(e.target.value))}>{allYears.map(y=><option key={y}>{y}</option>)}</select></label><label>{t("结束年","To year")}<select className="field-control mt-2" value={end??""} onChange={e=>setTo(Number(e.target.value))}>{allYears.map(y=><option key={y}>{y}</option>)}</select></label>
        </div>
        {years.length?<ResearchTimeSeriesChart interactive containerRole="group" title={`${label[metric]} · ${flowLabel(flow)} · ${start}–${end}`} description={t("来源：UN Comtrade。仅绘制通过覆盖门槛的值；缺失或覆盖不合格的年份断线，不插值。未提供统计区间。","Source: UN Comtrade. Only coverage-eligible values are plotted; missing or failed years break the line, without interpolation. No statistical intervals are supplied.")} xKind="number" xLabel={t("实际观测年份","Observation year")} yLabel={`${label[metric]} (${unit(metric)})`} xTickValues={years.filter((_,i)=>i%Math.max(1,Math.ceil(years.length/6))===0||i===years.length-1)} formatX={String} series={series}/>:<p role="status">{t("所选期间无可显示年份，或起始年晚于结束年。","No years in the selected range, or the start exceeds the end.")}</p>}
        <div className="mt-3 space-y-2 text-sm">{reporters.map(c=>{const rows=series.find(s=>s.id===c)?.points??[],d=years.length&&rows[0]?.y!=null&&rows.at(-1)?.y!=null?tradeDifference(record(c,end),record(c,start),metric,schema,false):null;return <p key={c} data-trade-change={c}>{name(c)} · {start}–{end}: {delta(d,metric)} · {rows.filter(p=>p.y!==null).length}/{years.length} {t("年有有效值","years with eligible values")}{d===null?` · ${t("端点缺失、覆盖不合格或定义不匹配，不回退至其他年份。","Endpoints missing, coverage failed or definitions differ; no fallback to other years.")}`:""}</p>;})}</div>
        <details className="mt-4"><summary className="cursor-pointer font-semibold">{t("逐年数值与覆盖原因","Annual values and coverage reasons")}</summary><div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("历史贸易表（可横向滚动）","Historical trade table (scrollable)")}><table className="research-data-table w-full min-w-[640px] text-left text-sm" data-trade-history-table><thead><tr>{[t("国家","Country"),t("年份","Year"),`${label[metric]} (${unit(metric)})`,t("覆盖／缺失原因","Coverage / missing reason")].map(h=><th key={h} scope="col" className="p-2">{h}</th>)}</tr></thead><tbody>{reporters.flatMap(c=>years.map(y=>{const g=record(c,y),compatible=!commonPolicy||!pack||tradeRegionalComparable(pack,session,y);return <tr key={`${c}-${y}`}><th scope="row" className="p-2">{name(c)} · {y}</th><td className="p-2">{y}</td><td className="p-2">{shown(compatible?tradeValue(g,metric,schema):null,metric)}</td><td className="p-2">{compatible?reason(g,metric):t("定义不匹配，暂不比较。","Incompatible definitions; comparison withheld.")}</td></tr>;}))}</tbody></table></div></details>
        <button type="button" className="mt-4 rounded border border-[var(--accent)] px-4 py-2 text-sm font-semibold" disabled={!exportGroups.length||(regional&&!selectionValid)} onClick={exportCsv} data-trade-export>{t("导出所选期间有效指标 CSV","Export eligible metrics for selected period (CSV)")}</button>{regional?<p className="mt-2 text-xs">{t("区域导出包含所选指标的每个国家与年份；不合格或缺失行保留原因、数值留空。","Regional export includes every selected country and year for the selected metric; failed or absent rows retain reasons with blank values.")}</p>:<p className="mt-2 text-xs">{t("导出所选国家、期间和流向的全部七项指标；排除覆盖不合格记录，缺失指标留空。使用原始比例／当年美元，而非图表缩放值。","Exports all seven metrics for the selected countries, period and flow; excludes failed-coverage records and leaves missing metrics blank. Uses original fractions/current USD, not chart scaling.")}</p>}
      {load==="ready"&&restored?<div className="mt-4 space-y-2" data-trade-session>
        <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={()=>void copyLink()} className="rounded border border-[var(--line)] px-3 py-1 text-xs font-semibold" data-trade-share>{t("复制研究链接","Copy research link")}</button><NotebookCollect create={draft} disabled={!collectible} label={t("收藏贸易研究视图","Collect trade research view")}/><span role="status" className="text-sm" data-trade-share-status>{copy==="success"?t("研究链接已复制。","Research link copied."):copy==="error"?t("无法复制，请使用下方链接。","Copy failed; use the link below."):""}</span></div>
        <a className="text-sm underline" href={pack?tradeSessionUrl(pack,session,locale,revision):undefined} data-trade-session-link>{t("打开当前研究链接","Open current research link")}</a>
        <p className="text-xs">{t("研究链接保存当前选择。重开时使用当时可用的数据与覆盖条件。","Research links save your selections. Reopening checks the data and coverage available at that time.")}</p>
        {!collectible?<p className="text-sm" data-trade-collect-unavailable>{t("无法收藏：所选指标与期间没有有效观测，或年份参数无效。请检查覆盖原因、缺失指标及起止年份。","Cannot collect: no eligible observations for the selected metric and period, or invalid year parameters. Check coverage, missing metrics and the selected range.")}</p>:null}
      </div>:null}
      </section>
      {!regional?<section className="min-w-0" aria-labelledby="trade-reference-title">
        <h3 id="trade-reference-title" className="text-xl font-semibold">{reporters.map(name).join(" / ")} · {year??"—"} · {flowLabel(flow)}</h3>{compare && <p className="mt-2 text-sm">{t("仅在同年、同流向、同定义且双方通过覆盖门槛时显示 A − B；差值仅为描述，不表示显著性或因果。","A − B is shown only for the same year, flow and definitions with both coverage gates passed. Differences are descriptive, not significance tests or causal estimates.")}</p>}
        {reporters.map(c=>{const g=record(c,year);return <p key={c} className="mt-2 text-sm" data-trade-coverage={c}>{name(c)}: {reason(g)} {g?.coverage?.eligible_coverage_ratio!=null?`${t("有效伙伴覆盖率","Eligible coverage")} ${number(g.coverage.eligible_coverage_ratio*100)}% / ${number(g.coverage.threshold*100)}%`:""}</p>;})}
        {compare&&valid&&other&&!tradeUnavailable(other,schema)&&!tradeComparable(group,other,schema)?<p role="status">{t("定义或覆盖规则不匹配，差值不提供。","Definitions or coverage rules do not match; differences are withheld.")}</p>:null}
        <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label={t("贸易指标比较表（可横向滚动）","Trade metric comparison table (scrollable)")}><table className="research-data-table w-full min-w-[620px] text-left text-sm" data-trade-comparison>
          <caption className="text-left">{t("已存储网络指标；金额为有效伙伴合计，而非 World 总额。","Stored network indicators; volume is the eligible-partner total, not the World total.")}</caption><thead><tr>{[t("指标","Metric"),t("单位","Unit"),name(country),...(compare?[name(compare),"A − B"]:[])].map((h,i)=><th key={i} scope="col" className="p-2">{h}</th>)}</tr></thead><tbody>{tradeMetrics.map(m=><tr key={m} data-trade-metric={m}><th scope="row" className="p-2">{label[m]}</th><td className="p-2">{unit(m)}</td><td className="p-2">{shown(tradeValue(group,m,schema),m)}</td>{compare?<><td className="p-2">{shown(tradeValue(other,m,schema),m)}</td><td className="p-2">{delta(tradeDifference(group,other,m,schema),m)}</td></>:null}</tr>)}</tbody></table></div>
        {reporters.map(c=>{const g=record(c,year);return g&&!tradeUnavailable(g,schema)?<p key={c} className="mt-2 text-xs">{tradeMetrics.filter(m=>tradeValue(g,m,schema)===null).map(m=>`${name(c)} · ${label[m]}: ${reason(g,m)}`).join(" ")}</p>:null;})}
        {valid&&group.metrics?.top_partner?<p className="mt-2 text-xs">{t("最大伙伴","Top partner")}: {name(group.metrics.top_partner)}</p>:null}
      </section>
      :null}
      <section className="editorial-panel min-w-0 p-5" aria-labelledby="trade-china-title">
        <h3 id="trade-china-title" className="text-xl font-semibold">{t("中国与德国的伙伴份额","China and Germany partner shares")}</h3><p className="mt-2 text-sm">{name(country)} · {year??"—"} · {t("同一参照年，进出口分别列出，不合并。","Same reference year; imports and exports remain separate.")}</p>
        {(["imports","exports"] as const).map(f=>{const g=record(country,year,f);return <div key={f} className="mt-3 border-l-2 border-[var(--accent)] pl-3" data-trade-china-flow={f}><h4 className="font-semibold">{flowLabel(f)}</h4><p>{t("中国","China")}: {shown(tradeValue(g,"china_share",schema),"china_share")} % · {t("德国","Germany")}: {shown(tradeValue(g,"germany_share",schema),"germany_share")} %</p><p className="text-xs">{reason(g)}{!tradeUnavailable(g,schema)&&tradeValue(g,"germany_share",schema)===null?` ${reason(g,"germany_share")}`:""}</p></div>;})}
        <p className="mt-3 text-sm">{t("两项份额均以该流向的有效伙伴贸易额为分母。","Both shares use the total value for eligible partners in the indicated trade flow.")}</p>
      </section>
      {valid?<section className="editorial-panel min-w-0 p-5" aria-labelledby="trade-partners-title">
        <h3 id="trade-partners-title" className="text-xl font-semibold">{t("所选国家的伙伴结构","Selected country's partner structure")}</h3><p className="mt-2 text-sm">{t("图中最多12个节点，表中为前15个伙伴。位置仅用于排版，不表示距离、因果或政治影响。","Up to 12 nodes in the diagram, top 15 partners in the table. Positions are layout, not distance, causality or political influence.")}</p><div className="mt-4 grid min-w-0 gap-5 lg:grid-cols-2">
          <div className="min-w-0"><div className="overflow-x-auto" role="region" tabIndex={0} aria-label={t("伙伴图（可横向滚动）","Partner diagram (scrollable)")}><svg viewBox="0 0 540 460" className="w-full min-w-[480px]" role="group" aria-label={t("可交互贸易伙伴网络","Interactive trade-partner network")}><title>{name(country)} · {year} · {flowLabel(flow)}</title><desc>{t("连线宽度表示份额。节点可用键盘选择，完整名称与金额见表。","Line width shows share. Select nodes with the keyboard; full labels and values are in the table.")}</desc>{graph.map((p,i)=>{const angle=i/graph.length*2*Math.PI-Math.PI/2,x=270+165*Math.cos(angle),y=230+165*Math.sin(angle);return <g key={p.partner}><line x1="270" y1="230" x2={x} y2={y} stroke={color(p)} strokeWidth={Math.max(1,p.share*35)} opacity="0.6"/><g role="button" tabIndex={0} aria-pressed={partnerId===p.partner} aria-label={`${name(p.partner)}: ${number(p.share*100)}%, ${number(p.value)} USD`} onClick={()=>setPartner(p.partner)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setPartner(p.partner);}}} className="cursor-pointer"><circle cx={x} cy={y} r={partnerId===p.partner?17:13} fill={color(p)} stroke={partnerId===p.partner?"var(--foreground)":undefined} strokeWidth="2"/><text x={x} y={y-20} textAnchor="middle" fontSize="13" fill="var(--foreground)">{p.iso3?.trim()||String(i+1)}</text><text x={x} y={y+30} textAnchor="middle" fontSize="12" fill="var(--foreground)">{number(p.share*100,1)}%</text></g></g>;})}<circle cx="270" cy="230" r="14" fill="var(--foreground)"/><text x="270" y="267" textAnchor="middle" fontSize="14" fill="var(--foreground)">{name(country)}</text></svg></div><p className="text-xs">{t("红：中国；蓝：欧盟伙伴；灰：其他。图可横向滚动；节点使用ISO3代码，完整名称见表。","Red: China; blue: EU partners; grey: others. Scroll the diagram horizontally; nodes use ISO3 codes, with full names in the table.")}</p></div>
          <div className="min-w-0"><div className="overflow-x-auto" role="region" tabIndex={0} aria-label={t("伙伴记录（可横向滚动）","Partner records (scrollable)")}><table className="research-data-table w-full min-w-[420px] text-left text-sm"><caption className="text-left">{t("主要伙伴：选择查看金额与份额","Top partners: select to inspect value and share")}</caption><thead><tr>{[t("伙伴","Partner"),t("份额（%）","Share (%)"),t("金额（十亿美元）","Value (USD billion)")].map(h=><th key={h} scope="col" className="p-2">{h}</th>)}</tr></thead><tbody>{group.top_partners.map(p=><tr key={p.partner}><th scope="row" className="p-2"><button type="button" className="text-left underline" aria-pressed={partnerId===p.partner} onClick={()=>setPartner(p.partner)}>{name(p.partner)} {p.iso3}</button></th><td className="p-2">{number(p.share*100)}</td><td className="p-2">{number(p.value/1e9)}</td></tr>)}</tbody></table></div><p className="mt-3 text-sm" role="status" data-trade-partner-detail>{partner?`${name(partner.partner)} · ${year} · ${flowLabel(flow)} · ${number(partner.value)} USD · ${number(partner.share*100,4)}% · UN Comtrade`:t("选择图中节点或表中伙伴以查看原始美元金额。","Select a node or table partner to inspect current-USD value.")}</p></div>
        </div>
      </section>:null}
      <details className="editorial-panel p-5"><summary className="cursor-pointer font-semibold">{t("来源、定义与覆盖说明","Sources, definitions and coverage")}</summary><div className="mt-3 space-y-3 text-sm">
        <p><a className="underline" href={TRADE_SOURCE}>UN Comtrade</a> · <a className="underline" href="/research-data/network_ui_pack.json">network_ui_pack.json</a> · <a className="underline" href="/research-data/network_metrics.json">{t("指标定义与记录","Metric definitions and records")}</a> · <a className="underline" href="/research-data/network_coverage.json">{t("覆盖记录","Coverage records")}</a> · <a className="underline" href={localizedRoute("/methodology/",locale)}>{t("研究方法","Methodology")}</a></p>
        <p>{t("有效伙伴覆盖率＝有效伙伴金额合计／World 总额；原有门槛不变。World、Other…nes 与 Areas nes 等聚合记录不作为节点，也不能帮助通过门槛。通过门槛不代表100%完整覆盖。","Eligible coverage = eligible-partner value / World total; the existing threshold is unchanged. Aggregates such as World, Other…nes and Areas nes are excluded from nodes and cannot help pass the gate. Passing is not 100% complete coverage.")}</p>
        <p>{t("HHI为有效伙伴份额平方和；越高越集中。多样化为已存储的1−HHI，并非独立观测。德国自身德国份额不适用；其他缺失份额不会补零。前15个伙伴并非完整网络。","HHI is the sum of squared eligible-partner shares; higher means more concentrated. Diversification is the stored 1−HHI, not an independent observation. Germany's own Germany share is not applicable; other missing shares are never zero-filled. The top 15 are not the full network.")}</p>
        <p>{t("贸易集中度不等于经济风险；中国份额不等于政治依赖；网络位置不等于政治影响。","Trade concentration is not economic risk; China share is not political dependence; network position is not political influence.")}</p><p>schema: {schema} · {t("数据包生成日期（非来源发布时间）","Pack generated (not source publication date)")}: {pack?.generated_at}</p>
      </div></details>
    </>:null}
    {restored && selectionValid && <TradeProductContext kind="network" locale={locale}
      countries={reporters.map(id=>({id,name:name(id)}))} fixedYear={year} flow={flow}/>}
    {restored && selectionValid && <FigaroOriginNetwork locale={locale} referenceYear={year}
      reporters={countries.filter(item => reporters.includes(item.slug)).map(item => ({ iso2: item.iso2, name: name(item.slug) }))}/>}
  </div>;
}
