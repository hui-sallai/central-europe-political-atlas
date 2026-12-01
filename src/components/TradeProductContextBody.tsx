"use client";
import { useEffect, useMemo, useState } from "react";
import { localeNumber, type Locale } from "@/i18n/config";
import { fatsCellStatus, fatsEligibilityLabel, fatsReasonLabel } from "@/lib/fatsLabels";
import { fatsSource, type FatsObservation } from "@/lib/fatsResearch";
import { fdiSource, fdiStatusLabel } from "@/lib/fdiResearch";
import {
  loadTradeProducts, tradeEdition, tradeExplorerHref, tradePartnerBasisLabel, tradePartners, tradeProducts,
  tradeReasonLabel, tradeResult, tradeSourceQuery, tradeStructureChange, type TradeSelection, type TradeStore,
} from "@/lib/tradeProductResearch";
import {
  bridgeProducts, comextControllerPartner, productSelection, tradeSectorBridge, type BridgeProduct,
} from "@/lib/tradeProductContext";
import { tradeProductLabel } from "@/lib/tradeProductLabels";
import { TradeProductSources } from "./TradeProductSources";
import type { TradeContextProps } from "./TradeProductContext";

interface View { store: TradeStore; country: string; year: number; locale: Locale }
type Result = ReturnType<typeof tradeResult>;
type Flow = TradeSelection["flow"];
type Classification = TradeSelection["classification"];
const muted = "text-sm text-[var(--muted)]";
const cell = "border-t border-[var(--line)] py-2 pr-3 align-top text-left";
const text = (locale: Locale, en: string, zh: string) => locale === "en" ? en : zh;
const format = (n: number | null | undefined, locale: Locale) => localeNumber(n, locale, { maximumFractionDigits: 2 });
const sourceKeys = (results: Result[]) => [...new Set(results.flatMap(result => result.inputs.map(c => c.query)))];
const classNames: Record<Classification, string> = { hs2: "HS2", hs46: "HS4/HS6", cpa: "CPA 2.2", bec4: "BEC Rev. 4" };

function ValueLink({ selection, result, country, year, locale, suffix = "" }: Omit<View, "store"> & {
  selection: TradeSelection; result: Result; suffix?: string;
}) {
  const hint = result.value === null ? tradeReasonLabel(result.reason, locale) : result.inputs.map(c => c.id).join(" / ");
  return <a className="underline" title={hint} href={tradeExplorerHref(locale, selection, [country], year)}>
    {result.value === null ? "—" : format(result.value, locale) + suffix}
  </a>;
}

function Table({ caption, columns, children }: { caption: string; columns: string[]; children: React.ReactNode }) {
  return <div className="max-w-full overflow-x-auto" role="region" aria-label={caption} tabIndex={0}>
    <table className="research-data-table w-full text-sm"><caption className="py-2 text-left font-semibold">{caption}</caption>
      <thead><tr>{columns.map(label => <th scope="col" className={cell} key={label}>{label}</th>)}</tr></thead>
      <tbody>{children}</tbody></table>
  </div>;
}

