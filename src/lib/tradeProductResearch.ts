import { tradeAggregates, tradeCell, tradeEU27, tradeFocus, tradeMinYear, tradePartners,
  tradeQuery, tradeReporter, tradeSliceIncludes, type TradeCell, type TradeClass, type TradeFlow,
  type TradeIndicator, type TradeStore } from './tradeProductStore';
export * from './tradeProductStore';

export type TradeMetric = 'value'|'mass'|'product_share'|'partner_share'|'balance'|'unit_value'|
  'product_hhi'|'partner_hhi'|'eu27_rca'|'atlas10_rca';
export interface TradeSelection { classification:TradeClass; product:string; flow:TradeFlow; partner:string; metric:TradeMetric }
export interface TradeInterval {
  lower:number; upper:number; coverage:number; residual:number; approximationEligible:boolean;
}
export interface TradeResult {
  value:number|null; unit:string; status:'published'|'published_zero'|'calculated'|'interval'|'unavailable';
  eligible:boolean; reason:string; inputs:TradeCell[];
  interval?:TradeInterval; reporterContributionPct?:number;
}
export interface TradeGate {
  published:boolean; eligible:boolean; identityGapPct:number|null; ch99Pct:number|null; reason:string;
}
const metrics: TradeMetric[] = ['value','mass','product_share','partner_share','balance','unit_value',
  'product_hhi','partner_hhi','eu27_rca','atlas10_rca'];
const classes: TradeClass[] = ['hs2','hs46','cpa','bec4'];
const units: Record<TradeMetric,string> = {value:'EUR',mass:'kg',product_share:'%',partner_share:'%',balance:'EUR',
  unit_value:'EUR/kg',product_hhi:'index',partner_hhi:'index',eu27_rca:'index',atlas10_rca:'index'};
