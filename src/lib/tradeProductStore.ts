// One immutable Comext vintage. The source responses and the larger staged store are offline evidence.
export type TradeClass = 'hs2' | 'hs46' | 'cpa' | 'bec4';
export type TradeFlow = 'exports' | 'imports';
export type TradeIndicator = 'VALUE_EUR' | 'QUANTITY_KG';
export interface TradeCell {
  id: string; query: string; reporter: string; partner: string; product: string;
  flow: TradeFlow; indicator: TradeIndicator; year: number; value: number;
}
export interface TradeSource {
  dataset: string; datasetUrl: string; url: string; retrieved: string; updated: string; sha256: string;
}
export interface TradeAttribution {
  publisher: string; terms_url: string; disclosure: { en: string; 'zh-CN': string };
}
export interface TradeStore {
  readonly reporters: Readonly<Record<string, string>>;
  readonly years: readonly number[];
  readonly attribution: TradeAttribution;
  readonly timings: { bytes: number; parseMs: number; indexMs: number };
}
export const tradeStoreHash = 'f53285707e7b6386027952285e840c9d1df4fafc68f3d9ddf65af1a350d096c6';
export const tradeAttributionHash = 'f945b0725dc63b94701d4e6aa44a3a51df0d91ce14bf440dd025ea18ed837227';
const records = 681686;
const byteLength = 21909713;
const reporters: Readonly<Record<string, string>> = Object.freeze({
  AT:'austria', CZ:'czechia', DE:'germany', HR:'croatia', HU:'hungary', PL:'poland',
  RO:'romania', SI:'slovenia', SK:'slovakia', XS:'serbia',
});
const reporterBySlug = new Map(Object.entries(reporters).map(([code, slug]) => [slug, code]));
export function tradeReporter(country: string): string | undefined {
  if (country === 'RS') return 'XS';
  return Object.hasOwn(reporters, country) ? country : reporterBySlug.get(country);
}
// EU27 reference membership is fixed, including for observations before accession.
export const tradeEU27 = 'AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' ');
export const tradeAggregates = ['WORLD', 'INT_EU27_2020', 'EXT_EU27_2020'];
export const tradeFocus = new Set('TOTAL 27 30 39 40 72 84 85 87 90 94'.split(' '));
const strategicPartners = new Set([...tradeAggregates, 'DE', 'CN', 'US', 'KR', 'JP']);
const cpaPartners = new Set([...tradeAggregates, 'DE', 'CN', 'US']);
const strategicGroupOne = new Set(['DE', 'AT', 'PL', 'CZ', 'SK']);
const axes = ['query_id','reporter','partner','product','flow','indicator','period'] as const;
type Axis = typeof axes[number];
type Positions = Record<Axis, Map<string, number>>;
const columns = [...axes,'value','source_flag'];
const years = Array.from({length:24}, (_,i) => 2002+i);
function invalid(reason: string): never { throw new Error('Invalid admitted Comext data: '+reason); }
function record(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}
function strings(x: unknown): x is string[] {
  return Array.isArray(x) && x.length > 0 && x.every(v => typeof v === 'string' && v.length > 0);
}
function sameMembers(actual: readonly string[], expected: readonly string[]): boolean {
  return actual.length === expected.length && new Set(actual).size === actual.length && expected.every(k => actual.includes(k));
}
function family(query: string): TradeClass {
  if (query.startsWith('strategic_')) return 'hs46';
  if (query === 'bec4_enduse') return 'bec4';
  if (query === 'cpa_structure') return 'cpa';
  return 'hs2';
}
interface Slice {
  source: TradeSource;
  reporters: Set<string>; partners: Set<string>; products: Set<string>; flows: Set<string>; indicators: Set<string>;
}
interface TradeIndex {
  positions: Positions; lengths: number[];
  keys: Uint32Array; values: Float64Array;
  slices: Map<string,Slice>; products: Record<TradeClass, string[]>;
}
const indices = new WeakMap<TradeStore, TradeIndex>();
function getIndex(store: TradeStore) {
  return indices.get(store) ?? invalid('unknown store');
}

