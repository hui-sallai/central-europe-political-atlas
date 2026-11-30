// Published cells keep their exact query identity. The larger observations and their metadata
// are requested only when a researcher opens a FATS view.
export type FatsFramework = 'ifats_ebs' | 'ifats_fats';
export type FatsMeasure = 'enterprises' | 'employment' | 'value_added' | 'turnover';
export type FatsSelection = { framework: FatsFramework; industry: string; measure: FatsMeasure; controller?: string };
export type FatsEligibility = 'strict' | 'qualified_parent_only' | 'definition_or_population_mismatch' | 'population_unverified' | 'unavailable';
export interface FatsCell {
  id: string; query: string; geo: string; year: number; industry: string; variable: string;
  controller: string | null; value: number | null; flag: string; status: string;
}
export interface FatsTable {
  title: string; dataset_url: string; doi: string; doi_url: string; update_data: string;
  framework: { framework: string; population: string; classification: string };
  industries: Record<string, string>;
  indicators: Record<string, { label: string; concept: string; unit: string; use: string }>;
  controlling_economies: Record<string, { label: string; kind: string }>;
  source_flags: Record<string, string>;
}
interface FatsQuery {
  table: string; layer: string; url: string; retrieved_at: string; response_updated: string; sha256: string;
}
export interface FatsManifest {
  schema_version: string; normalized_store: { sha256: string; records: number };
  tables: Record<string, FatsTable>; queries: Record<string, FatsQuery>;
  disclosure: Record<string, string>; semantics: Record<string, string>;
}
export interface FatsStore {
  manifest: FatsManifest;
  countries: Readonly<Record<string, string>>;
}
export interface FatsObservation {
  selection: FatsSelection; country: string; year: number; table: string; query: string;
  numerator: FatsCell | null; denominator: FatsCell | null; share: number | null;
  sbs: FatsCell | null; populationWorld: FatsCell | null; population: string;
  eligibility: FatsEligibility; reason: string; breakBefore: boolean;
}
const countries: Record<string, string> = {AT:'austria', CZ:'czechia', DE:'germany', HR:'croatia', HU:'hungary',
  PL:'poland', RO:'romania', RS:'serbia', SI:'slovenia', SK:'slovakia'};
const geoBySlug = new Map(Object.entries(countries).map(([geo, slug]) => [slug, geo]));
const frames = {
  ifats_ebs: { table:'fats_activ', detail:'ctrl_detail', total:'B-S_X_O_S94', foreign:'WRL_REST', sbs:'sbs_ebs_totals',
    aggregates:['activ_aggregate'], controllers:['activ_controlling'], first:2021, last:2024,
    variables:{enterprises:'ENT_NR',employment:'EMP_NR',value_added:'AV_MEUR',turnover:'NETTUR_MEUR'} },
  ifats_fats: { table:'fats_g1a_08', detail:'g1b08_detail', total:'B-N_S95_X_K', foreign:'WRL_X_REP', sbs:'sbs_hist_totals',
    aggregates:['g1a08_totals_a','g1a08_totals_b'], controllers:['g1a08_controlling_a','g1a08_controlling_b'], first:2008,last:2020,
    variables:{enterprises:'V11110',employment:'V16110',value_added:'V12150',turnover:'V12110'} },
} as const;
const columns = ['query_id','geo','period','nace','indicator_code','c_ctrl','value','obs_flag','status'] as const;
type CodeColumn = Exclude<typeof columns[number], 'value'>;
const coded = columns.filter((c): c is CodeColumn => c !== 'value');
const axes = columns.slice(0, 6) as CodeColumn[];
type Dictionaries = Record<CodeColumn,(string | null)[]>;
type AxisMaps = Record<CodeColumn, Map<string | null,number>>;
interface Index {
  dictionaries: Dictionaries; positions: AxisMaps; offsets: Map<number,number>;
  values: Float64Array; flags: Uint16Array; statuses: Uint16Array;
  industries: Map<string, Set<string>>;
}
const indices = new WeakMap<FatsStore,Index>();
function invalid(): never { throw new Error('Invalid Eurostat FATS data'); }
function record(x: unknown): x is Record<string,unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x);
}
function statusFor(value: number | null, flag: string | null) {
  const f = (flag ?? '').toLowerCase();
  if (f.includes('c')) return value === null ? 'confidential' : invalid();
  if (value === null && !f) return invalid();
  if (value === null && f.includes('n')) return 'not_for_publication';
  if (f.includes('z')) return 'not_applicable';
  if (value === null) return 'unavailable_flagged';
  if (!f) return 'published';
  if (f.includes('p')) return 'provisional';
  if (f.includes('r')) return 'revised';
  if (f.includes('e') || f.includes('s')) return 'estimated';
  if (f.includes('u')) return 'low_reliability';
  if (f.includes('b')) return 'break_in_series';
  if (f.includes('d')) return 'definition_differs';
  return 'published_flagged';
}