function CountryStructure(view: View) {
  const { country, year, store, locale } = view;
  const en = locale === "en";
  const [reference, setReference] = useState(2010);
  const periods = store.years.filter(y => y <= year &&
    tradeResult(store, productSelection("hs2", "TOTAL", "exports", "value"), country, y).value !== null);
  const earlier = periods.includes(reference) ? reference : null;
  const lists = useMemo(() => (["exports","imports"] as const).map(flow => {
    const rows = tradeProducts(store, "hs2").filter(code => code !== "TOTAL").map(product => {
      const selection = productSelection("hs2", product, flow, "product_share");
      return { product, selection, current: tradeResult(store, selection, country, year) };
    }).filter(row => row.current.value !== null).sort((a,b) => b.current.value! - a.current.value! || a.product.localeCompare(b.product))
      .slice(0, 10).map(row => {
        const previous = earlier === null ? null : tradeResult(store, row.selection, country, earlier);
        const rcaSelection = productSelection("hs2", row.product, "exports", "eu27_rca");
        const rca = flow === "exports" ? tradeResult(store, rcaSelection, country, year) : null;
        return { ...row, previous, rca, rcaSelection };
      });
    return { flow, rows, structure: earlier === null ? null : tradeStructureChange(store,country,flow,earlier,year) };
  }), [store,country,year,earlier]);
  const comparable = earlier !== null && tradeEdition(earlier) === tradeEdition(year) &&
    !(country === "serbia" && earlier < 2010 && year >= 2010);
  const results = lists.flatMap(list => list.rows.flatMap(row =>
    [row.current, ...(row.previous ? [row.previous] : []), ...(row.rca ? [row.rca] : [])]));
  const contribution = lists[0].rows.find(r => r.rca?.reporterContributionPct != null)?.rca?.reporterContributionPct;
  return <div className="space-y-3" data-product-principal>
    <label>{en ? "Earlier reference year" : "较早参照年"} <select className="field-control" value={earlier ?? ""}
      onChange={event => setReference(Number(event.target.value))}>
      <option value="" disabled>{en ? "Choose an available year" : "选择有记录的年份"}</option>
      {periods.map(y => <option key={y}>{y}</option>)}</select></label>
    {earlier !== null && <p className={muted}>{tradeEdition(earlier)} / {tradeEdition(year)} · {comparable
      ? text(locale, "A change uses the two published chapter shares, in percentage points.", "变化以两个年份已公布的章别份额计算，单位为百分点。")
      : text(locale, "Only the separate shares are shown across classification or trade-system breaks.", "跨越分类修订或贸易制度断点时，仅分别列出各年份的份额。")}</p>}
    {lists.map(({flow, rows}) => <Table key={flow}
      caption={(flow === "exports" ? text(locale,"Principal export chapters","主要出口章别") : text(locale,"Principal import chapters","主要进口章别")) + " · " + year}
      columns={[en ? "HS chapter" : "HS 章", (en ? "% of reporter’s all-goods total" : "占报告国该流向商品总额 %") + " · " + year,
        (en ? "Earlier share (%)" : "较早份额（%）") + (earlier === null ? "" : " · " + earlier),
        en ? "Change (pp)" : "变化（百分点）", ...(flow === "exports" ? [en ? "EU27-reference RCA" : "欧盟27国参照专业化指数"] : [])]}>
      {rows.map(row => <tr key={row.product}><th className={cell} scope="row">{tradeProductLabel("hs2", row.product, locale)}</th>
        <td className={cell}><ValueLink {...view} selection={row.selection} result={row.current}/></td>
        <td className={cell}>{row.previous && earlier !== null ? <ValueLink {...view} year={earlier} selection={row.selection} result={row.previous}/> : "—"}</td>
        <td className={cell}>{format(comparable && row.previous?.value != null ? row.current.value! - row.previous.value : null, locale)}</td>
        {row.rca && <td className={cell}><ValueLink {...view} selection={row.rcaSelection} result={row.rca}/></td>}
      </tr>)}
      {!rows.length && <tr><td className={cell} colSpan={flow === "exports" ? 5 : 4}>{en ? "No published chapter shares." : "该范围没有已公布的章别份额。"}</td></tr>}
    </Table>)}
    {earlier!==null && <div className={muted} data-comext-structural-change>{lists.map(({flow,structure})=>
      structure && <p key={flow}>{flow==="exports" ? text(locale,"Export composition change","出口产品结构变化") : text(locale,"Import composition change","进口产品结构变化")} · {
        structure.index===null ? tradeReasonLabel(structure.reason,locale) : <>
          {localeNumber(structure.index,locale,{maximumFractionDigits:4})} · {en ? "half the sum of absolute changes in chapter shares" : "各章份额绝对变动之和的一半"} ·
          {" "}{structure.products.length} {en?"chapters published in both years":"个在两个年份均有公布值的章"} ·
          {" "}{earlier}: {format(structure.fromCoveragePct,locale)}%, {year}: {format(structure.toCoveragePct,locale)}%
          {" "}{en?"of the reporter’s worldwide total for each year":"占报告国各年同流向的全球总额"}</>}</p>)}</div>}
    <p className={muted}>{en ? "Each chapter share uses the reporting country’s WORLD total for the same flow and year. The EU27 reference includes intra-EU exports and requires published product values for each member." : "各章份额的分母为报告国同一流向、同一年对全部伙伴的商品贸易总额。欧盟27国参照包含欧盟内部出口，要求各成员国均有该产品公布值。"}
      {contribution != null && <> {en ? "Reporter’s contribution to EU27 reference exports" : "报告国占欧盟27国参照出口总额的比重"} · {format(contribution, locale)}%.</>}</p>
    <TradeProductSources store={store} queries={sourceKeys(results)} locale={locale}/>
  </div>;
}