function readMetadata(doc: Record<string,unknown>, manifest: unknown, attribution: unknown) {
  if (!record(manifest) || manifest.schema_version !== 'atlas-trade-manifest-v1' ||
      manifest.first_run !== 'eurostat-comext-products-20261201' || !record(manifest.normalized_store) ||
      manifest.normalized_store.sha256 !== tradeStoreHash || manifest.normalized_store.bytes !== byteLength ||
      manifest.normalized_store.records !== records || !Array.isArray(manifest.sources) ||
      !record(manifest.structures) || !record(manifest.disclosure) ||
      !record(attribution) || attribution.schema_version !== 'atlas-trade-attribution-v1' ||
      attribution.admitted_run !== manifest.first_run || attribution.publisher !== 'Eurostat' ||
      attribution.terms_url !== 'https://ec.europa.eu/eurostat/help/copyright-notice' ||
      !record(attribution.describes) || attribution.describes.sha256 !== tradeStoreHash ||
      attribution.describes.bytes !== byteLength || attribution.describes.records !== records ||
      !record(attribution.disclosure) || typeof attribution.disclosure.en !== 'string' ||
      typeof attribution.disclosure['zh-CN'] !== 'string' || attribution.disclosure.en !== manifest.disclosure.en ||
      attribution.disclosure['zh-CN'] !== manifest.disclosure['zh-CN'] || !Array.isArray(attribution.extracts) ||
      !record(doc.queries)) invalid('manifest or attribution');

  const required = [...Object.keys(reporters).map(r=>'hs2_bilateral_'+r), 'hs2_eu27_reference', 'cpa_structure', 'bec4_enduse',
    'strategic_exports_1','strategic_exports_2','strategic_imports_1','strategic_imports_2'];
  if (!sameMembers(Object.keys(doc.queries), required) || manifest.sources.length !== required.length ||
    attribution.extracts.length !== required.length) invalid('query inventory');
  const slices = new Map<string,Slice>();
  for (const q of required) {
    const m = doc.queries[q];
    const dataset = q === 'cpa_structure' ? 'DS-059366' : q === 'bec4_enduse' ? 'DS-059328' : 'DS-059341';
    const name = dataset+':'+q;
    const cls = family(q);
    const layer = cls==='bec4'?'comext_bec4':cls==='cpa'?'comext_cpa':'comext_hs';
    const classification = cls==='bec4'?'BEC Rev. 4 (BEC-IND)':cls==='cpa'?'CPA 2.2':'HS2-4-6 (CN-based, year-specific)';
    const structure=manifest.structures[dataset];
    const source = manifest.sources.find(s => record(s) && s.dataset === name);
    const extract = attribution.extracts.find(s => record(s) && s.extract === name);
    if (!record(m) || !record(source) || !record(extract) || !record(structure) || typeof structure.url!=='string' ||
        !structure.url.startsWith('https://ec.europa.eu/eurostat/api/comext/dissemination/sdmx/2.1/dataflow/ESTAT/'+dataset+'/latest?') ||
        m.dataset !== dataset ||
        m.layer !== layer || m.classification !== classification ||
        typeof m.url !== 'string' || m.url !== source.url || m.url !== extract.url ||
        typeof m.retrieved_at !== 'string' || m.retrieved_at !== source.retrieved_at || m.retrieved_at !== extract.retrieved_at ||
        typeof m.update_data !== 'string' || m.update_data !== extract.dataset_updated_at || m.update_data !== source.dataset_updated_at ||
        !Number.isFinite(Date.parse(m.retrieved_at)) || !Number.isFinite(Date.parse(m.update_data.replace(/([+-]\d{2})(\d{2})$/,'$1:$2'))) ||
        typeof m.raw_sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(m.raw_sha256) || m.raw_sha256 !== source.sha256 ||
        m.rights_decision !== 'rights-eurostat-comext-2026-12-01') invalid('query evidence '+q);
    const u = new URL(m.url);
    if (u.origin !== 'https://ec.europa.eu' || u.pathname !== '/eurostat/api/comext/dissemination/statistics/1.0/data/'+dataset ||
        u.searchParams.get('freq') !== 'A') invalid('source URL');
    const p = u.searchParams;
    const products = new Set(p.getAll('product'));
    // BEC was obtained without a product filter. The admitted Rev.4 classification and observed cells determine availability.
    if (q === 'bec4_enduse') for (const c of '111 112 121 122 210 220 310 321 322 410 420 510 521 522 530 610 620 630 700 TOTAL XXX'.split(' ')) products.add(c);
    slices.set(q, {
      source:{dataset, datasetUrl:structure.url,
        url:m.url, retrieved:m.retrieved_at, updated:m.update_data, sha256:m.raw_sha256},
      reporters:new Set(p.getAll('reporter')),partners:new Set(p.getAll('partner')),products,
      flows:new Set(p.getAll('flow').map(f=> f === '1' ? 'imports' : f === '2' ? 'exports' : invalid('flow'))),
      indicators:new Set(p.getAll('indicators')),
    });
  }
  return {slices,attribution:attribution as unknown as TradeAttribution};
}
function admitted(classification: TradeClass, product: string, partner: string, indicator: string): boolean {
  if (indicator === 'QUANTITY_KG') return classification === 'hs46' && partner === 'WORLD';
  if (indicator !== 'VALUE_EUR') return false;
  if (tradeAggregates.includes(partner)) return true;
  if (classification === 'hs46') return strategicPartners.has(partner);
  if (classification === 'cpa') return cpaPartners.has(partner) && (/^\d\d$/.test(product) || product === 'TOTAL');
  return classification !== 'hs2' || tradeFocus.has(product);
}
export function tradeMinYear(classification: TradeClass, product: string): number {
  if (classification === 'hs46' && product === '850760') return 2012;
  if (classification === 'hs46' && product === '870380') return 2017;
  return 2002;
}
// Mixed-radix identity over seven source axes; zero is reserved for an empty hash-table slot.
// The 681,686 rows do not survive parsing as objects or strings.
function slot(keys: Uint32Array, key: number): number {
  let bits = Math.imul(key ^ (key >>> 16), 0x45d9f3b);
  bits = Math.imul(bits ^ (bits >>> 16), 0x45d9f3b);
  const mask = keys.length - 1;
  let pos = (bits ^ (bits >>> 16)) & mask;
  while (keys[pos] !== 0 && keys[pos] !== key) pos = (pos+1) & mask;
  return pos;
}
export function decodeTradeProducts(doc: unknown, manifest: unknown, attribution: unknown): TradeStore {
  const started = performance.now();
  if (!record(doc) || doc.schema_version !== 'atlas-trade-structure-store-v1' ||
      doc.data_type !== 'merchandise_trade_by_product' || doc.descriptive_only !== true ||
      doc.status !== 'candidate_not_admitted' || JSON.stringify(doc.columns) !== JSON.stringify(columns) ||
      !record(doc.reporters) || !sameMembers(Object.keys(doc.reporters),Object.keys(reporters)) ||
      Object.entries(doc.reporters).some(([k,v])=>reporters[k]!==v) ||
      !record(doc.dictionaries) || !sameMembers(Object.keys(doc.dictionaries),[...axes,'source_flag']) ||
      !Array.isArray(doc.rows) || doc.record_count !== records || doc.rows.length !== records) invalid('header');
  const {slices,attribution:approved} = readMetadata(doc,manifest,attribution);
  const dictionaries = {} as Record<Axis,string[]>;
  const positions = {} as Positions;
  for (const axis of axes) {
    const d = doc.dictionaries[axis];
    if (!strings(d) || d.length > 1024 || new Set(d).size !== d.length) invalid('dictionary '+axis);
    dictionaries[axis] = d;
    positions[axis] = new Map(d.map((v,i)=>[v,i]));
  }
  const d = dictionaries;
  if (!sameMembers(d.query_id,[...slices.keys()]) || !sameMembers(d.reporter,[...tradeEU27,'XS']) ||
      !sameMembers(d.indicator,['VALUE_EUR','QUANTITY_KG']) || !sameMembers(d.flow,['exports','imports']) ||
      !sameMembers(d.period,years.map(String)) || JSON.stringify(doc.dictionaries.source_flag) !== '[null]') invalid('axis membership');
  const lengths = axes.map(a=>d[a].length);
  if (lengths.reduce((a,b)=>a*b,1) >= 0xffffffff) invalid('index dimensions');

  const productsByClass: Record<TradeClass, Set<string>> = {hs2:new Set(), hs46:new Set(), cpa:new Set(), bec4:new Set()};
  // Validate source and admission membership by numeric axis indices, without making row objects.
  const allowed = d.query_id.map(q=>{
    const s = slices.get(q)!;
    const cls = family(q);
    const members = (axis: Axis, codes: Set<string>) => d[axis].map(c=>codes.has(c));
    return { cls,reporters:d.reporter.map(r=>s.reporters.has(r) && !(cls==='bec4' && r==='XS')),
      partners:members('partner',s.partners),codes:members('product',s.products),flows:members('flow',s.flows),
      indicators:members('indicator',s.indicators), productSeen:new Set<string>(),
      scope:d.partner.map(p=>d.product.map(c=>d.indicator.map(i=>admitted(cls,c,p,i)))) };
  });
  const minYears = d.product.map(p=>tradeMinYear('hs46',p));
  const periods = d.period.map(Number);
  const size = 2 ** Math.ceil(Math.log2(records / 0.7));
  const keys = new Uint32Array(size), values = new Float64Array(size);
  const used = axes.map((_,i)=>new Uint8Array(lengths[i]));
  for (const row of doc.rows) {
    if (!Array.isArray(row) || row.length !== columns.length || !Number.isSafeInteger(row[7]) || row[7] < 0 || row[8] !== 0) invalid('cell value');
    let key = 0;
    for (let j=0;j<axes.length;j++) {
      const k = row[j];
      if (!Number.isInteger(k) || k < 0 || k >= lengths[j]) invalid('row dictionary index');
      used[j][k] = 1;
      key = key * lengths[j] + k;
    }
    const [q,r,p,c,f,i,y] = row;
    const a=allowed[q];
    if (!a.reporters[r] || !a.partners[p] || !a.codes[c] || !a.flows[f] || !a.indicators[i] ||
        !a.scope[p][c][i] || (a.cls === 'hs46' && periods[y] < minYears[c])) invalid('cell outside the approved slice');
    key++;
    const pos = slot(keys,key);
    if (keys[pos] !== 0) invalid('duplicate identity');
    keys[pos] = key; values[pos] = row[7]; a.productSeen.add(d.product[c]);
  }
  if (used.some(axis=>axis.includes(0))) invalid('unused dictionary code');
  for (const a of allowed) for (const p of a.productSeen) productsByClass[a.cls].add(p);
  // Keep the approved named codes selectable even in periods with no observations.
  for (const [q,s] of slices) if (family(q) !== 'bec4') for (const p of s.products) productsByClass[family(q)].add(p);
  const products = Object.fromEntries(Object.entries(productsByClass).map(([k,v])=>[k,[...v].sort()])) as Record<TradeClass,string[]>;
  const timings = {bytes:byteLength,parseMs:0,indexMs:performance.now()-started};
  if (typeof window !== 'undefined') performance.measure('atlas-comext-index',{start:started,duration:timings.indexMs});
  const store: TradeStore = {reporters,years,attribution:approved,timings};
  indices.set(store,{positions,lengths,keys,values,slices,products});
  return store;
}