export function decodeFatsResearch(doc: unknown, manifest: FatsManifest): FatsStore {
  if (!record(doc) || doc.schema_version !== 'atlas-fats-store-v1' || doc.descriptive_only !== true ||
      doc.status !== 'candidate_not_admitted' || manifest.schema_version !== 'atlas-fats-manifest-v1' ||
      !Array.isArray(doc.columns) || JSON.stringify(doc.columns) !== JSON.stringify(columns) ||
      !Array.isArray(doc.rows) || doc.rows.length !== doc.record_count || doc.record_count !== manifest.normalized_store.records ||
      !record(doc.dictionaries) || !record(doc.queries) || !record(doc.countries)) invalid();
  if (Object.keys(doc.dictionaries).length !== coded.length || Object.keys(doc.countries).length !== Object.keys(countries).length ||
      Object.keys(countries).some(c => (doc.countries as Record<string,unknown>)[c] !== countries[c])) invalid();
  const dictionaries = {} as Dictionaries;
  const positions = {} as AxisMaps;
  for (const c of coded) {
    const dict = doc.dictionaries[c];
    if (!Array.isArray(dict) || !dict.length || dict.length > 65535 ||
        dict.some(v => (typeof v !== 'string' || !v.length) && !(v === null && (c === 'obs_flag' || c === 'c_ctrl'))) ||
        new Set(dict).size !== dict.length) invalid();
    dictionaries[c] = dict;
    positions[c] = new Map(dict.map((v,i) => [v,i]));
  }
  if (!Number.isSafeInteger(axes.reduce((n,k) => n * dictionaries[k].length,1)) ||
      dictionaries.geo.some(g => g === null || !Object.hasOwn(countries,g)) ||
      dictionaries.period.some(y => !y || !/^20\d{2}$/.test(y) || +y < 2008 || +y > 2024)) invalid();
  const industries = new Map<string,Set<string>>();
  if (Object.keys(doc.queries).length !== dictionaries.query_id.length ||
      Object.keys(manifest.queries).length !== dictionaries.query_id.length) invalid();
  for (const q of dictionaries.query_id) {
    if (!q || !Object.hasOwn(manifest.queries,q)) invalid();
    const saved = doc.queries[q], source = manifest.queries[q];
    if (!record(saved) || !Object.hasOwn(manifest.tables,source.table) || saved.table !== source.table ||
        saved.raw_sha256 !== source.sha256 || saved.layer !== source.layer ||
        saved.retrieved_at !== source.retrieved_at || saved.url !== source.url) invalid();
    industries.set(q,new Set(new URL(source.url).searchParams.getAll('nace_r2')));
  }
  const size = doc.rows.length;
  const index: Index = { dictionaries, positions, offsets:new Map(), values:new Float64Array(size),
    flags:new Uint16Array(size), statuses:new Uint16Array(size), industries };
  for (let i = 0; i < size; i++) {
    const row = doc.rows[i];
    if (!Array.isArray(row) || row.length !== columns.length) invalid();
    let key = 0;
    for (let j = 0; j < row.length; j++) {
      const col = columns[j], v = row[j];
      if (col === 'value') {
        if (v !== null && (typeof v !== 'number' || !Number.isFinite(v))) invalid();
      } else {
        const width = dictionaries[col].length;
        if (!Number.isInteger(v) || v < 0 || v >= width) invalid();
        if (j < axes.length) key = key * width + v;
      }
    }
    if (statusFor(row[6],dictionaries.obs_flag[row[7]]) !== dictionaries.status[row[8]] || index.offsets.has(key)) invalid();
    index.offsets.set(key,i);
    index.values[i] = row[6] ?? NaN;
    index.flags[i] = row[7];
    index.statuses[i] = row[8];
  }
  const store = {manifest,countries};
  indices.set(store,index);
  return store;
}

