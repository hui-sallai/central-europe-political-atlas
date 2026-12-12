"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {researchMethodName} from "@/content/researchMethods";
import {useLocale} from '@/i18n/LocaleProvider';
import {modelQuestionParams} from '@/lib/atlasModels/catalog';
import {englishText} from '@/i18n/reviewedText';
import {AnnualReferenceDetails} from './AnnualReferenceDetails';
import {compactPeriods} from '@/lib/historicalCoverage';
import {ResearchTimeSeriesChart} from './ResearchTimeSeriesChart';
import {HistoricalCoverage,useHistoricalCoverage} from './HistoricalCoverage';
import {indicatorTopics,matchesIndicator} from '@/lib/indicatorTaxonomy';
import {nationalMetrics,nationalPoints,sharedNationalPeriods,selectedNationalCountries,nationalCsv,nationalSnapshotRow,nationalSelection,nationalCountryColor,nationalChartData,transferNationalPeriod,resolveNationalMetricKey,type NationalData,type Frequency,type ComparisonCatalog} from '@/lib/nationalComparison';
import {monthlyIndicators,type MonthlyPayload} from '@/lib/monthlyComparison';
import type {Observation} from '@/types/Observation';
import {readSorsSeries} from './useSerbiaSors';
import type {AnnualHistory} from '@/lib/annualComparison';
import {MonthlyEventContext} from './MonthlyEventContext';
import {PLATFORM_BASE_URL} from '@/lib/releaseMetadata';
import {ResearchSnapshotExport} from './ResearchSnapshotExport';
import type {SnapshotInput} from '@/lib/researchSnapshot';
import {NotebookCollect} from './NotebookCollect';
import {ElectionDataOrigin} from './ElectionDataOrigin';
import {ScrollableTableRegion} from './ScrollableTableRegion';
const EMPTY_MONTHLY:MonthlyPayload={schema:'',sources:[],rows:[]};
export const liabilityLabel = { en: "FDI inflow (liabilities basis)", "zh-CN": "FDI 流入（负债口径）" };
export const liabilityDefinition = {
  en: "Eurostat bop_fdi6_flow measures net incurrence of liabilities by resident direct-investment enterprises on the asset/liability basis. Directional net inward FDI is a separate series.",
  "zh-CN": "Eurostat bop_fdi6_flow 中居民直接投资企业的负债净发生额，采用资产／负债原则。方向原则下的净流入另列为独立序列。",
};
// The filtered source table and the comparison must wait for the same annual rows.
let annualRequest: Promise<AnnualHistory> | undefined;
export function useAnnualHistory(enabled = true) {
  const [history, setHistory] = useState<AnnualHistory | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled || history) return;
    let active = true;
    annualRequest ??= fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/research-data/annual_history_runtime.json`)
      .then(async response => {
        if (!response.ok) throw Error(String(response.status));
        const rows: AnnualHistory = await response.json();
        if (!Array.isArray(rows.records) || !Array.isArray(rows.sources)) throw Error('Missing annual history');
        return rows;
      }).catch(error => { annualRequest = undefined; throw error; });
    annualRequest.then(data => {
      if (active) { setFailed(false); setHistory(data); }
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [enabled, history]);
  return {history, historyState: failed ? 'error' : history ? 'ready' : 'loading'} as const;
}

type Props={catalog:ComparisonCatalog;countries:{slug:string;name:string;name_zh:string}[];indicators:{id:string;name:string;name_zh:string;frequency?:string}[];observations:Observation[];payload?:MonthlyPayload;discovery?:boolean};
export function NationalComparisonWorkspace({catalog,countries,indicators,observations,payload,discovery=false}:Props){
 const locale=useLocale(),en=locale==='en',t=(zh:string,enText:string)=>en?enText:zh;
 const {inventory,error:coverageError}=useHistoricalCoverage();
 const [fetchedMonthly,setFetchedMonthly]=useState<MonthlyPayload|null>(null);
 const {history:annual,historyState}=useAnnualHistory();
 const [loaded,setLoaded]=useState<Pick<NationalData,'macro'|'macroDefinitions'|'sors'|'history'>>({macro:[],macroDefinitions:[],sors:[],history:null});
 const [failures,setLoadFailures]=useState<string[]>([]),[definitionsReady,setDefinitionsReady]=useState(false),[macroStatus,setMacroStatus]=useState<'idle'|'loading'|'loaded'|'partial'|'failed'>('idle'),[macroRetry,setMacroRetry]=useState(0),[ready,setReady]=useState(false);
 const macroLoadedRef=useRef({macro:false,history:false});
 const [filtersCollapsed,setFiltersCollapsed]=useState(false);
 const recordsRef=useRef<HTMLDetailsElement>(null);
 const [selected,setSelected]=useState<string[]>([]),[frequency,setFrequency]=useState<Frequency>('annual'),[metricKey,setMetricKey]=useState('annual:real_gdp_growth');
 const [originElection,setOriginElection]=useState('');
 const [topic,setTopic]=useState('all'),[search,setSearch]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[period,setPeriod]=useState('');
 const [mode,setMode]=useState('harmonized'),[view,setView]=useState('line'),[recordSearch,setRecordSearch]=useState(''),[page,setPage]=useState(0),[invalid,setInvalid]=useState(false),[message,setMessage]=useState(''),[yearTransfer,setYearTransfer]=useState(false);
 const base=process.env.NEXT_PUBLIC_BASE_PATH??'';
 const loadedReady=historyState!=='loading'&&definitionsReady;
 useEffect(()=>{
  const controller=new AbortController();
  fetch(`${base}/research-data/macro_driver_dictionary.json`,{signal:controller.signal})
   .then(response=>{if(!response.ok)throw Error(String(response.status));return response.json();})
   .then(definitions=>{if(!controller.signal.aborted)setLoaded(prev=>({...prev,macroDefinitions:definitions.records}));})
   .catch(()=>{if(!controller.signal.aborted)setLoadFailures(prev=>[...prev,'macro_driver_dictionary.json']);})
   .finally(()=>{if(!controller.signal.aborted)setDefinitionsReady(true);});
  return()=>controller.abort();
 },[base]);
 const needsMacro=metricKey.startsWith('macro:');
 const needsMonthly=metricKey.startsWith('monthly:')&&!payload;
 const needsSors=metricKey.startsWith('sors:');
 const loadFailures=failures.filter(file=>file==='monthly-comparison.json'?needsMonthly:file==='serbia_sors_runtime.json'?needsSors:needsMacro);
 if(historyState==='error'&&metricKey.startsWith('annual:'))loadFailures.push('annual_history_runtime.json');
 const needMonthlyRows=needsMonthly&&!fetchedMonthly&&!loadFailures.includes('monthly-comparison.json');
 const needSorsRows=needsSors&&!loaded.sors.length&&!loadFailures.includes('serbia_sors_runtime.json');
 useEffect(()=>{
  if(!needMonthlyRows&&!needSorsRows)return;
  const controller=new AbortController();
  const fail=(file:string)=>{if(!controller.signal.aborted)setLoadFailures(previous=>[...previous,file]);};
  if(needMonthlyRows) {
   fetch(`${base}/monthly-comparison.json`,{signal:controller.signal})
    .then(response=>{if(!response.ok)throw Error(String(response.status));return response.json();})
    .then(monthly=>{if(!controller.signal.aborted)setFetchedMonthly(monthly);})
    .catch(()=>fail('monthly-comparison.json'));
  } else {
   readSorsSeries(base).then(series=>{if(!controller.signal.aborted)setLoaded(prev=>({...prev,sors:series}));})
    .catch(()=>fail('serbia_sors_runtime.json'));
  }
  return()=>controller.abort();
 },[base,needMonthlyRows,needSorsRows]);
 useEffect(()=>{
  if(!needsMacro)return;
  const loadedState=macroLoadedRef.current;
  if(loadedState.macro&&loadedState.history){setMacroStatus('loaded');return;}
  const controller=new AbortController();const base=process.env.NEXT_PUBLIC_BASE_PATH??'';
  const needMacro=!loadedState.macro,needHistory=!loadedState.history;
  setMacroStatus('loading');
  const fetchJson=async(file:string,needed:boolean)=>{if(!needed)return undefined;try{const response=await fetch(`${base}/research-data/${file}`,{signal:controller.signal});if(!response.ok)throw Error(file);return await response.json();}catch{return null;}};
  Promise.all([fetchJson('macro_driver_runtime.json',needMacro),fetchJson('monthly_history_runtime.json',needHistory)]).then(([macro,history])=>{
   if(controller.signal.aborted)return;
   if(macro!==undefined&&macro!==null)loadedState.macro=true;
   if(history!==undefined&&history!==null)loadedState.history=true;
   setLoaded(prev=>({...prev,...(macro?{macro:macro.records??[]}:{}),...(history?{history}:{})}));
   setLoadFailures(prev=>{
    const next=new Set(prev);
    if(loadedState.macro)next.delete('macro_driver_runtime.json');else if(needMacro)next.add('macro_driver_runtime.json');
    if(loadedState.history)next.delete('monthly_history_runtime.json');else if(needHistory)next.add('monthly_history_runtime.json');
    return [...next];
   });
   const mOk=loadedState.macro,hOk=loadedState.history;
   setMacroStatus(mOk&&hOk?'loaded':mOk||hOk?'partial':'failed');
  });
  return()=>{
   controller.abort();
   if(!(loadedState.macro&&loadedState.history)){
    setMacroStatus(loadedState.macro||loadedState.history?'partial':'idle');
   }
  };
 },[needsMacro,macroRetry]);
 useEffect(()=>{if(!loadedReady)return;const restore=()=>{const p=new URLSearchParams(location.search),selection=selectedNationalCountries(p,countries.map(c=>c.slug));setSelected(selection.countries);setInvalid(selection.invalid);setOriginElection(p.get('context_election')??'');
  const sourceSeries=catalog.sors.find(s=>s.key===p.get('sors_series'));
  const f=p.get('compare_frequency')??(sourceSeries?sourceSeries.frequency:p.get('tab')==='high_frequency'||p.get('tab')==='macro_drivers'?'monthly':'annual');setFrequency(['annual','monthly','quarterly'].includes(f)?f as Frequency:'annual');
  setMetricKey(p.get('comparison_indicator')??(p.get('sors_series')?`sors:${p.get('sors_series')}`:p.get('monthly_indicator')?`monthly:${p.get('monthly_indicator')}`:p.get('tab')==='macro_drivers'?`macro:${p.get('driver')??'policy_rate'}${p.get('transformation')?`:${p.get('transformation')}`:''}`:p.get('tab')==='high_frequency'?`monthly:${p.get('indicator')??'hicp_annual_rate'}`:f==='monthly'?'monthly:hicp_annual_rate':f==='quarterly'?'sors:lfs_unemployment_quarterly':`annual:${p.get('macro_indicator')??p.get('indicator')??'real_gdp_growth'}`));
  setFrom(p.get('compare_from')??p.get('monthly_from')??p.get('macro_from')??transferNationalPeriod(p.get('from'),f as Frequency));setTo(p.get('compare_to')??p.get('monthly_to')??p.get('macro_to')??transferNationalPeriod(p.get('to'),f as Frequency,true));
  setYearTransfer(f!=='annual'&&[p.get('from'),p.get('to')].some(v=>!!v&&/^\d{4}$/.test(v)));
  setPeriod(p.get('comparison_period')??p.get('macro_year')?.replace('auto','')??p.get('monthly_month')??p.get('year')??'');setView(p.get('comparison_view')??'line');setMode((p.get('comparison_mode')==='side_by_side'||p.get('macro_mode')==='latest_available'||p.get('monthly_mode')==='partial')?'side_by_side':'harmonized');setReady(true);};restore();window.addEventListener('popstate',restore);return()=>window.removeEventListener('popstate',restore);
 },[countries,loadedReady,catalog]);
 const data=useMemo(()=>({observations,annual,monthly:payload??fetchedMonthly??EMPTY_MONTHLY,inventory,...loaded}),[observations,annual,payload,fetchedMonthly,inventory,loaded]);
 const macroPending=needsMacro&&(macroStatus==='idle'||macroStatus==='loading');
 const sourcesPending=!loadedReady||macroPending||needMonthlyRows||needSorsRows||(!inventory&&!coverageError);
 const exportReady=!sourcesPending&&!loadFailures.length&&!coverageError;
 const metrics=useMemo(()=>nationalMetrics(indicators,data,catalog).map(metric =>
   metric.key === 'annual:fdi_inflow'
     ? {...metric, zh: liabilityLabel["zh-CN"], en: liabilityLabel.en}
     : metric
 ),[indicators,data,catalog]);
 const resolvedMetricKey=resolveNationalMetricKey(metricKey,metrics);
 const metric=metrics.find(m=>m.key===resolvedMetricKey);
 const options=metrics.filter(m=>((discovery&&!!metricKey)||m.frequency===frequency)&&(topic==='all'||m.topic===topic)&&matchesIndicator(m,search));
 const allRows=useMemo(()=>metric?nationalPoints(metric,data):[],[metric,data]);
 const validPeriod=(p:string)=>frequency==='annual'?/^\d{4}$/.test(p):frequency==='monthly'?/^\d{4}-(0[1-9]|1[0-2])$/.test(p):/^\d{4}-Q[1-4]$/.test(p);
 const rangeValid=(!from||validPeriod(from))&&(!to||validPeriod(to))&&(!from||!to||from<=to);
 const definitionValid=!!metric&&metric.frequency===frequency;
 const availablePeriods = useMemo(() => [...new Set(allRows
  .filter(row => selected.includes(row.country) && row.value !== null && Number.isFinite(row.value))
  .map(row => row.period))].sort(), [allRows, selected]);
 function applyWindow(years?:number) {
  const last = availablePeriods.at(-1);
  if (!last) return;
  const cutoff = years ? String(Number(last.slice(0,4))-years+1) : '';
  setFrom(years ? availablePeriods.find(p=>p>=cutoff) ?? last : '');
  setTo(years ? last : '');
  setPeriod(''); setPage(0); setYearTransfer(false);
 }
 function chooseCountries(ids:string[]) {
  setSelected(ids); setInvalid(false); setPeriod(''); setPage(0);
 }
 const rows=useMemo(()=>allRows.filter(r=>definitionValid&&selected.includes(r.country)&&rangeValid&&
   (!from||r.period>=from)&&(!to||r.period<=to)),[allRows,definitionValid,selected,rangeValid,from,to]);
 const common=useMemo(()=>sharedNationalPeriods(rows,selected,inventory),[rows,selected,inventory]);
 const selection=useMemo(()=>nationalSelection(rows,selected,common,mode,period,inventory),[rows,selected,common,mode,period,inventory]);
 const {comparisonMode,periods,options:referenceOptions,latest,reference,referenceMode,usable,reasons}=selection;
 const colors=(country:string)=>nationalCountryColor(countries,country);
 const title=metric?(en?metric.en:metric.zh):metricKey;
 const name=(id:string)=>{const c=countries.find(c=>c.slug===id);return (en?c?.name:c?.name_zh)??id;};
 const labelUnit=(unit:string)=>{const definition=metric?.source==='monthly'?monthlyIndicators[metric.id as keyof typeof monthlyIndicators]:null;if(definition?.unit===unit)return en?definition.label.replace(' / 同比','').replace(' / 劳动力人口',''):definition.label.replace('year-on-year / ','').replace('active population / ','');return en?englishText(unit):unit;};
 const currentUrl=useCallback(()=>{const u=new URL(location.href);const retained=new URLSearchParams(u.search);u.search='';for(const key of ['tab','from','to','year','history','sors','sors_series','sort','q','latest','transformation','area','context_election']){const value=retained.get(key);if(value!==null)u.searchParams.set(key,value);}for(const key of ['macro_countries','monthly_countries','macro_indicator','monthly_indicator','macro_year','monthly_month','macro_from','macro_to','monthly_from','monthly_to','country','indicator','driver'])u.searchParams.delete(key);if(!from)u.searchParams.delete('from');if(!to)u.searchParams.delete('to');if(!period)u.searchParams.delete('year');u.searchParams.set('compare_countries',selected.join(','));u.searchParams.set('compare_frequency',frequency);u.searchParams.set('comparison_indicator',resolvedMetricKey);u.searchParams.set('comparison_mode',mode);u.searchParams.set('comparison_view',view);for(const [key,value]of Object.entries({compare_from:from,compare_to:to,comparison_period:period})){if(value)u.searchParams.set(key,value);else u.searchParams.delete(key);}return u;},[selected,frequency,resolvedMetricKey,mode,view,from,to,period]);
 useEffect(()=>{
  if(!ready || invalid) return;
  // Hydration or Back can activate a different data group before this form unmounts.
  // Only the active owner may replace the URL, even when annual data arrives late.
  const tab = new URLSearchParams(location.search).get('tab') ?? '';
  if (discovery) {
    if (!/\/data\/?$/.test(location.pathname) || !['', 'annual', 'high_frequency', 'macro_drivers', 'compare'].includes(tab)) return;
  } else if (!/\/models\/?$/.test(location.pathname) || tab !== 'compare') return;
  const u=currentUrl();
  // Preserve the independently scoped source table on this page, not in comparison links or exports.
  if(discovery) {
    const active=new URLSearchParams(location.search);
    for(const key of ['records','raw_country','raw_indicator','raw_from','raw_to','raw_sort','raw_latest','raw_history','raw_sors','raw_q','hf_country','hf_indicator','hf_from','hf_to','hf_sort','hf_history']){
      const value=active.get(key);
      if(value!==null)u.searchParams.set(key,value);
    }
  }
  if(!discovery) {
    const question=modelQuestionParams(new URLSearchParams(location.search));
    question.forEach((value,key)=>u.searchParams.set(key,value));
  }
  window.history.replaceState(null,'',u.pathname+u.search+u.hash);
 },[ready,invalid,currentUrl,discovery]); // URL state uses the existing native history contract.
 const ordered=(input:typeof rows)=>input.toSorted((a,b)=>a.period.localeCompare(b.period)||selected.indexOf(a.country)-selected.indexOf(b.country));
 const snapshotRows=ordered(usable.filter(r=>view!=='bar'||r.period===reference));
 const snapshot=():SnapshotInput=>({
   title:`${title} · ${selected.map(name).join(' / ')}`,
   view_type:comparisonMode==='harmonized'?'country_comparison':metric?.source==='sors'?'serbia_sors':metric?.source==='macro'?'macro_drivers':frequency==='annual'?'annual':'high_frequency',
   page_path:location.pathname,shareable_view_url:new URL(currentUrl().pathname+currentUrl().search,PLATFORM_BASE_URL).href,
   countries:selected,indicators:metric?[metric.id]:[],filters:{countries:selected,indicator:metricKey,frequency,from,to,mode,period:reference,view},
   limitations:[
     ...(loadFailures.length?['Some source files could not be loaded. This package contains only loaded observations, not proof of official absence.']:[]),
     ...(coverageError?['Coverage evidence could not be loaded. Historical comparison eligibility is withheld.']:[]),
   ],
   comparison:{mode:comparisonMode,reference_period:reference,reference_mode:referenceMode,actual_common_periods:common,ranking:false},
   comparability_status:comparisonMode==='harmonized'?'actual_common_eligible_observations':'side_by_side_no_harmonization',
   rows:snapshotRows.map(r=>nationalSnapshotRow(r,metric?.id??'',selection)),
 });
 const units=[...new Set(usable.filter(r=>r.value!==null).map(r=>r.unit))];
 function download(scope:'result'|'history'){
   // Detail search and pagination never narrow a research export. Keep the original result file and snapshot aligned.
   const records=scope==='result'?snapshotRows:ordered(rows);
   const url=URL.createObjectURL(new Blob(['\uFEFF',nationalCsv(records,selection)],{type:'text/csv;charset=utf-8'}));
   const a=document.createElement('a');
   a.href=url;
   a.download=`atlas-${metric?.id??'observations'}-${frequency}${scope==='history'?'-all-records':''}.csv`;
   a.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const filtered=rows.filter(r=>`${r.country} ${name(r.country)} ${r.period} ${r.value??''} ${r.source}`.toLowerCase().includes(recordSearch.toLowerCase()));
 const pageCount=Math.max(1,Math.ceil(filtered.length/25)),safePage=Math.min(page,pageCount-1);
 const chart=(ids:string[],unit:string)=>{
   const {periods:plotted,series}=nationalChartData(selection,ids,unit,frequency);
   const span=plotted.length>1?`${plotted[0]} – ${plotted.at(-1)}`:plotted[0];
   return <ResearchTimeSeriesChart interactive compareCountries comparisonPeriod={reference} periodControls={false} detailTable={false}
     title={`${title} · ${ids.length===1?name(ids[0]):t('历史观测','Historical observations')}`}
     description={`${span} · ${t('仅绘制实际观测，缺失和口径变化处断线，不插值。','Lines break at gaps and changes in definition. Only observed values are plotted.')}`}
     xKind={frequency==='monthly'?'month':frequency==='quarterly'?'quarter':'number'}
     xLabel={t('参照时期','Reference period')} yLabel={labelUnit(unit)}
     formatX={x=>frequency==='quarterly'?`${Math.floor(Number(x)/4)}-Q${Number(x)%4+1}`:String(x)}
     xTickValues={frequency==='quarterly'?plotted.filter((_,i)=>i%Math.max(1,Math.ceil(plotted.length/7))===0)
       .map(p=>Number(p.slice(0,4))*4+Number(p.slice(-1))-1):undefined}
     series={series.map(({id,points})=>({
       id,label:name(id),color:colors(id),markers:true,
       points:points.map(({x,row,breakBefore})=>({
         x,y:row?.value??null,breakBefore,unit:row?labelUnit(row.unit):undefined,source:row?.source,sourceUrl:row?.url,
         status:row?`${row.status} · ${row.definition}`:t('缺失／不符合比较口径','Missing / outside comparison frame'),
       })),
     }))}/>;
 };
 const frequencyLabel=(f:Frequency|string)=>t(({annual:'年度',monthly:'月度',quarterly:'季度'} as Record<string,string>)[f]??f,({annual:'Annual',monthly:'Monthly',quarterly:'Quarterly'} as Record<string,string>)[f]??f);
 const periodPlaceholder=frequency==='monthly'?'YYYY-MM':frequency==='quarterly'?'YYYY-Q1':'YYYY';
 const hasFilter=search.trim().length>0||topic!=='all';
 const hasPeriodFilter=Boolean(from.trim()||to.trim()||period.trim()||yearTransfer);
 const clearPeriodFilters=()=>{setFrom('');setTo('');setPeriod('');setPage(0);setYearTransfer(false);};
 const comparisonTitle = resolvedMetricKey === "monthly:hicp_monthly_index"
   ? researchMethodName("/models/?tab=compare&compare_frequency=monthly&monthly_indicator=hicp_monthly_index", locale)
   : t("自选国家比较", "Choose countries to compare");
 const referenceInScope=referenceOptions.includes(reference);
 const configured=ready&&!invalid&&selected.length>0&&definitionValid&&rangeValid;
 const collapsed=configured&&filtersCollapsed;
 const filterClass=collapsed?'hidden sm:contents':'contents';
 const rowCount=(n:number)=>t(`${n} 行`,`${n} ${n===1?'row':'rows'}`);
 const resultScope=view==='bar'?t('单期','Single period')+' '+(reference||'—')
   :comparisonMode==='harmonized'?t('共同可比时期','Common periods'):t('所选范围全部明细','All records in range');
 const hasChart=view==='line'?units.length>0:view==='bar'&&comparisonMode==='harmonized'&&referenceInScope;
 const referenceRows=new Map(usable.filter(row=>row.period===reference).map(row=>[row.country,row]));
 const formatValue=(value:number|null|undefined)=>value==null?'—':value.toLocaleString(en?'en':'zh-CN',{maximumFractionDigits:20});
 const exclusionText={
   single_country:t('需选择至少两个国家','Choose at least two countries'),
   missing_observation:t('缺少已加载的观测值','No observed value loaded'),
   outside_coverage:t('观测未通过覆盖或统计口径核验','Outside the admitted coverage or definition'),
   different_units:t('单位不同','Different units'),
   different_instruments:t('各央行采用的政策利率工具不同','Different central bank policy instruments'),
   different_definitions:t('统计口径不同','Different statistical definitions'),
   pair_not_admitted:t('该国别组合在这些年份不符合可比条件','The country pair is outside the approved years'),
 };
 const exclusionItems=reasons.map(({reason,countries:affected,periods:excluded})=>
   <p key={[reason,...affected].join('|')} data-exclusion={reason}>
    <span className="font-medium">{compactPeriods(excluded)} · {affected.map(name).join(en?', ':'、')}</span> · {exclusionText[reason]}
   </p>);
 const activeSummary=
  <dl className={`grid gap-3 rounded border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs [overflow-wrap:anywhere] ${discovery?'mt-3 sm:grid-cols-2 lg:grid-cols-3':'grid-cols-2 sm:grid-cols-3 xl:grid-cols-5'}`} data-active-research-summary aria-label={t('当前研究配置摘要','Active research configuration')}>
   <div className={discovery?undefined:"col-span-2 sm:col-span-1"}><dt className="text-[var(--muted)]">{t('当前指标','Active indicator')}</dt><dd className="mt-0.5 font-medium text-[var(--ink)]">{title}{metric?.id ? <span className="ml-1 font-mono text-[11px] text-[var(--muted)]">({metric.id})</span> : null}{!definitionValid ? <span className="ml-1 text-[var(--accent)]">· {t('未登记或频率不匹配','Unsupported')}</span> : null}</dd></div>
   <div><dt className="text-[var(--muted)]">{t('频率与有效口径','Frequency & effective frame')}</dt><dd className="mt-0.5 font-medium text-[var(--ink)]">{frequencyLabel(frequency)} · {comparisonMode==='harmonized'?t('同口径共同实际时期','Harmonized common periods'):selected.length<2?t('描述性视图（未满两国）','Descriptive (<2 countries)'):t('描述性并列（不推定可比）','Descriptive side-by-side')}</dd></div>
   <div data-summary-requested-range><dt className="text-[var(--muted)]">{t('请求时期范围','Requested date range')}</dt><dd className="mt-0.5 font-medium text-[var(--ink)]">{from||to ? `${from||'…'} – ${to||'…'}${!rangeValid ? ` · ${t('时期无效','Invalid range')}` : ''}` : t('未限定（自动全部可用）','Unrestricted (all available)')}</dd></div>
   <div data-summary-available-span><dt className="text-[var(--muted)]">{t('可用观测跨度（并集）','Available span (union)')}</dt><dd className="mt-0.5 font-medium text-[var(--ink)]">{sourcesPending ? t('正在读取观测…','Loading observations…') : availablePeriods.length ? `${availablePeriods[0]} – ${availablePeriods.at(-1)}${needsMacro&&macroStatus==='partial' ? ` · ${t('部分来源读取失败','Partial source load failure')}` : ''}` : needsMacro&&(macroStatus==='failed'||macroStatus==='partial') ? t('来源读取失败（非官方无数据）','Source load failed (not official absence)') : t('无已加载观测','No loaded observations')}{exportReady&&selected.length>=2&&comparisonMode==='harmonized' ? ` · ${common.length ? `${t('共同合格','Common eligible')}: ${common.length}` : t('无共同合格时期','No common eligible')}` : ''}</dd></div>
   <div data-summary-reference-period><dt className="text-[var(--muted)]">{t('实际参照时期','Reference period')}</dt><dd className="mt-0.5 font-medium text-[var(--ink)]">{period ? `${period} · ${referenceInScope ? t('指定','Explicit') : t('无合格观测','Unavailable')}` : reference ? `${reference} · ${t('自动最新合格','Auto latest')}` : `— · ${t('无可用时期','None available')}`}</dd></div>
   <div className={!discovery?'col-span-full border-t border-[var(--border)] pt-2':undefined}>
    <dt className="text-[var(--muted)]">{!discovery&&referenceInScope
      ? t(`各国数值 · ${reference}`,`Values by country · ${reference}`) : t('已选国家','Selected countries')}</dt>
    <dd className="mt-1 font-medium text-[var(--ink)]">
     {!selected.length?t('未选择国家','None selected'):discovery?selected.map(name).join(en?', ':'、'):
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm" data-reference-values>
       {selected.map(id=>{
        const row=referenceRows.get(id);
        return <li key={id} className="flex max-w-full items-baseline gap-1.5">
          <span className="inline-block size-2 shrink-0 rounded-full" aria-hidden style={{backgroundColor:colors(id)}}/>
          <span>{name(id)}</span>
          {referenceInScope?<span className="tabular-nums"><strong>{formatValue(row?.value)}</strong> {labelUnit(row?.unit??'')}</span>:null}
        </li>;
       })}
      </ul>}
    </dd>
   </div>
  </dl>;
 return <section className="editorial-panel mt-6 min-w-0 p-4 sm:p-6" data-national-comparison data-macro-load-status={macroStatus} aria-label={t('国家经济数据与比较','National economic data and comparison')}>
  <h2 className="text-2xl font-semibold">{discovery?t('按研究问题查找数据','Explore data by research topic'):comparisonTitle}</h2>
  {!discovery?activeSummary:null}
  {originElection && <ElectionDataOrigin key={originElection} id={originElection} locale={en ? "en" : "zh-CN"}/>}
  {configured&&<div data-comparison-shortcuts role="group" aria-label={t('比较快捷操作','Comparison shortcuts')}
   className="mt-2 flex flex-wrap items-center gap-x-4 text-sm font-medium text-[var(--accent)]">
   <span className="basis-full truncate text-xs text-[var(--ink)] sm:hidden" data-mobile-selection>
    {selected.length <= 2 ? selected.map(name).join(' / ') : t(`${selected.length} 国`,`${selected.length} countries`)} · {view==='bar'?reference||'—'
      :comparisonMode==='harmonized'&&common.length?t(`共同期 ${compactPeriods(common)}（${common.length} 期）`,`Shared ${compactPeriods(common)} (${common.length})`)
      :from||to?`${from||'…'} – ${to||'…'}`:t('全部时期','All periods')}
   </span>
   <button type="button" className="py-2 hover:underline sm:hidden" aria-controls="comparison-indicators comparison-filters" aria-expanded={!collapsed}
    onClick={()=>setFiltersCollapsed(!collapsed)}>{collapsed?t('展开筛选','Show filters'):t('收起筛选','Hide filters')}</button>
   <a className="py-2 hover:underline" href="#comparison-result">{hasChart?t('图表','Chart'):t('数值','Values')}</a>
   <a className="py-2 hover:underline" href="#comparison-records" onClick={()=>{if(recordsRef.current)recordsRef.current.open=true;}}>{t('明细','Records')}</a>
   <a className="py-2 hover:underline" href="#comparison-download">{t('下载','Download')}</a>
  </div>}
  <div id="comparison-indicators" className={filterClass}>
  <div className="mt-4 grid gap-3 sm:grid-cols-2"><label>{t('搜索所有指标和频率','Search all indicators and frequencies')}<input className="field-control mt-2" type="search" placeholder={t('按指标名称、主题、代码或来源搜索（如 GDP、CPI、SORS）','Search by indicator, topic, code or source (e.g. GDP, CPI, SORS)')} value={search} onChange={e=>setSearch(e.target.value)}/></label><label>{t('观测频率','Frequency')}<select disabled={!ready} aria-label={t('观测频率','Frequency')} className="field-control mt-2" value={frequency} onChange={e=>{const f=e.target.value as Frequency;setFrequency(f);setFrom('');setTo('');setPeriod('');setMetricKey('');setSearch('');setTopic('all');}}>{['annual','monthly','quarterly'].map(f=><option key={f} value={f}>{frequencyLabel(f)}</option>)}</select></label></div>
  <nav className="my-4 flex flex-wrap gap-2" aria-label={t('指标主题','Indicator topics')}><button type="button" className="research-tab" aria-pressed={topic==='all'} onClick={()=>setTopic('all')}>{t('全部','All')}</button>{indicatorTopics.map(item=><button key={item.id} type="button" className="research-tab" aria-pressed={topic===item.id} onClick={()=>setTopic(item.id)}>{en?item.en:item.zh}</button>)}</nav>
  <label className="block">{t('指标','Indicator')}<select disabled={!ready} aria-label={t('指标','Indicator')} className="field-control mt-2" value={resolvedMetricKey} onChange={e=>{const m=metrics.find(m=>m.key===e.target.value);setMetricKey(e.target.value);if(m&&m.frequency!==frequency){setFrequency(m.frequency);setFrom('');setTo('');}setPeriod('');setPage(0);}}>{!options.some(m=>m.key===resolvedMetricKey)?<option value={resolvedMetricKey}>{metric ? t('当前选择（筛选范围外）','Current selection (outside filter)')+' · '+title : metricKey||t('请选择指标','Choose an indicator')}</option>:null}{options.map(m=><option key={m.key} value={m.key}>{en?m.en:m.zh} · {frequencyLabel(m.frequency)} · {m.source==='sors'?'SORS':m.source==='macro'?t('金融／货币','Monetary / financial'):t('经济观测','Economic observation')}</option>)}</select></label>
  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
   <p>{options.length} {t('个匹配指标','matching indicators')}</p>
   {hasFilter ? <button type="button" data-reset-indicator-filter className="underline text-[var(--ink)]" onClick={()=>{setSearch('');setTopic('all');}}>{t('重置搜索与主题','Reset search & topic')}</button> : null}
  </div>
  {options.length===0 ? <p className="mt-2 rounded border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--ink)]" role="status" data-empty-indicator-search>{t('当前关键词或主题下没有匹配指标（非国家数据缺失）。可点击“重置搜索与主题”恢复全部指标列表。','No indicators match this search or topic filter (this is a filter result, not missing national observations). Use “Reset search & topic” to restore all indicators.')}</p> : null}
  </div>
  {metric?.key === 'annual:fdi_inflow' && <p className="mt-2 text-sm text-[var(--muted)]">{liabilityDefinition[locale]}</p>}
  {discovery?activeSummary:null}
  <div id="comparison-filters" className={filterClass}>
  <fieldset className="my-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"><legend className="mb-2 font-semibold">{t('选择国家（比较需 2–10 国）','Choose countries (2–10 for comparison)')} · {selected.length}/10</legend>{countries.map(c=><label key={c.slug} className="text-sm"><input type="checkbox" disabled={!ready} checked={selected.includes(c.slug)} onChange={()=>{setSelected(ids=>ids.includes(c.slug)?ids.filter(id=>id!==c.slug):[...ids,c.slug]);setInvalid(false);setPeriod('');setPage(0);}}/> {name(c.slug)}</label>)}</fieldset>
  <div className="mb-4 flex flex-wrap gap-3 text-sm">
   <button type="button" className="underline" disabled={!ready||selected.length===countries.length} onClick={()=>chooseCountries(countries.map(c=>c.slug))}>{t('选择全部国家','Select all countries')}</button>
   <button type="button" className="underline" disabled={!ready||!selected.length} onClick={()=>chooseCountries([])}>{t('清除国家选择','Clear country selection')}</button>
  </div>
  {!selected.length?<p role="status">{t('请选择国家。不会自动添加其他国家或指定基准国。','Select countries. No additional country or reference country is selected automatically.')}</p>:null}
  {invalid?<p role="alert">{t('链接含重复或不支持的国家，请核对选择。','The link contains duplicate or unsupported countries; review the selection.')}</p>:null}
  <div className="grid gap-3 sm:grid-cols-3"><label>{t('起始时期','From period')}<input disabled={!ready} className="field-control mt-2" placeholder={periodPlaceholder} aria-label={t('起始时期','From period')} value={from} onChange={e=>setFrom(e.target.value)}/></label><label>{t('结束时期','To period')}<input disabled={!ready} className="field-control mt-2" placeholder={periodPlaceholder} aria-label={t('结束时期','To period')} value={to} onChange={e=>setTo(e.target.value)}/></label><label>{t('比较口径','Comparison frame')}<select disabled={!ready} aria-label={t('比较口径','Comparison frame')} className="field-control mt-2" value={mode} onChange={e=>{setMode(e.target.value);setPeriod('');}}><option value="harmonized">{t('同口径、共同实际时期','Harmonized, actual common periods')}</option><option value="side_by_side">{t('描述性并列（不推定可比）','Descriptive side-by-side (no comparability assumed)')}</option></select></label></div>
  {(availablePeriods.length>0 || hasPeriodFilter) && <div className="my-3 flex flex-wrap items-center gap-3 text-sm" role="group" aria-label={t('历史时期快捷选择','Historical period shortcuts')}>
   {availablePeriods.length>0 ? <>
    <span>{availablePeriods[0]} – {availablePeriods.at(-1)}</span>
    <button type="button" className="research-tab" onClick={()=>applyWindow()}>{t('全部可用时期','All available periods')}</button>
    {[5,10,20].filter(n=>Number(availablePeriods.at(-1)!.slice(0,4))-Number(availablePeriods[0].slice(0,4))+1>n).map(n=><button key={n} type="button" className="research-tab" onClick={()=>applyWindow(n)}>{t('最近 '+n+' 个日历年','Last '+n+' calendar years')}</button>)}
   </> : null}
   {hasPeriodFilter ? <button type="button" data-clear-period-filter className="underline text-xs" onClick={clearPeriodFilters}>{t('清除时期筛选','Clear period')}</button> : null}
  </div>}
  </div>
  {yearTransfer?<p className="mt-2 text-xs">{t('旧年度筛选已明确转换为该年的首月／末月边界（季度则为第一／第四季）；仅显示实际已发布观测。','Legacy year filters are converted to first/last calendar-month boundaries (first/fourth quarter for quarterly data); only actual published observations are shown.')}</p>:null}
  {!definitionValid?<p role="alert">{t('指标或频率不受支持，请明确选择已登记指标。','Unsupported indicator or frequency; explicitly select a registered metric.')}</p>:null}
  {!rangeValid?<p role="alert">{t('请输入与所选频率一致且顺序有效的时期。','Enter valid ordered periods matching the selected frequency.')}</p>:null}
  {sourcesPending?<p className="mt-2 text-sm" role="status" data-comparison-loading>{t('正在读取历史和来源；读取完成前暂不导出或收藏，以免只保存临时部分记录。','Loading history and sources. Exports and collection wait for loading to finish to avoid saving a temporary partial view.')}</p>:null}
  {loadFailures.length?<p className="mt-2 text-sm" role="status" data-load-failures={loadFailures.join(',')}>{t('部分来源读取失败，已加载观测仍可查看；不据此判断官方无数据。','Some sources could not be loaded; loaded observations remain viewable. This is not evidence of official absence.')}{needsMacro&&(macroStatus==='failed'||macroStatus==='partial') ? <> <button type="button" data-retry-macro-load className="underline text-[var(--ink)]" onClick={()=>setMacroRetry(n=>n+1)}>{t('重试读取','Retry loading')}</button></> : <> <button type="button" className="underline" onClick={()=>location.reload()}>{t('重新读取','Reload sources')}</button></>}</p>:null}
  {!inventory?<p className="mt-2 text-sm">{t('覆盖证据未就绪；不放开历史比较资格。','Coverage evidence is not ready; historical eligibility is not inferred.')}</p>:null}
  <div className="mt-4 grid gap-3 sm:grid-cols-2"><label>{t('比较展示','Visualization')}<select disabled={!ready} aria-label={t('比较展示','Visualization')} className="field-control mt-2" value={view} onChange={e=>setView(e.target.value)}><option value="line">{t('历史折线','Historical lines')}</option><option value="bar">{t('单期条形','Single-period bars')}</option><option value="table">{t('精确数值表','Exact-value table')}</option></select></label><label>{t('参照时期','Reference period')}<select disabled={!ready} aria-label={t('参照时期','Reference period')} className="field-control mt-2" value={period} onChange={e=>setPeriod(e.target.value)}><option value="">{t('最新合格时期','Latest eligible period')} · {latest||'—'}</option>{period&&!referenceInScope?<option value={period}>{period} · {t('无合格观测','No eligible observation')}</option>:null}{[...referenceOptions].reverse().map(p=><option key={p} value={p}>{p}</option>)}</select></label></div>
  {selected.length>=2&&<div className="mt-3 space-y-1 text-sm">
   <p data-common-periods>
    {t('实际共同合格时期','Actual common eligible periods')} · <strong>{common.length?`${common.length} · ${compactPeriods(common)}`:'—'}</strong>
   </p>
   {exportReady&&exclusionItems.length>0?<div data-comparison-exclusions className="text-xs leading-5 text-[var(--muted)]">
    <p>{t('以下时期未纳入同口径比较，缺失处不补值。','These periods are excluded from harmonized comparisons. Gaps remain unfilled.')}</p>
    {exclusionItems.slice(0,2)}
    {exclusionItems.length>2?<details><summary className="cursor-pointer underline">{t('查看其余排除原因','Show remaining exclusions')}</summary>{exclusionItems.slice(2)}</details>:null}
   </div>:null}
  </div>}
  {rows.some(r=>r.layer==='shared published series')?<p className="mt-2 text-sm" role="note">{t('共享来源序列适用于多个国家，不是相互独立的国家观测；不能据此推导国家差异或独立样本量。','A shared source series applies to several countries. These are not independent national observations and do not establish national differences or an independent sample size.')}</p>:null}
  {comparisonMode==='side_by_side'?<p className="mt-2 text-sm" role="status">{t('描述性并列不代表统计可比；不同单位、定义或金融工具分别展示，不计算统一差值或排名。','Side-by-side observations are not necessarily statistically comparable. Different units, definitions or instruments remain separate; no combined difference or ranking is calculated.')}</p>:exportReady&&selected.length>=2&&!common.length?<p role="status">{t('没有满足共同口径的实际时期；可明确切换为描述性并列查看原始观测。','No actual common period passes the comparison frame. Explicitly choose descriptive side-by-side to inspect original observations.')}</p>:null}
  <div id="comparison-result" tabIndex={-1} className="min-w-0">
  {view==='line'&&usable.length?(comparisonMode==='harmonized'&&units.length===1?chart(selected,units[0]):<div className="mt-4 grid gap-5 lg:grid-cols-2">{selected.map(id=>{const countryUnits=[...new Set(usable.filter(p=>p.country===id&&p.value!==null).map(p=>p.unit))];return countryUnits.length?<div className="min-w-0" key={id}>{countryUnits.map(unit=><div key={unit}>{chart([id],unit)}</div>)}</div>:<p key={id}>{name(id)} · {t('缺少已发布观测','No published observation')}</p>;})}</div>):null}
  {view==='bar'&&comparisonMode==='harmonized'?<div className="mt-4 space-y-3" role="figure" aria-label={`${title} · ${reference}`}><p className="font-semibold">{title} · {reference||'—'}</p>{selected.map(id=>{const p=referenceRows.get(id),same=usable.filter(r=>r.period===reference&&r.unit===p?.unit),max=Math.max(1,...same.map(r=>Math.abs(r.value??0)));return <div key={id}><span>{name(id)} · {formatValue(p?.value)} {labelUnit(p?.unit??'')}</span><div className="mt-1 relative h-3 rounded bg-[var(--surface-muted)]"><span className="absolute inset-y-0 left-1/2 border-l border-[var(--muted)]"/><div className="absolute h-3 rounded" style={{left:`${(p?.value??0)<0?50-50*Math.abs(p?.value??0)/max:50}%`,width:`${50*Math.abs(p?.value??0)/max}%`,background:colors(id)}} aria-hidden/></div><p className="text-xs">{p?`${p.value!<0?'− ':''}${p.definition}`:t('缺失／不符合比较口径','Missing / outside comparison frame')}</p></div>;})}</div>:null}
  {view==='bar'&&comparisonMode!=='harmonized'?<p className="mt-3">{t('条形比较需要同口径；当前数值仅在下表并列，不共享数值尺度。','Bars require a harmonized frame; values are listed below without a shared scale.')}</p>:null}
  <ScrollableTableRegion className="mt-4" label={t('所选时期摘要（可滚动）','Selected-period summary (scrollable)')}><table className="research-data-table min-w-[600px] w-full text-left text-sm"><caption>{title} · {reference||'—'}</caption><thead><tr>{[t('国家','Country'),t('时期','Period'),t('数值','Value'),t('单位','Unit'),t('来源／缺失原因','Source / missing reason')].map(h=><th scope="col" key={h} className="p-2">{h}</th>)}</tr></thead><tbody>{selected.map(id=>{const actual=rows.find(p=>p.country===id&&p.period===reference),p=referenceRows.get(id);return <tr key={id}><th scope="row" className="p-2">{name(id)}</th><td>{reference||'—'}</td><td data-comparison-value>{formatValue(p?.value)}</td><td>{labelUnit(p?.unit??actual?.unit??'')}</td><td>{actual?<><a href={actual.url} className="underline">{actual.source}</a>{!p||actual.value===null?<span className="block text-xs">{actual.status==='pending'?t('待发布／待接入；不补值','Pending publication / connection; no filled value'):actual.value===null?t('来源数值缺失','Missing source value'):t('已有描述性观测，但不符合当前比较口径','Descriptive observation exists, outside this comparison frame')}</span>:null}</>:!reference?t('无可用参照时期','No available reference period'):t('该时期没有观测记录；不替换频率或指标','No observation record at this period; no frequency or indicator substitution')}</td></tr>;})}</tbody></table></ScrollableTableRegion>
  </div>
  <div id="comparison-download" tabIndex={-1} className="mt-4">
   <div className="flex flex-wrap items-start gap-3 text-sm">
    <div>
     <button type="button" className="cta-dark rounded px-3 py-2" disabled={!exportReady||!snapshotRows.length}
      aria-describedby="comparison-result-scope" onClick={()=>download('result')}>{t('导出实际观测（CSV）','Export actual observations (CSV)')}</button>
     <p id="comparison-result-scope" className="mt-1 text-xs text-[var(--muted)]">{resultScope} · {rowCount(snapshotRows.length)}</p>
    </div>
    {rows.length>snapshotRows.length&&<div>
     <button type="button" className="research-tab" disabled={!exportReady} aria-describedby="comparison-history-scope"
      onClick={()=>download('history')}>{t('导出所选范围全部明细（CSV）','Export all records in range (CSV)')}</button>
     <p id="comparison-history-scope" className="mt-1 text-xs text-[var(--muted)]">{rowCount(rows.length)} · {t('保留缺失与可比标记','Includes missing values and comparability flags')}</p>
    </div>}
   </div>
   <div className="mt-3 flex flex-wrap gap-3"><button type="button" className="research-tab" onClick={async()=>{try{await navigator.clipboard.writeText(currentUrl().href);setMessage(t('研究链接已复制','Research link copied'));}catch{setMessage(currentUrl().href);}}}>{t('复制研究链接','Copy research link')}</button><ResearchSnapshotExport create={snapshot} disabled={!exportReady||!snapshotRows.length||!definitionValid||!rangeValid} notebook={false}/><NotebookCollect disabled={!exportReady||!rows.length} create={()=>({type:'country_comparison',title:`${title} · ${selected.map(name).join(' / ')}`,url:new URL(currentUrl().pathname+currentUrl().search,PLATFORM_BASE_URL).href,countries:selected,periods:from&&to?[from,to]:periods.length?[periods[0],periods.at(-1)!]:[],canonical_ids:rows.slice(0,100).map(r=>r.id),sources:[...new Map(rows.map(r=>[r.url,{institution:r.source,dataset:r.definition,url:r.url,layer:r.layer,original_unit:r.unit}])).values()].slice(0,100),layer:'descriptive_comparison',warnings:['Configuration, not a frozen dataset or a causal conclusion. Missing observations are not filled.'],metadata:{filters:{countries:selected,indicator:metricKey,frequency,from,to,mode},row_count:rows.length,entersModel:false}})}/><span role="status">{message}</span></div>
  </div>
  <details ref={recordsRef} id="comparison-records" tabIndex={-1} data-comparison-records className="mt-4" open={view==='table'}><summary className="cursor-pointer font-semibold">{t('检索所有时期与详细记录','Search all periods and detailed records')} · {rows.length}</summary>
   <p className="mt-2 text-sm text-[var(--muted)]" data-detail-scope>{t('检索只筛选下表，不改变下载和快照的范围。','Search filters only this table. Downloads and snapshots keep their scope.')}</p>
   <label className="mt-3 block">{t('搜索国家、时期、数值或来源','Search country, period, value or source')}<input className="field-control mt-2" type="search" value={recordSearch} onChange={e=>{setRecordSearch(e.target.value);setPage(0);}}/></label>
   {recordSearch&&<p role="status" className="mt-2 text-sm">{t('匹配明细','Matching records')} · {filtered.length} / {rows.length}</p>}
   <ScrollableTableRegion className="mt-3" label={t('详细观测记录（可滚动）','Detailed observations (scrollable)')}><table className="research-data-table min-w-[800px] w-full text-left text-sm"><thead><tr>{['Country','Period','Value','Unit','Definition','Source'].map(h=><th scope="col" className="p-2" key={h}>{t(({Country:'国家',Period:'时期',Value:'数值',Unit:'单位',Definition:'定义',Source:'来源'} as Record<string,string>)[h],h)}</th>)}</tr></thead><tbody>{filtered.slice(safePage*25,safePage*25+25).map(p=><tr key={`${p.country}:${p.id}`}><th scope="row" className="p-2">{name(p.country)}</th><td>{p.period}
    {selected.length>1&&<span className="block text-xs text-[var(--muted)]" data-record-eligible={selection.comparable(p)}>
     {p.value===null?t('缺失','Missing'):selection.comparable(p)?t('共同可比','Comparable'):t('仅描述','Descriptive only')}
    </span>}
   </td><td>{p.value===null?'—':p.value.toLocaleString(en?'en':'zh-CN',{maximumFractionDigits:20})}</td><td>{labelUnit(p.unit)}</td><td>{p.definition}<span className="block text-xs">{p.status} · {p.warning}</span></td><td><a className="underline" href={p.url}>{p.source}</a></td></tr>)}</tbody></table></ScrollableTableRegion><div className="mt-3 flex items-center gap-3"><button type="button" className="research-tab" disabled={!safePage} onClick={()=>setPage(safePage-1)}>{t('上一页','Previous')}</button><span>{safePage+1}/{pageCount} · {filtered.length}</span><button type="button" className="research-tab" disabled={safePage+1>=pageCount} onClick={()=>setPage(safePage+1)}>{t('下一页','Next')}</button></div></details>
  {discovery && metric?.source==='annual' && rangeValid && selected.length>0 && ['real_gdp_growth','gdp_per_capita_eur','current_account_gdp','fdi_inflow'].includes(metric.id) ? <AnnualReferenceDetails indicator={metric.id} countries={selected.map(slug=>({slug,label:name(slug)}))} from={from} to={to} en={en}/> : null}
  {selected.length?<details className="mt-4"><summary className="cursor-pointer font-semibold">{t('历史覆盖与排除说明','Historical coverage and exclusions')}</summary>{selected.map(id=>{
    const countryRows=rows.filter(r=>r.country===id);
    const actual=countryRows.filter(r=>r.value!==null && Number.isFinite(r.value) && r.status!=='pending');
    const periods=[...new Set(actual.map(r=>r.period))].sort();
    const missing=frequency==='annual' && periods.length ? Array.from({length:Number(periods.at(-1))-Number(periods[0])+1},(_,i)=>String(Number(periods[0])+i)).filter(y=>!periods.includes(y)) : [];
    const pending=countryRows.filter(r=>r.status==='pending').map(r=>r.period);
    return <section key={id} data-country-coverage={id} className="my-3">
      <h3 className="font-semibold">{name(id)}</h3>
      <p>{t('所选范围内已读取的实际时期','Observed periods loaded within selection')}: {periods.length} · {compactPeriods(periods)}</p>
      {!!missing.length && <p>{t('范围内未读到数值的年份','Years without a loaded value inside the observed span')}: {compactPeriods(missing)}</p>}
      {!!pending.length && <p>{t('待核实或待发布','Pending verification or publication')}: {compactPeriods(pending)}</p>}
      {metric && metric.source!=='sors' && <HistoricalCoverage inventory={inventory} error={coverageError} country={id} indicator={metric.id} frequency={frequency} periods={periods}/>}
      {metric?.source==='sors' && <p>{t('当前序列的来源、状态及定义见详细观测记录。','See detailed observations for the source, status and definition of this series.')}</p>}
    </section>;
  })}</details>:null}
  {frequency==='monthly'&&selected.length>=2?<MonthlyEventContext selected={selected} countries={countries} from={from||periods[0]||''} to={to||periods.at(-1)||''} enabled={rangeValid&&definitionValid&&selected.length>=2&&selected.length<=10}/>:null}
  <a className="mt-2 inline-block text-xs underline" href={en?'/en/methodology/#citation':'/methodology/#citation'}>{t('技术说明与研究导出','Technical documentation and research exports')}</a>
 </section>;
}