function PartnerExposure({ view, classification, product, flow }: {
  view: View; classification: Classification; product: string; flow: Flow;
}) {
  const {store,country,year,locale} = view;
  const en = locale === "en";
  const share = productSelection(classification, product, flow, "product_share");
  const level = {...share, metric:"value" as const};
  const massValue = {...share, metric:"unit_value" as const};
  const concentration = {...share, metric:"partner_hhi" as const};
  const result = tradeResult(store,share,country,year);
  const amount = tradeResult(store,level,country,year);
  const unitValue = classification === "hs46" ? tradeResult(store,massValue,country,year) : null;
  const hhi = tradeResult(store,concentration,country,year);
  const interval = hhi.interval;
  const individualPartners = tradePartners(store,classification,product).filter(p =>
    !["WORLD","INT_EU27_2020","EXT_EU27_2020"].includes(p) && store.reporters[p] !== country);
  const names = new Intl.DisplayNames([locale], {type:"region"});
  const partnerRows = individualPartners.map(partner => {
    const s = productSelection(classification,product,flow,"partner_share",partner);
    return { s, result:tradeResult(store,s,country,year) };
  });
  const results = [amount,result,hhi,...partnerRows.map(row=>row.result),...(unitValue ? [unitValue] : [])];
  const query = tradeSourceQuery(store, share, country);
  return <div className="min-w-0 space-y-3" data-comext-product={product}>
    <p>{en ? "Reporter’s value with all partners" : "报告国与全部伙伴的商品贸易额"} · <ValueLink {...view} result={amount} selection={level} suffix=" EUR"/>
      {" · "}{en ? "Share of reporter’s all-goods trade" : "占报告国全部商品贸易额的比重"} · <ValueLink {...view} result={result} selection={share} suffix="%"/></p>
    {unitValue && <p>{en ? "Customs unit value, WORLD" : "全球海关单位价值"} · <ValueLink {...view} result={unitValue} selection={massValue} suffix=" EUR/kg"/>
      {" · "}{en ? "Trade value divided by positive published net mass." : "以贸易额除以已公布的正净重。"}</p>}
    {amount.value === null && <p role="status">{tradeReasonLabel(amount.reason,locale)}</p>}
    <Table caption={(en ? "Selected individual partners" : "所选单一贸易伙伴") + " · " + year}
      columns={[en ? "Trade partner" : "贸易伙伴", en ? "% of reporter’s trade in this product with all partners" : "占报告国该产品同流向全部伙伴贸易额（%）",
        en ? "Partner concept / availability" : "伙伴口径及可用性"]}>
      {partnerRows.map(({s,result:r})=><tr key={s.partner}><th className={cell} scope="row">{s.partner} · {s.partner === "XS" ? text(locale,"Serbia","塞尔维亚") : names.of(s.partner)}</th>
        <td className={cell}><ValueLink {...view} selection={s} result={r}/></td>
        <td className={cell}>{tradePartnerBasisLabel(country,s.partner,flow,year,locale)}{r.value === null && <> · {tradeReasonLabel(r.reason,locale)}</>}</td></tr>)}
      {!partnerRows.length && <tr><td className={cell} colSpan={3}>{en ? "The admission contains no individual partners for this product." : "该产品的准入范围不含单一伙伴。"}</td></tr>}
    </Table>
    <p className={muted} data-comext-hhi>{en ? "Partner concentration" : "伙伴集中度"} · {interval ? <>
      {en ? "HHI interval" : "HHI 区间"} [{localeNumber(interval.lower,locale,{maximumFractionDigits:6})}, {localeNumber(interval.upper,locale,{maximumFractionDigits:6})}].
      {" "}{en ? "Selected coverage" : "已选覆盖"} {format(100*interval.coverage,locale)}% · {en ? "unallocated share" : "未分配份额"} {format(100*interval.residual,locale)}%.
      {" "}{interval.approximationEligible ? text(locale,"The lower bound qualifies as an approximation (residual ≤5%).","剩余份额不超过 5%，下界可作近似值。")
        : text(locale,"The residual exceeds 5%; only the interval is available.","剩余份额超过 5%，仅提供区间。")}
      {" "}{en ? "Bounds use disjoint reported partners and the possible allocation of the residual." : "区间按互不重叠的已报告伙伴及剩余份额的可能分布计算。"}
    </> : tradeReasonLabel(hhi.reason,locale)}</p>
    <TradeProductSources store={store} locale={locale} queries={[...sourceKeys(results),...(query?[query]:[])]}/>
  </div>;
}

