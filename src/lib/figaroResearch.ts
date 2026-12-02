// FIGARO values are read from the approved public extract only when a research view requests them.
type Locale = 'en' | 'zh-CN';
const labels = {
  gvc_backward: ['后向参与度', 'Backward participation'],
  gvc_forward: ['前向参与度', 'Forward participation'],
  gvc_participation: ['全球价值链总参与度', 'Overall GVC participation'],
  gvc_dva_share: ['出口中的国内增加值占比', 'Domestic value added in exports'],
  gvc_fva_origin_share: ['按来源经济体分列的外国增加值占比', 'Foreign value added by economy of origin'],
  gvc_final_use_destination_share: ['境外最终使用吸收的国内增加值份额', 'Destination share of domestic value added in foreign final use'],
  gvc_gross_destination_share: ['分目的地的总出口份额', 'Destination share of gross exports'],
  gvc_partner_exposure_gdp: ['对伙伴的经济敞口（占 GDP）', 'Partner exposure as a share of GDP'],
  gvc_partner_exposure_value: ['对伙伴的经济敞口（增加值金额）', 'Partner exposure in value-added terms'],
  gvc_dva_final_use_gdp: ['境外最终使用吸收的国内增加值（占 GDP）', 'Domestic value added in foreign final use as a share of GDP'],
} as const;
export type FigaroSeries = keyof typeof labels;
export const figaroSeries = Object.keys(labels) as FigaroSeries[];
export function figaroSeriesLabel(series: FigaroSeries, locale: Locale) {
  return labels[series][locale === 'en' ? 1 : 0];
}

export function figaroUnitLabel(series: FigaroSeries, locale: Locale) {
  const en = locale === 'en';
  switch (series) {
    case 'gvc_final_use_destination_share': return en ? '% of domestic value added in all foreign final use' : '占全部境外最终使用吸收的国内增加值（%）';
    case 'gvc_partner_exposure_gdp':
    case 'gvc_dva_final_use_gdp': return en ? '% of GDP' : '占 GDP（%）';
    case 'gvc_partner_exposure_value': return en ? 'thousand EUR' : '千欧元';
    case 'gvc_dva_share': return en ? '% of gross exports to the selected importer' : '占对所选进口方总出口（%）';
    default: return en ? '% of gross exports to all destinations' : '占对所有目的地总出口（%）';
  }
}

const reasons = {
  year: ['年份超出已公布范围。', 'The year is outside the published period.'],
  serbia: ['塞尔维亚报告国仅有对欧盟 27 国整体的敞口数据。', 'As a reporter, Serbia has exposure to the EU27 aggregate only.'],
  exposure: ['欧盟内敞口仅公布欧盟 27 国整体值；非欧盟伙伴以准入记录为限。', 'Intra-EU exposure is published for the EU27 aggregate only. Non-EU partners are limited to the admitted records.'],
  scope: ['所选行业或伙伴不在该指标的统计范围内。', 'The selected industry or counterpart is outside this indicator’s scope.'],
  missing: ['该选择所需的来源观测未公布。', 'A required source observation is unavailable for this selection.'],
  denominator: ['分母小于或等于零，无法计算占比。', 'The denominator is zero or negative, so a share is unavailable.'],
} as const;
type Reason = keyof typeof reasons;
export function figaroReasonLabel(reason: string | null, locale: Locale) {
  if (!reason) return '';
  return (reasons[reason as Reason] ?? reasons.missing)[locale === 'en' ? 1 : 0];
}