const chapters = Array.from({length:97},(_,i)=>String(i+1).padStart(2,'0')).filter(c=>c!=='77').concat('99');
const reasons:Record<string,[string,string]> = {
  unsupported_classification:['未支持此分类。','Unsupported classification.'],
  unsupported_country:['不在十个 Atlas 报告国中。','Outside the ten Atlas reporting economies.'],
  unsupported_selection:['选择的流向或指标无效。','Invalid flow or measure.'],
  outside_admission:['该产品、伙伴或单位组合超出准入提取范围。','This product, partner or unit is outside the admitted extract.'],
  year_outside:['年份超出归档范围。','Year outside the archive.'],
  outside_edition:['该商品编码在当年 HS 版本中尚未生效。','This product code was not yet valid in that HS edition.'],
  serbia_bec:['该 BEC 提取只覆盖九个欧盟报告国。','The BEC extract covers the nine EU reporters only.'],
  missing_cell:['该提取没有公布此单元；可能未记录或未披露。','No published cell in this extract. The value may be unrecorded or undisclosed.'],
  missing_denominator:['同一统计范围的公开分母缺失。','Published denominator missing for this statistical scope.'],
  nonpositive_denominator:['分母必须为正。','A positive denominator is required.'],
  incomplete_flows:['需要同一范围和年份的进、出口记录。','Both import and export observations are required for this scope and year.'],
  metric_scope:['该指标不适用于当前分类、产品、伙伴或流向。','This measure is unavailable for the selected classification, product, partner or flow.'],
  serbia_pre2010:['塞尔维亚自 2010 年采用特殊贸易制度；以前仅供描述。','Serbia transmits the special trade system from 2010. Earlier years are descriptive.'],
  gate_unavailable:['没有可核验的 HS 章级总额。','The HS chapter-level screening total is unavailable.'],
  partner_definition_unverified:['该报告国和年份的进口伙伴口径不足以支持严格跨国比较。','The import partner definition for this reporter-year is insufficient for strict cross-country comparison.'],
  chapter_gap:['HS 章级合计与公布总额的差异超过 0.5%。','HS chapter sum differs from published TOTAL by more than 0.5%.'],
  chapter99:['公布的第 99 章超过总额的 5%。','Published chapter 99 exceeds 5% of TOTAL.'],
  scope_exceeds_total:['所选非重叠项目合计超过公布总额，无法构造有效区间或占比。','The selected disjoint amounts exceed the published total. The share or interval is unavailable.'],
  no_components:['没有可用于分布计算的公开项目。','No published components for this distribution.'],
  reference_incomplete:['参考组须有每一成员当年的产品和正总额；Atlas 十国还须全部通过筛选。','The reference requires this product and a positive total for every member; all Atlas-10 members must also pass the screen.'],
  reference_zero:['参考组产品总额必须为正。','The reference group needs a positive product total.'],
  reference_conflict:['报告国与参考查询中的相同记录不一致。','The overlapping reporter and reference observations differ.'],
  framework_break:['跨越未经衔接的 HS 版本或贸易制度边界。','The dates cross an unharmonised HS edition or trade-system boundary.'],
};
export function tradeReasonLabel(reason:string, locale:string) {
  return reasons[reason]?.[locale==='en'?1:0] ?? (reason ? reasons.unsupported_selection[locale==='en'?1:0] : '');
}
export function tradeEdition(year:number) {
  if (!Number.isInteger(year) || year<2002 || year>2025) return '';
  return year>=2022?'HS2022':year>=2017?'HS2017':year>=2012?'HS2012':year>=2007?'HS2007':'HS2002';
}
export function tradeHistoryBreak(cls:TradeClass, country:string, previous:number, next:number) {
  if (next!==previous+1 || (tradeReporter(country)==='XS' && next===2010)) return true;
  return (cls==='hs2'||cls==='hs46') && tradeEdition(previous)!==tradeEdition(next);
}
export function tradeSourceQuery(store:TradeStore, selection:TradeSelection, country:string) {
  const geo=tradeReporter(country);
  return geo && Object.hasOwn(store.reporters,geo) && classes.includes(selection.classification) &&
    ['exports','imports'].includes(selection.flow) ? tradeQuery(selection.classification,geo,selection.flow) : null;
}
function metricApplies(cls:TradeClass, product:string, partner:string, flow:TradeFlow, metric:TradeMetric) {
  if (metric==='value') return true;
  if (metric==='partner_share') return partner!=='WORLD';
  if (partner!=='WORLD') return false;
  if (metric==='mass' || metric==='unit_value') return cls==='hs46';
  if (metric==='eu27_rca' || metric==='atlas10_rca') return cls==='hs2' && flow==='exports' && product!=='TOTAL' && product!=='99';
  if (metric==='product_hhi') return cls==='hs2' && product==='TOTAL';
  if (metric==='partner_hhi') {
    if (cls==='hs2') return tradeFocus.has(product);
    return cls!=='cpa' || product==='TOTAL' || /^\d\d$/.test(product);
  }
  return metric==='product_share' || metric==='balance';
}
export function tradeMetrics(store:TradeStore, cls:TradeClass, product:string, partner:string, flow:TradeFlow):TradeMetric[] {
  return tradePartners(store,cls,product).includes(partner) ? metrics.filter(m=>metricApplies(cls,product,partner,flow,m)) : [];
}
const cachedGates = new WeakMap<TradeStore,Map<string,TradeGate>>();
export function tradeHs2Gate(store:TradeStore, country:string, flow:TradeFlow, year:number):TradeGate {
  const reporter=tradeReporter(country);
  const unknown={published:false,eligible:false,identityGapPct:null,ch99Pct:null,reason:'gate_unavailable'};
  if (!reporter) return unknown;
  let cache=cachedGates.get(store);
  if (!cache) { cache=new Map(); cachedGates.set(store,cache); }
  const key=[reporter,flow,year].join(':');
  const existing=cache.get(key);
  if (existing) return existing;
  const query=tradeQuery('hs2',reporter,flow);
  const amount=(p:string)=>tradeCell(store,query,reporter,'WORLD',p,flow,'VALUE_EUR',year)?.value;
  const total=amount('TOTAL');
  if (total===undefined || total<=0) return unknown;
  let sum=0;
  for (const chapter of chapters) {
    const v=amount(chapter);
    if (v!==undefined) sum+=v;
  }
  const identityGapPct=100*(sum-total)/total;
  const amount99=amount('99');
  const ch99Pct=amount99===undefined?null:100*amount99/total;
  // Reproduce the archived screening of published chapter cells. An absent 99 stays unknown.
  let reason='';
  if (reporter==='XS' && year<2010) reason='serbia_pre2010';
  else if (Math.abs(identityGapPct)>0.5) reason='chapter_gap';
  else if (ch99Pct!==null && ch99Pct>5) reason='chapter99';
  const gate={published:true,eligible:reason==='',identityGapPct,ch99Pct,reason};
  cache.set(key,gate);
  return gate;
}