function ProductPanel({ view, kind, flow: fixedFlow }: {
  view: View; kind: TradeContextProps["kind"]; flow?: Flow;
}) {
  const {store,locale,country} = view;
  const en = locale === "en";
  const [choice, setChoice] = useState<{classification:Classification; product:string}>(
    kind === "network" ? {classification:"hs2",product:"87"} :
    kind === "exposure" ? {classification:"hs46",product:"2709"} : {classification:"hs46",product:"850760"});
  const [pickedFlow, setFlow] = useState<Flow>(kind === "exposure" ? "imports" : "exports");
  const flow = fixedFlow ?? pickedFlow;
  const classificationOptions: Classification[] = kind === "network" ? ["hs2","hs46","cpa","bec4"] :
    kind === "country" ? ["hs46"] : ["hs46","bec4","cpa"];
  return <div className="space-y-3" data-comext-partners>
    {kind === "country" && <h3 className="font-semibold">{en ? "Strategic goods and trading partners" : "战略商品及贸易伙伴"}</h3>}
    <div className="flex flex-wrap gap-3">
      {classificationOptions.length > 1 && <label>{en ? "Product classification" : "产品分类"}
        <select className="field-control mt-1" value={choice.classification} onChange={e=>{
          const c = e.target.value as Classification;
          setChoice({ classification:c, product:"TOTAL" });
        }}>{classificationOptions.map(c=><option key={c} value={c} disabled={c==="bec4"&&country==="serbia"}>{classNames[c]}</option>)}</select></label>}
      <label>{en ? "Merchandise product" : "贸易产品"} <select className="field-control mt-1 max-w-full" value={choice.product}
        onChange={e=>setChoice({...choice,product:e.target.value})}>{tradeProducts(store,choice.classification).map(code=>
          <option value={code} key={code}>{tradeProductLabel(choice.classification,code,locale)}</option>)}</select></label>
      {fixedFlow === undefined ? <label>{en ? "Merchandise flow" : "商品贸易流向"} <select className="field-control mt-1" value={flow}
        onChange={e=>setFlow(e.target.value as Flow)}><option value="exports">{en ? "Exports" : "出口"}</option>
        <option value="imports">{en ? "Imports" : "进口"}</option></select></label> :
        <p>{flow === "exports" ? text(locale,"Exports","出口") : text(locale,"Imports","进口")}</p>}
    </div>
    {choice.classification==="bec4" && <p className={muted}>{en ? "These are Eurostat’s published BEC Rev. 4 categories. No national-accounts aggregate is constructed." : "此处采用欧盟统计局公布的 BEC 第四版类别，不推算国民账户汇总指标。"}</p>}
    {country==="serbia" && <p className={muted}>{en ? "The admitted BEC table covers EU reporters only. Serbia’s historical import-partner definition was not established by the archived metadata." : "准入的 BEC 表仅含欧盟报告国。留存资料未核实塞尔维亚历年的进口伙伴定义。"}</p>}
    <PartnerExposure view={view} classification={choice.classification} product={choice.product} flow={flow}/>
  </div>;
}