let loading: Promise<FatsStore> | undefined;
export function loadFatsResearch(): Promise<FatsStore> {
  if (!loading) {
    loading = Promise.all([
      import('../data/fats/fats_manifest.json').then(m => m.default),
      fetch((process.env.NEXT_PUBLIC_BASE_PATH ?? '') + '/research-data/fats_observations.json').then(async r => {
        if (!r.ok) throw new Error('FATS observations unavailable');
        return r.arrayBuffer();
      }),
    ]).then(async ([manifest,bytes]) => {
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      const hex = Array.from(digest,b => b.toString(16).padStart(2,'0')).join('');
      if (hex !== manifest.normalized_store.sha256) invalid();
      return decodeFatsResearch(JSON.parse(new TextDecoder().decode(bytes)),manifest);
    }).catch(error => { loading = undefined; throw error; });
  }
  return loading;
}

function cell(store:FatsStore, query:string, geo:string, year:number, industry:string, variable:string, controller:string|null): FatsCell|null {
  const idx = indices.get(store);
  if (!idx) return null;
  const dims = [query,geo,String(year),industry,variable,controller];
  let key = 0;
  for (let j = 0; j < axes.length; j++) {
    const axis = axes[j], position = idx.positions[axis].get(dims[j]);
    if (position === undefined) return null;
    key = key * idx.dictionaries[axis].length + position;
  }
  const offset = idx.offsets.get(key);
  if (offset === undefined) return null;
  const value = idx.values[offset];
  return {id:[query,geo,year,industry,variable,controller ?? 'NA'].join(':'), query,geo,year,industry,variable,controller,
    value:Number.isNaN(value) ? null : value, flag:idx.dictionaries.obs_flag[idx.flags[offset]] ?? '',
    status:idx.dictionaries.status[idx.statuses[offset]]!};
}

export function fatsYears(framework:FatsFramework): number[] {
  if (!Object.hasOwn(frames,framework)) return [];
  const f = frames[framework];
  return Array.from({length:f.last - f.first + 1},(_,i) => f.first + i);
}
export function fatsIndustries(store:FatsStore, framework:FatsFramework): string[] {
  return Object.hasOwn(frames,framework) ? Object.keys(store.manifest.tables[frames[framework].table].industries) : [];
}
export function fatsSource(store:FatsStore, query:string) {
  const q = store.manifest.queries[query], t = store.manifest.tables[q.table];
  return {table:q.table, title:t.title, doi:t.doi, doiUrl:t.doi_url, url:q.url, datasetUrl:t.dataset_url,
    retrieved:q.retrieved_at, updated:q.response_updated, sha256:q.sha256};
}
function slice(store:FatsStore, queries:readonly string[], industry:string): string {
  const matched = queries.filter(q => indices.get(store)?.industries.get(q)?.has(industry));
  return matched.length === 1 ? matched[0] : '';
}
function ratio(n:FatsCell|null,d:FatsCell|null) {
  return n?.value != null && d?.value != null && d.value > 0 ? 100 * n.value / d.value : null;
}
const ebsParentCodes = new Set(['C10-C12','C13-C15','C16-C18','C22_C23','C24_C25','C29_C30','C31_C32',
  'H52_H53','J59_J60','J62_J63','M69-M71','M73-M75','N78-N82','Q87_Q88']);
// Only these exact groupings are demonstrably outside the archived SBS constraint and
// have a published parent section. An empty or withheld exact-sector cell never triggers fallback.
function populationCheck(store:FatsStore, selection:FatsSelection, geo:string, year:number, variable:string) {
  const fr = frames[selection.framework];
  const sbsTable = store.manifest.tables[store.manifest.queries[fr.sbs].table];
  let nace = selection.industry;
  let level = 'exact';
  if (!Object.hasOwn(sbsTable.industries,nace)) {
    if (selection.framework !== 'ifats_ebs' || !ebsParentCodes.has(nace)) {
      return {sbs:null, populationWorld:null, population:'no_matching_sbs_code'};
    }
    nace = nace[0]; level = 'parent';
  }
  const q = slice(store,fr.aggregates,nace);
  const populationWorld = q ? cell(store,q,geo,year,nace,variable,'WORLD') : null;
  const sbs = cell(store,fr.sbs,geo,year,nace,variable,null);
  let state: string;
  if (populationWorld?.value == null || sbs?.value == null) {
    const missing = populationWorld?.value == null ? populationWorld : sbs;
    state = !missing ? 'absent_in_response' : missing.status === 'confidential' ? 'confidential' : 'unavailable_flagged';
  } else if (populationWorld.value <= 0 || sbs.value <= 0) state = 'nonpositive';
  else if ((populationWorld.flag + sbs.flag).includes('d')) state = 'definition_flag';
  else {
    const difference = Math.abs(populationWorld.value - sbs.value) * 100;
    const tolerance = 2 * sbs.value;
    // Treat decimal equality at the 2% boundary consistently with the archived decimal inputs.
    state = difference <= tolerance + Number.EPSILON * 128 * Math.max(populationWorld.value,sbs.value) ? 'match' : 'mismatch';
  }
  return {sbs,populationWorld,population:level + '_' + state};
}