type Dictionary = 'table' | 'geo' | 'indicator' | 'nace_r2' | 'counterpart' | 'unit';
type FigaroLabels = Record<'nace_r2' | 'indicator' | 'unit' | 'counterpart', Record<string, string>>;
interface Table { label: string; definition: string; dataset_updated_at: string }
interface RawStore {
  schema_version: string;
  dictionaries: Record<Dictionary, string[]>;
  periods: number[];
  labels: FigaroLabels;
  tables: Record<string, Table>;
  rows: [number, number, number, number, number, number, (number | null)[]][];
}
interface Attribution {
  schema_version: string;
  admitted_run: string;
  publisher: string;
  terms_url: string;
  disclosure: Record<Locale, string>;
  extracts: {extract: string; url: string; retrieved_at: string; dataset_updated_at: string}[];
}
export interface FigaroStore {
  periods: number[];
  dictionaries: RawStore['dictionaries'];
  labels: FigaroLabels;
  tables: Record<string, Table>;
  attribution: Attribution;
  seriesRows: ReadonlyMap<string, (number | null)[]>;
}
export function decodeFigaro(raw: RawStore, attribution: Attribution): FigaroStore {
  if (raw.schema_version !== 'atlas-gvc-figaro-store-v1' || attribution.schema_version !== 'atlas-gvc-attribution-v1') {
    throw new Error('Unsupported FIGARO format');
  }
  const d = raw.dictionaries;
  const seriesRows = new Map<string, (number | null)[]>();
  for (const [t, g, i, n, c, u, values] of raw.rows) {
    seriesRows.set([d.table[t], d.geo[g], d.indicator[i], d.nace_r2[n], d.counterpart[c], d.unit[u]].join(':'), values);
  }
  const counterpart = {...raw.labels.counterpart, EU_EX_DE: 'Other EU27 economies (excluding Germany)', REST_ORIGINS: 'Other non-EU origins (excluding China, US, Japan, Korea and Russia)'};
  return {periods: raw.periods, dictionaries: d, labels: {...raw.labels, counterpart}, tables: raw.tables, attribution, seriesRows};
}
let pending: Promise<FigaroStore> | undefined;
async function readMirror<T>(filename: string): Promise<T> {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  const response = await fetch(`${base}/research-data/${filename}`);
  if (!response.ok) throw new Error(`Could not load ${filename} (HTTP ${response.status})`);
  return response.json();
}
export function loadFigaro(): Promise<FigaroStore> {
  if (!pending) {
    pending = Promise.all([readMirror<RawStore>('gvc_figaro_observations.json'), readMirror<Attribution>('gvc_figaro_attribution.json')])
      .then(([raw, attribution]) => decodeFigaro(raw, attribution))
      .catch((error: unknown) => { pending = undefined; throw error; });
  }
  return pending;
}