function InvestmentBridge({ view, linked }: { view: View; linked: NonNullable<TradeContextProps["bridge"]> }) {
  const {store,country,year,locale} = view;
  const en = locale === "en";
  const [product,setProduct] = useState<BridgeProduct>("29");
  const data = useMemo(() => tradeSectorBridge(store,linked.fats,linked.fdi,country,year,product),
    [store,linked.fats,linked.fdi,country,year,product]);
  const partner = comextControllerPartner(linked.controller);
  const partnerRows = partner ? (["exports","imports"] as const).map(flow => {
    const s = productSelection("hs2","TOTAL",flow,"partner_share",partner);
    return { s, result:tradeResult(store,s,country,year) };
  }) : [];
  const fdi = data.activity;
  const fdiOrigin = fdiSource(linked.fdi,"pos_activity");
  function source(o: FatsObservation) {
    const queries = [...new Set([o.numerator, o.denominator].flatMap(c => c ? [c.query] : []))];
    return <><span data-comext-fats-eligibility={o.eligibility}>{fatsEligibilityLabel(o.eligibility,locale)}</span> · {fatsReasonLabel(o.reason,locale)}
      {" · "}{fatsCellStatus(o.numerator,locale)} / {fatsCellStatus(o.denominator,locale)}
      {queries.map(q=>{const src=fatsSource(linked.fats,q);return <a className="ml-1 underline" href={src.url} key={q}>
        Eurostat {src.table} · {src.retrieved.slice(0,10)}</a>;})}
      <small className="block break-all">{[o.numerator?.id,o.denominator?.id].filter(Boolean).join(" / ")}</small></>;
  }
  return <div className="space-y-3" data-comext-bridge>
    <label>{en ? "Product group for enterprise comparison" : "与企业活动对照的产品组"} <select className="field-control max-w-full" value={product}
      onChange={event=>setProduct(event.target.value as BridgeProduct)}>{bridgeProducts.map(p=>
        <option value={p} key={p}>{tradeProductLabel("cpa",p,locale)}</option>)}</select></label>
    <p>{en ? "CPA classifies traded products. NACE classifies the resident enterprise’s economic activity. These aggregates do not identify which enterprises traded the goods." :
      "CPA 分类对象为跨境商品，NACE 分类对象为居民企业的经济活动。汇总数据不能识别参与商品交易的企业。"}
      {data.broaderActivity && <> {text(locale,"The activity group covers a broader scope than the selected product.","此处的企业行业分组覆盖范围比所选产品更广。")}</>}</p>
    <Table caption={(en ? "Separate published populations and denominators" : "各统计总体与分母") + " · " + year}
      columns={[en ? "Measure and scope" : "指标与范围",en ? "Value / unit" : "数值与单位",en ? "Denominator and sources" : "分母与来源"]}>
      {(["exports","imports"] as const).map(flow => {const result=data[flow];return <tr key={flow}>
        <th scope="row" className={cell}>CPA {product} · {flow === "exports" ? text(locale,"Export share","出口份额") : text(locale,"Import share","进口份额")}</th>
        <td className={cell}><ValueLink {...view} selection={productSelection("cpa",product,flow,"product_share")} result={result} suffix="%"/></td>
        <td className={cell}>{en ? "Reporter’s all-goods trade with WORLD, same flow and year" : "报告国同年同流向与全部伙伴的商品贸易总额"}
          {result.value===null && <> · {tradeReasonLabel(result.reason,locale)}</>}
          <small className="block break-all">{result.inputs.map(c=>c.id).join(" / ")}</small></td>
      </tr>;})}
      {([["employment",data.employment],["value_added",data.valueAdded]] as const).map(([m,o])=><tr key={m}>
        <th scope="row" className={cell}>NACE {data.nace} · {m==="employment" ? text(locale,"Foreign-controlled employment","外资控制企业就业") : text(locale,"Foreign-controlled value added","外资控制企业增加值")}</th>
        <td className={cell}>{o.share === null ? "—" : format(o.share,locale)+"%"}</td>
        <td className={cell}>{m==="employment" ? text(locale,"All employment in this activity","该行业全部就业人数") : text(locale,"All value added in this activity","该行业全部增加值")} · {source(o)}</td>
      </tr>)}
      <tr><th scope="row" className={cell}>{en ? "Inward FDI position by activity" : "按经济活动划分的内向 FDI 头寸"}{data.activityCode && <> · {data.activityCode}</>}</th>
        <td className={cell}>{fdi?.value == null ? "—" : format(fdi.value,locale)+" "+text(locale,"million EUR","百万欧元")}</td>
        <td className={cell}>{en ? "Financial stock, all entities, immediate counterpart, worldwide" : "金融存量，全部实体，直接交易对手，全球范围"} · {
          !data.activityCode ? text(locale,"No corresponding activity code in the admitted FDI extract.","已准入的 FDI 提取中无对应行业代码。") :
          fdi ? fdiStatusLabel(fdi.status,locale)+(fdi.obs_flag ? " ("+fdi.obs_flag+")" : "") : text(locale,"No admitted cell in this year.","本年度无已准入单元格。")}
          {" · "}<a className="underline" href={fdiOrigin.url}>Eurostat {fdiOrigin.table} · {fdiOrigin.retrieved.slice(0,10)}</a>
          {fdi && <small className="block break-all">{fdi.id}</small>}</td></tr>
    </Table>
    {partner && <div data-comext-counterpart><h4 className="font-semibold">{en ? "Merchandise partner for the selected controlling economy" : "所选控制经济体对应的商品贸易伙伴"} · {linked.controller} / {partner}</h4>
      <ul>{partnerRows.map(({s,result:r})=><li key={s.flow}>{s.flow==="exports" ? text(locale,"Share of reporter’s all-goods exports","占报告国全部商品出口的比重") : text(locale,"Share of reporter’s all-goods imports","占报告国全部商品进口的比重")} · <ValueLink {...view} selection={s} result={r} suffix="%"/>
        {" · "}{tradePartnerBasisLabel(country,partner,s.flow,year,locale)}{r.value===null && <> · {tradeReasonLabel(r.reason,locale)}</>}</li>)}</ul>
      <p className={muted}>{en ? "These partner shares describe merchandise flows. The FDI rows above distinguish immediate and ultimate investment, and the FATS employment denominator covers foreign-controlled enterprises." :
        "此处伙伴份额度量商品流量。上方 FDI 指标区分直接及最终投资关系，FATS 控制经济体就业占比的分母为外资控制企业的全部就业人数。"}</p></div>}
    <TradeProductSources store={store} locale={locale} queries={sourceKeys([data.exports,data.imports,...partnerRows.map(p=>p.result)])}/>
  </div>;
}