function emptyObservation(selection:FatsSelection,country:string,year:number,reason:string,query='',table=''):FatsObservation {
  return {selection,country,year,reason,query,table,numerator:null,denominator:null,share:null,
    eligibility:'unavailable',breakBefore:true,population:'unavailable',sbs:null,populationWorld:null};
}
function unavailableReason(n:FatsCell|null,d:FatsCell|null) {
  if (!n) return 'numerator_absent';
  if (n.value === null) return n.status;
  if (!d) return 'denominator_absent';
  if (d.value === null) return 'denominator_' + d.status;
  return 'nonpositive_denominator';
}
function scopeReason(store:FatsStore, selection:FatsSelection, country:string, year:number):string|null {
  const {framework,industry,measure} = selection;
  if (!Object.hasOwn(frames,framework) || !geoBySlug.has(country)) return 'unsupported_selection';
  const f = frames[framework];
  if (!Number.isInteger(year) || year < f.first || year > f.last) return 'year_outside_framework';
  if (framework === 'ifats_fats' && country === 'serbia') return 'country_outside_framework';
  if (!Object.hasOwn(f.variables,measure) || !Object.hasOwn(store.manifest.tables[f.table].industries,industry)) return 'unsupported_selection';
  if (selection.controller && !['employment','value_added'].includes(measure)) return 'controller_variable_not_acquired';
  return null;
}
function controllerQuery(store:FatsStore, s:FatsSelection) {
  const f = frames[s.framework];
  return s.industry === f.total ? f.detail : slice(store,f.controllers,s.industry);
}