export function tradeProducts(store:TradeStore, cls:TradeClass): string[] {
  const all = getIndex(store).products;
  return Object.hasOwn(all,cls) ? all[cls].slice() : [];
}
export function tradePartners(store:TradeStore, cls:TradeClass, product:string): string[] {
  if (!tradeProducts(store,cls).includes(product)) return [];
  const selected = new Set<string>();
  for (const [q,s] of getIndex(store).slices) {
    if (q === 'hs2_eu27_reference' || family(q)!==cls || !s.products.has(product)) continue;
    for (const partner of s.partners) if (admitted(cls,product,partner,'VALUE_EUR')) selected.add(partner);
  }
  return [...selected].sort();
}
export function tradeSource(store:TradeStore, query:string) {
  return getIndex(store).slices.get(query)?.source ?? invalid('unknown source query');
}
export function tradeQuery(cls:TradeClass, reporter:string, flow:TradeFlow): string {
  if (cls==='hs2') return 'hs2_bilateral_'+reporter;
  if (cls==='hs46') return 'strategic_'+flow+'_'+(strategicGroupOne.has(reporter)?1:2);
  return cls==='cpa'?'cpa_structure':'bec4_enduse';
}
export function tradeSliceIncludes(store:TradeStore, query:string, reporter:string, partner:string, product:string, flow:TradeFlow, indicator:TradeIndicator):boolean {
  const s = getIndex(store).slices.get(query);
  return Boolean(s && s.reporters.has(reporter) && s.partners.has(partner) && s.products.has(product) &&
    s.flows.has(flow) && s.indicators.has(indicator) && admitted(family(query),product,partner,indicator) &&
    !(query==='bec4_enduse' && reporter==='XS'));
}
export function tradeCell(store:TradeStore, query:string, reporter:string, partner:string, product:string, flow:TradeFlow, indicator:TradeIndicator, year:number):TradeCell|null {
  const idx = getIndex(store);
  const codes = [query,reporter,partner,product,flow,indicator,String(year)];
  let key = 0;
  for (let j=0;j<axes.length;j++) {
    const value = idx.positions[axes[j]].get(codes[j]);
    if (value === undefined) return null;
    key = key * idx.lengths[j] + value;
  }
  key++;
  const pos = slot(idx.keys,key);
  if (!idx.keys[pos]) return null;
  return { id:[query,reporter,partner,product,flow==='exports'?'2':'1',indicator,year].join(':'),
    query,reporter,partner,product,flow,indicator,year,value:idx.values[pos] };
}
let pending: Promise<TradeStore> | undefined;
async function checkedJson(path:string, expectedHash:string, size?:number) {
  const response = await fetch((process.env.NEXT_PUBLIC_BASE_PATH ?? '')+'/research-data/'+path);
  if (!response.ok) throw new Error('Comext download failed');
  const buffer = await response.arrayBuffer();
  if (size !== undefined && buffer.byteLength !== size) invalid('download length');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));
  if (Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('') !== expectedHash) invalid('download checksum');
  const start = performance.now();
  const data:unknown = JSON.parse(new TextDecoder().decode(buffer));
  const parseMs=performance.now()-start;
  if (size===byteLength && typeof window!=='undefined') performance.measure('atlas-comext-parse',{start,duration:parseMs});
  return {data,parseMs};
}
export function loadTradeProducts():Promise<TradeStore> {
  if (!pending) pending = Promise.all([
    import('../data/trade/trade_manifest.json').then(m=>m.default),
    checkedJson('trade_product_observations.json',tradeStoreHash,byteLength),
    checkedJson('trade_product_attribution.json',tradeAttributionHash),
  ]).then(([manifest,doc,attribution])=>{
    const store = decodeTradeProducts(doc.data,manifest,attribution.data);
    store.timings.parseMs = doc.parseMs;
    return store;
  }).catch((error:unknown)=>{ pending=undefined; throw error; });
  return pending;
}