function unavailable(reason:string, unit:string, inputs:TradeCell[]=[]):TradeResult {
  return {status:'unavailable',reason,value:null,eligible:false,unit,inputs};
}
function numeric(value:number, unit:string, inputs:TradeCell[], gate:TradeGate, raw=false):TradeResult {
  return {status:raw?(value===0?'published_zero':'published'):'calculated',value,unit,inputs,eligible:gate.eligible,reason:gate.reason};
}
type Lookup = (partner:string,product:string,indicator?:TradeIndicator)=>TradeCell|null;
function concentration(store:TradeStore, sel:TradeSelection, geo:string, get:Lookup, gate:TradeGate):TradeResult {
  const denominator=get('WORLD',sel.product);
  if (!denominator) return unavailable('missing_denominator','index');
  if (denominator.value<=0) return unavailable('nonpositive_denominator','index',[denominator]);
  // One disjoint partition per statistic. Headings/subheadings and aggregate partners cannot be mixed in an HHI.
  const parts:TradeCell[]=[];
  if (sel.metric==='product_hhi') {
    for (const p of chapters) {
      if (p==='99') continue;
      const cell=get('WORLD',p);
      if (cell) parts.push(cell);
    }
  } else {
    for (const partner of tradePartners(store,sel.classification,sel.product)) {
      if (tradeAggregates.includes(partner) || partner===geo) continue;
      const cell=get(partner,sel.product);
      if (cell) parts.push(cell);
    }
  }
  const inputs=[denominator,...parts];
  if (!parts.length) return unavailable('no_components','index',inputs);
  const covered=parts.reduce((sum,c)=>sum+c.value,0);
  // The residual also has to accommodate the officially unallocated chapter. It is
  // not scientifically valid to shrink that published amount to force closure.
  const unallocated=sel.metric==='product_hhi'?get('WORLD','99'):null;
  if (unallocated) inputs.push(unallocated);
  if (covered + (unallocated?.value ?? 0) > denominator.value) {
    return unavailable('scope_exceeds_total','index',inputs);
  }
  const coverage=covered/denominator.value;
  const residual=(denominator.value-covered)/denominator.value;
  const shares=parts.map(c=>c.value/denominator.value);
  const lower=shares.reduce((a,s)=>a+s*s,0);
  // Conservative upper envelope if the entire unresolved mass augments the largest named share.
  const upper=lower + 2*Math.max(...shares)*residual + residual*residual;
  return {status:'interval',value:null,unit:'index',inputs,eligible:gate.eligible,reason:gate.reason,
    interval:{lower,upper,coverage,residual,approximationEligible:residual<=0.05}};
}
function specialisation(store:TradeStore, sel:TradeSelection, geo:string, year:number, get:Lookup, gate:TradeGate):TradeResult {
  const n=get('WORLD',sel.product), d=get('WORLD','TOTAL');
  if (!n) return unavailable('missing_cell','index');
  if (!d || d.value<=0) return unavailable(d?'nonpositive_denominator':'missing_denominator','index',[n]);
  const eu=sel.metric==='eu27_rca';
  const members=eu?tradeEU27:Object.keys(store.reporters);
  const inputs=[n,d];
  let total=0, product=0;
  for (const member of members) {
    if (!eu && !tradeHs2Gate(store,member,'exports',year).eligible) return unavailable('reference_incomplete','index',inputs);
    const q=eu?'hs2_eu27_reference':tradeQuery('hs2',member,'exports');
    const p=tradeCell(store,q,member,'WORLD',sel.product,'exports','VALUE_EUR',year);
    const t=tradeCell(store,q,member,'WORLD','TOTAL','exports','VALUE_EUR',year);
    if (!p || !t || t.value<=0) return unavailable('reference_incomplete','index',inputs);
    if (member===geo && (n.value!==p.value || d.value!==t.value)) return unavailable('reference_conflict','index',inputs);
    inputs.push(p,t);
    total+=t.value; product+=p.value;
  }
  if (product<=0) return unavailable('reference_zero','index',inputs);
  return {...numeric((n.value/d.value)/(product/total),'index',inputs,gate),
    reporterContributionPct:members.includes(geo)?100*d.value/total:undefined};
}
export function tradeResult(store:TradeStore, sel:TradeSelection, country:string, year:number):TradeResult {
  const cls=sel.classification, geo=tradeReporter(country), flow=sel.flow;
  const unit=Object.hasOwn(units,sel.metric)?units[sel.metric]:'';
  if (!classes.includes(cls)) return unavailable('unsupported_classification',unit);
  if (!geo) return unavailable('unsupported_country',unit);
  if (!metrics.includes(sel.metric) || !['exports','imports'].includes(flow)) return unavailable('unsupported_selection',unit);
  if (!Number.isInteger(year) || !store.years.includes(year)) return unavailable('year_outside',unit);
  if (cls==='bec4' && geo==='XS') return unavailable('serbia_bec',unit);
  if (year<tradeMinYear(cls,sel.product)) return unavailable('outside_edition',unit);
  const query=tradeQuery(cls,geo,flow);
  const indicator=sel.metric==='mass'?'QUANTITY_KG':'VALUE_EUR';
  if (!tradeSliceIncludes(store,query,geo,sel.partner,sel.product,flow,indicator)) return unavailable('outside_admission',unit);
  if (!metricApplies(cls,sel.product,sel.partner,flow,sel.metric)) return unavailable('metric_scope',unit);
  const get:Lookup=(p,c,i='VALUE_EUR')=>tradeCell(store,query,geo,p,c,flow,i,year);
  let gate=tradeHs2Gate(store,geo,flow,year);
  if (gate.eligible && flow==='imports' && !tradeAggregates.includes(sel.partner) &&
      ['serbia_rule','pre_accession','accession_year'].includes(partnerBasis(geo,sel.partner,flow,year))) {
    gate={...gate,eligible:false,reason:'partner_definition_unverified'};
  }
  if (sel.metric==='partner_hhi' || sel.metric==='product_hhi') return concentration(store,sel,geo,get,gate);
  if (sel.metric==='eu27_rca' || sel.metric==='atlas10_rca') return specialisation(store,sel,geo,year,get,gate);
  if (sel.metric==='balance') {
    const cell=(f:TradeFlow)=>tradeCell(store,tradeQuery(cls,geo,f),geo,sel.partner,sel.product,f,'VALUE_EUR',year);
    const x=cell('exports'), m=cell('imports');
    if (!x || !m) return unavailable('incomplete_flows',unit,[x,m].filter(v=>v!==null));
    const xGate=tradeHs2Gate(store,geo,'exports',year);
    return numeric(x.value-m.value,unit,[x,m],xGate.eligible?tradeHs2Gate(store,geo,'imports',year):xGate);
  }
  const n=get(sel.partner,sel.product,indicator);
  if (!n) return unavailable('missing_cell',unit);
  if (sel.metric==='value' || sel.metric==='mass') return numeric(n.value,unit,[n],gate,true);
  const d=sel.metric==='unit_value'?get('WORLD',sel.product,'QUANTITY_KG'):
    sel.metric==='partner_share'?get('WORLD',sel.product):get('WORLD','TOTAL');
  if (!d) return unavailable('missing_denominator',unit,[n]);
  if (d.value<=0) return unavailable('nonpositive_denominator',unit,[n,d]);
  if (sel.metric!=='unit_value' && n.value>d.value) return unavailable('scope_exceeds_total',unit,[n,d]);
  return numeric(sel.metric==='unit_value'?n.value/d.value:100*n.value/d.value,unit,[n,d],gate);
}