// The two detailed world-total extracts repeat some figures also available in the industry
// extracts. Selection always names one query; a missing cell never starts a search in others.
export function fatsControllerObservation(store:FatsStore,s:FatsSelection,country:string,year:number,query:string):FatsObservation {
  const bad = scopeReason(store,s,country,year);
  if (bad) return emptyObservation(s,country,year,bad);
  const fr = frames[s.framework], source = store.manifest.queries[query];
  const table = source?.table ?? '', result = emptyObservation(s,country,year,'controller_not_acquired',query,table);
  if (!s.controller || !source || source.layer !== s.framework ||
      !(query === fr.detail ? fr.total === s.industry : query === slice(store,fr.controllers,s.industry)) ||
      store.manifest.tables[table]?.controlling_economies[s.controller]?.kind !== 'single_economy') return result;
  const variable = fr.variables[s.measure], geo = geoBySlug.get(country)!;
  const dq = query === fr.detail ? query : slice(store,fr.aggregates,s.industry);
  const denSource = store.manifest.queries[dq];
  if (!denSource || denSource.table !== table || denSource.response_updated !== source.response_updated) return result;
  const n = cell(store,query,geo,year,s.industry,variable,s.controller);
  const d = cell(store,dq,geo,year,s.industry,variable,fr.foreign);
  const share = ratio(n,d);
  return {...result,numerator:n,denominator:d,share,reason:share !== null ? 'controller_descriptive'
    : n ? unavailableReason(n,d) : 'controller_absent_or_outside_retained_scope',
    eligibility:share === null ? 'unavailable' : 'population_unverified',
    breakBefore:markedBreak(n,d)};
}
function markedBreak(n:FatsCell|null,d:FatsCell|null) {
  return /[bd]/.test((n?.flag ?? '') + (d?.flag ?? ''));
}
export function fatsObservation(store:FatsStore,selection:FatsSelection,country:string,year:number):FatsObservation {
  const bad = scopeReason(store,selection,country,year);
  if (bad) return emptyObservation(selection,country,year,bad);
  if (selection.controller) return fatsControllerObservation(store,selection,country,year,controllerQuery(store,selection));
  const f = frames[selection.framework], geo = geoBySlug.get(country)!;
  const variable = f.variables[selection.measure], q = slice(store,f.aggregates,selection.industry);
  if (!q) return emptyObservation(selection,country,year,'unsupported_selection');
  const num = cell(store,q,geo,year,selection.industry,variable,f.foreign);
  const den = cell(store,q,geo,year,selection.industry,variable,'WORLD');
  const share = ratio(num,den);
  const population = populationCheck(store,selection,geo,year,variable);
  let eligibility:FatsEligibility;
  let reason = population.population;
  if (share === null) { eligibility = 'unavailable'; reason = unavailableReason(num,den); }
  else if ((num!.flag + den!.flag).includes('d')) { eligibility = 'definition_or_population_mismatch'; reason = 'pair_definition_flag'; }
  else if (reason === 'exact_match') eligibility = 'strict';
  else if (reason === 'parent_match') eligibility = 'qualified_parent_only';
  else if (reason.endsWith('_mismatch') || reason.endsWith('_definition_flag')) eligibility = 'definition_or_population_mismatch';
  else eligibility = 'population_unverified';
  return {selection,country,year,query:q,table:f.table,numerator:num,denominator:den,share,...population,
    eligibility,reason,breakBefore:markedBreak(num,den)};
}
export function fatsConnect(prev:FatsObservation|null, next:FatsObservation, mode:'share'|'level'='share') {
  if (!prev || prev.country !== next.country || prev.year + 1 !== next.year || !prev.query || prev.query !== next.query ||
      prev.selection.framework !== next.selection.framework || prev.selection.industry !== next.selection.industry ||
      prev.selection.measure !== next.selection.measure || prev.selection.controller !== next.selection.controller) return false;
  if (mode === 'level') {
    return prev.numerator?.value != null && next.numerator?.value != null && !next.numerator.flag.match(/[bd]/) && !prev.numerator.flag.includes('d');
  }
  return prev.share !== null && next.share !== null && !next.breakBefore && !(prev.numerator!.flag + prev.denominator!.flag).includes('d');
}
export function fatsCommonYears(store:FatsStore, selection:FatsSelection, slugs:readonly string[]) {
  const result: {absolute:number[];published:number[];strict:number[];qualified:number[]} = {absolute:[],published:[],strict:[],qualified:[]};
  if (!slugs.length || new Set(slugs).size !== slugs.length || slugs.some(c => !geoBySlug.has(c))) return result;
  for (const year of fatsYears(selection.framework)) {
    const rows = slugs.map(c => fatsObservation(store,selection,c,year));
    if (rows.every(r => r.numerator?.value != null)) result.absolute.push(year);
    if (rows.some(r => r.share === null)) continue;
    result.published.push(year);
    if (rows.every(r => r.eligibility === 'strict')) result.strict.push(year);
    else if (rows.every(r => r.eligibility === 'strict' || r.eligibility === 'qualified_parent_only')) result.qualified.push(year);
  }
  return result;
}
export function fatsControllers(store:FatsStore, selection:FatsSelection, slugs:readonly string[]):string[] {
  const f = frames[selection.framework];
  if (!f || !['employment','value_added'].includes(selection.measure)) return [];
  const q = controllerQuery(store,selection);
  if (!q) return [];
  const idx = indices.get(store)!;
  const table = store.manifest.tables[store.manifest.queries[q].table];
  const geos = slugs.flatMap(slug => geoBySlug.get(slug) ?? []);
  const years = fatsYears(selection.framework), variable = f.variables[selection.measure];
  return idx.dictionaries.c_ctrl.filter((code):code is string =>
    !!code && table.controlling_economies[code]?.kind === 'single_economy' && geos.some(geo =>
      years.some(y => !!cell(store,q,geo,y,selection.industry,variable,code))));
}

// Eurostat share levels are separate reference indicators. Annual changes have a different
// unit. Only the two explicitly admitted level codes are accessible through this selector.
export function fatsEgiReference(store:FatsStore,country:string,year:number,measure:'employment'|'value_added'):FatsCell|null {
  const geo = geoBySlug.get(country);
  if (!geo || !Number.isInteger(year) || !['employment','value_added'].includes(measure)) return null;
  const employment = measure === 'employment';
  return cell(store,employment ? 'egi_employment' : 'egi_value_added',geo,year,'B-N_S95_X_K',employment ? 'EMP_PC' : 'AV_PC',null);
}