export function TradeProductContextBody(props: TradeContextProps & {country:string}) {
  const { country,locale,kind,flow,period,fixedYear,bridge } = props;
  const en = locale === "en";
  const [store,setStore] = useState<TradeStore>();
  const [error,setError] = useState(false);
  const [attempt,setAttempt] = useState(0);
  const [chosenYear,setChosenYear] = useState<number>();
  useEffect(()=>{
    let active=true;
    loadTradeProducts().then(data=>{if(active)setStore(data);},()=>{if(active)setError(true);});
    return ()=>{active=false;};
  },[attempt]);
  if(error) return <p role="alert">{en ? "The verified Comext file could not be loaded." : "无法载入已核验的 Comext 文件。"}{" "}
    <button className="underline" type="button" onClick={()=>{setError(false);setAttempt(n=>n+1);}}>{en?"Retry":"重试"}</button></p>;
  if(!store) return <p role="status">{en ? "Loading published Comext observations…" : "正在载入 Comext 公布的观测值…"}</p>;
  const years=store.years.filter(y=>(!period || y>=period.from&&y<=period.to) &&
    tradeResult(store,productSelection("hs2","TOTAL",flow??"exports","value"),country,y).value!==null);
  const year=fixedYear!==undefined ? fixedYear : chosenYear ?? years.at(-1);
  const reporter=props.countries.find(c=>c.id===country)?.name ?? country;
  const setYear=(v:string)=>setChosenYear(Number(v));
  return <div className="space-y-4" data-product-context-ready>
    <p className="font-semibold">{reporter} · Eurostat Comext{year!=null && <> · {year}</>}</p>
    {fixedYear===undefined && years.length>0 && <label>{en ? "Product-trade reference year" : "产品贸易参照年"} <select className="field-control"
      value={year??""} onChange={e=>setYear(e.target.value)}>
      {year!=null&&!years.includes(year)&&<option value={year}>{year} · {en?"outside current scope":"不在当前范围内"}</option>}
      {years.map(y=><option key={y}>{y}</option>)}</select></label>}
    {year!=null && (fixedYear!==undefined || years.includes(year)) ? <>
      {country==="serbia" && <p className={muted}>{en ? "Serbia uses reporter code XS. Eurostat records its special trade system from 2010. Earlier years support domestic description only; its archived national metadata leaves the import partner definition unresolved." :
        "塞尔维亚报告代码为 XS，自 2010 年起向欧盟统计局报送特殊贸易制度数据。此前年度仅供本国描述；归档国家资料未核实进口伙伴定义。"}</p>}
      {kind==="network" && <p className={muted}>{en ? "This panel uses Eurostat Comext in EUR. The TOTAL network above uses UN Comtrade in USD, its own partner coverage and its original metrics." :
        "本栏使用欧盟统计局 Comext 欧元数据。上方总量网络使用联合国 Comtrade 美元数据，按原有伙伴覆盖和方法计算。"}</p>}
      {kind==="country" && <CountryStructure store={store} country={country} year={year} locale={locale}/>}
      {kind==="investment" && bridge ? <InvestmentBridge view={{store,country,year,locale}} linked={bridge}/> :
        <ProductPanel view={{store,country,year,locale}} kind={kind} flow={flow}/>}
    </> : <p role="status">{en ? "There is no reporting year in this selection. Change the research period or reference year to inspect another period." :
      "当前选择没有可用参照年。请调整研究期间或参照年查看其他时期。"}</p>}
  </div>;
}