const participation = 'naio_10_fggvcm';
const domestic = 'naio_10_fgdm';
const foreign = 'naio_10_fgfoem';
const finalUse = 'naio_10_fgdf';
const gross = 'naio_10_fgte';
const exposure = 'naio_10_fgtex';
const participationIndicators = {gvc_backward: 'PTP_B', gvc_forward: 'PTP_F', gvc_participation: 'PTP'};
type Unit = 'THS_EUR' | 'MIO_EUR' | 'PC_GRSEXP' | 'PC_GDP';
interface Ref { key: string; table: string; unit: Unit }
interface Formula {
  // For a grouped counterpart, subtract the other terms from the first published level.
  terms: Ref[];
  denominator?: Ref;
  scope?: Reason;
}
function formula(series: FigaroSeries, geo: string, industry: string, partner: string): Formula {
  const cell = (table: string, counterpart: string, unit: Unit, indicator = 'VALUE'): Ref => ({
    key: [table, geo, indicator, industry, counterpart, unit].join(':'), table, unit,
  });
  const totalIndustryOnly = industry === 'TOTAL' ? undefined : 'scope';
  function partnerLevels(table: string, unit: Unit): Ref[] {
    if (partner === 'EU_EX_DE') {
      const eu = cell(table, 'EU27_2020', unit);
      // Foreign origins and foreign destinations already exclude the reporter itself.
      return geo === 'DE' ? [eu] : [eu, cell(table, 'DE', unit)];
    }
    if (table === foreign && partner === 'REST_ORIGINS') {
      return ['NEU27_2020', 'CN', 'US', 'JP', 'KR', 'RU'].map(origin => cell(table, origin, unit));
    }
    return [cell(table, partner, unit)];
  }
  switch (series) {
    case 'gvc_backward': case 'gvc_forward': case 'gvc_participation':
      return {terms: [cell(participation, '-', 'PC_GRSEXP', participationIndicators[series])], scope: partner === 'TOTAL' ? totalIndustryOnly : 'scope'};
    case 'gvc_dva_share':
      if (industry === 'TOTAL') return {terms: [cell(domestic, partner, 'PC_GRSEXP')]};
      return {terms: [cell(domestic, partner, 'THS_EUR')], denominator: cell(gross, partner, 'MIO_EUR')};
    case 'gvc_fva_origin_share': return {terms: partnerLevels(foreign, 'THS_EUR'), denominator: cell(gross, 'TOTAL', 'MIO_EUR')};
    case 'gvc_final_use_destination_share': return {terms: partnerLevels(finalUse, 'THS_EUR'), denominator: cell(finalUse, 'TOTAL', 'THS_EUR')};
    case 'gvc_gross_destination_share': return {terms: partnerLevels(gross, 'MIO_EUR'), denominator: cell(gross, 'TOTAL', 'MIO_EUR')};
    case 'gvc_partner_exposure_gdp': return {terms: [cell(exposure, partner, 'PC_GDP')], scope: totalIndustryOnly};
    case 'gvc_partner_exposure_value': return {terms: [cell(exposure, partner, 'THS_EUR')]};
    case 'gvc_dva_final_use_gdp': return {terms: [cell(finalUse, 'TOTAL', 'PC_GDP')], scope: partner === 'TOTAL' ? totalIndustryOnly : 'scope'};
  }
}
function references(f: Formula) {
  return f.denominator ? [...f.terms, f.denominator] : f.terms;
}
export function figaroCounterparts(store: FigaroStore, series: FigaroSeries, geo: string, industry: string): string[] {
  const choices = ['TOTAL', ...store.dictionaries.counterpart.filter(code => code !== '-' && code !== 'TOTAL'), 'EU_EX_DE', 'REST_ORIGINS'];
  return choices.filter(partner => {
    const f = formula(series, geo, industry, partner);
    return !f.scope && references(f).every(ref => store.seriesRows.has(ref.key));
  });
}
export function figaroIndustries(store: FigaroStore, series: FigaroSeries, geo: string): string[] {
  const industries = ['TOTAL', ...store.dictionaries.nace_r2.filter(code => code !== 'TOTAL')];
  return industries.filter(industry => figaroCounterparts(store, series, geo, industry).length > 0);
}
export interface FigaroInput { id: string; table: string; unit: Unit; value: number | null }
export interface FigaroResult {
  value: number | null;
  kind: 'published' | 'ratio';
  unit: '%' | 'THS_EUR';
  status: 'available' | 'unavailable';
  reason: Reason | null;
  sourceIds: string[];
  tables: string[];
  inputs: FigaroInput[];
  firstEstimate: boolean;
}
export function figaroValue(store: FigaroStore, series: FigaroSeries, geo: string, industry: string, partner: string, year: number): FigaroResult {
  const f = formula(series, geo, industry, partner);
  const refs = references(f);
  const result: FigaroResult = {
    value: null, kind: f.denominator ? 'ratio' : 'published', unit: series === 'gvc_partner_exposure_value' ? 'THS_EUR' : '%',
    status: 'unavailable', reason: null, sourceIds: [], tables: [...new Set(refs.map(ref => ref.table))], inputs: [], firstEstimate: year === 2024,
  };
  const period = store.periods.indexOf(year);
  if (period === -1) return {...result, reason: 'year'};
  if (geo === 'RS' && (f.terms[0].table !== exposure || partner !== 'EU27_2020')) return {...result, reason: 'serbia'};
  if (f.scope) return {...result, reason: f.scope};
  const values = refs.map(ref => {
    const row = store.seriesRows.get(ref.key);
    const value = row?.[period] ?? null;
    const id = `${ref.key}:${year}`;
    if (row && !result.sourceIds.includes(id)) {
      result.inputs.push({id, table: ref.table, unit: ref.unit, value});
      result.sourceIds.push(id);
    }
    return value;
  });
  if (!values.every((value): value is number => value !== null)) {
    return {...result, reason: f.terms[0].table === exposure && !store.seriesRows.has(f.terms[0].key) ? 'exposure' : 'missing'};
  }
  let value = values[0];
  if (f.denominator) {
    for (let i = 1; i < f.terms.length; i++) value -= values[i];
    const unitFactor = f.terms[0].unit === 'THS_EUR' && f.denominator.unit === 'MIO_EUR' ? 1000 : 1;
    const denominator = values[f.terms.length] * unitFactor;
    if (denominator <= 0) return {...result, reason: 'denominator'};
    value = value / denominator * 100;
  }
  return {...result, value, status: 'available'};
}