const accession: Record<string,number> = {CZ:2004,HU:2004,PL:2004,SK:2004,SI:2004,RO:2007,HR:2013};
function customsMembership(code:string, year:number) {
  if (code==='GB') return year<=2020?'inside':'outside'; // Union statistical territory through the withdrawal transition.
  if (!tradeEU27.includes(code)) return 'outside';
  const start=accession[code];
  if (start===undefined || year>start || (start===2007 && year===start)) return 'inside';
  return year===start?'transition':'outside';
}
function partnerBasis(country:string,partner:string,flow:TradeFlow,year:number) {
  if (flow==='exports') return 'destination';
  const geo=tradeReporter(country);
  if (geo==='XS') return 'serbia_rule';
  if (tradeAggregates.includes(partner)) return partner==='WORLD'?'world':'fixed_aggregate';
  const rep=customsMembership(geo??'',year), p=customsMembership(partner,year);
  if (rep==='transition' || (rep==='inside' && p==='transition')) return 'accession_year';
  if (rep==='outside') return 'pre_accession';
  if (partner==='GB' && year>=2021) return 'post_uk'; // Aggregate partner code alone cannot isolate Northern Ireland movements.
  return p==='inside'?'consignment':'origin';
}
const basisLabels:Record<string,[string,string]>={
  destination:['出口按最后已知目的地。','Exports use the last known destination.'],
  serbia_rule:['塞尔维亚按报送伙伴列示；归档国家元数据没有明确进口伙伴定义。','Serbia reports the partner; the archived national metadata does not establish its import partner definition.'],
  world:['世界包括欧盟内部和外部贸易。欧盟报告国的进口同时涉及发货与原产概念。','WORLD covers intra- and extra-EU trade. EU import statistics combine consignment and origin concepts.'],
  fixed_aggregate:['按公布的固定 EU27（2020）范围；历史成员身份和相应进口伙伴规则随日期变化。','The published aggregate uses fixed EU27 (2020) composition. Historical membership and import partner rules vary by date.'],
  accession_year:['本年包括入盟前后时期；年度记录无法分离两种伙伴口径。','This year spans accession. The annual observation cannot separate the two partner regimes.'],
  pre_accession:['报告国当年尚未入盟，归档数据不能证明其采用欧盟内部进口伙伴规则。','The reporter had not yet acceded. This archive does not establish an intra-EU import rule for this observation.'],
  post_uk:['英国为欧盟以外伙伴；该归档年度代码无法拆分北爱尔兰特殊安排。','The UK is outside the EU. This annual partner code does not isolate Northern Ireland arrangements.'],
  consignment:['欧盟内部进口按发货成员国。','Intra-EU imports use the member state of consignment.'],
  origin:['欧盟以外进口按原产国。','Extra-EU imports use the country of origin.'],
};
export function tradePartnerBasisLabel(country:string,partner:string,flow:TradeFlow,year:number,locale:string) {
  return basisLabels[partnerBasis(country,partner,flow,year)][locale==='en'?1:0];
}
export function tradeCommonYears(store:TradeStore, sel:TradeSelection, countries:readonly string[]):number[] {
  const geos=countries.map(tradeReporter);
  if (!geos.length || geos.includes(undefined) || new Set(geos).size!==geos.length) return [];
  return store.years.filter(year=>{
    if (countries.length>1 && sel.flow==='imports' && !tradeAggregates.includes(sel.partner)) {
      const basis=countries.map(c=>partnerBasis(c,sel.partner,sel.flow,year));
      if (new Set(basis).size!==1 || ['serbia_rule','pre_accession','accession_year'].includes(basis[0])) return false;
    }
    return countries.every(c=>tradeResult(store,sel,c,year).eligible);
  });
}
export function tradeExplorerHref(locale:string, selection:TradeSelection, countries:readonly string[], year?:number) {
  const query=new URLSearchParams({tab:'trade',cls:selection.classification,product:selection.product,
    flow:selection.flow==='exports'?'x':'m',partner:selection.partner,geo:countries.join(','),metric:selection.metric});
  if (year!==undefined) query.set('year',String(year));
  return (locale==='en'?'/en':'')+'/data/?'+query.toString();
}
export function tradeStructureChange(store:TradeStore,country:string,flow:TradeFlow,from:number,to:number) {
  const result={index:null as number|null,products:[] as string[],fromCoveragePct:0,toCoveragePct:0,reason:'',inputs:[] as TradeCell[]};
  const geo=tradeReporter(country);
  if (!geo) return {...result,reason:'unsupported_country'};
  if (to<=from || !store.years.includes(from) || !store.years.includes(to)) return {...result,reason:'year_outside'};
  if (tradeEdition(from)!==tradeEdition(to) || (geo==='XS' && from<2010 && to>=2010)) return {...result,reason:'framework_break'};
  const query=tradeQuery('hs2',geo,flow);
  const get=(product:string,year:number)=>tradeCell(store,query,geo,'WORLD',product,flow,'VALUE_EUR',year);
  const d0=get('TOTAL',from), d1=get('TOTAL',to);
  if (!d0 || !d1 || d0.value<=0 || d1.value<=0) return {...result,reason:'missing_denominator'};
  result.inputs.push(d0,d1);
  let sum=0, fromAmount=0, toAmount=0;
  for (const product of chapters) {
    if (product==='99') continue;
    const a=get(product,from), b=get(product,to);
    if (!a || !b) continue;
    result.products.push(product);
    result.inputs.push(a,b);
    fromAmount+=a.value;
    toAmount+=b.value;
    sum+=Math.abs(a.value/d0.value-b.value/d1.value);
  }
  result.fromCoveragePct=100*fromAmount/d0.value;
  result.toCoveragePct=100*toAmount/d1.value;
  if (!result.products.length) return {...result,reason:'no_components'};
  if (fromAmount>d0.value || toAmount>d1.value) return {...result,reason:'scope_exceeds_total'};
  return {...result,index:0.5*sum};
}
