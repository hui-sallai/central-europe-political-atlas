// Only the dimensions used by the descriptive views enter the client bundle.
// Observations and Eurostat query metadata are loaded on demand.
type Framework = 'BPM6/BD4' | 'BPM5/BD3';
type Entity = 'TOTAL' | 'NSPE' | 'SPE' | null;
type Unit = 'MIO_EUR' | 'PC_GDP' | 'PC';
type Direction = 'inward' | 'outward';
type Measure = 'position' | 'flow';
type Kind = 'immediate' | 'ultimate' | 'activity';
type Label = { en: string; zh: string };

export interface FdiRow {
  id: string;
  query_id: string;
  country_slug: string;
  period: string;
  value: number | null;
  status: string;
  obs_flag?: string;
  unit: string;
  partner: string;
  nace_r2?: string;
  entity?: string;
  stk_flow?: string;
  fdi_item?: string;
  post?: string;
  indic_bp?: string;
  counterp?: string;
}
type Instrument = { direction: string | null; instrument: string | null };
export interface FdiStore {
  attribution: string;
  schema_version: string;
  countries: Record<string, string>;
  records: FdiRow[];
  queries: Record<string, { framework: Framework; table: string; url: string; retrieved_at: string }>;
  tables: Record<string, { doi: string; update_data: string; name: string }>;
  code_semantics: {
    stk_flow: Record<string, { presentation: string; side: string }>;
    fdi_item: Record<string, Instrument>;
    post: Record<string, Instrument>;
    indic_bp: Record<string, string>;
    counterp: Record<string, string>;
    entity: Record<string, string>;
  };
}
export interface FdiSeries {
  id: string;
  label: Label;
  queryId: string;
  framework: Framework;
  unit: Unit;
  entity: Entity;
  presentation: 'directional' | 'asset_liability';
  referenceId?: string;
  direction: Direction | null;
  instrument: string | null;
  side?: string;
  indicator?: string;
}

const directions = { inward: { en: 'Inward', zh: '内向' }, outward: { en: 'Outward', zh: '外向' } };
const measures = { position: { en: 'position', zh: '头寸' }, flow: { en: 'flow', zh: '流量' } };
const instruments = {
  equity: { key: 'equity', en: 'equity', zh: '股权' },
  equity_ex_re: { key: 'equity_excluding_reinvested_earnings', en: 'equity excluding reinvested earnings', zh: '股权（不含再投资收益）' },
  reinvested_earnings: { key: 'reinvested_earnings', en: 'reinvested earnings', zh: '再投资收益' },
  debt: { key: 'debt_instruments', en: 'debt instruments', zh: '债务工具' },
};
function catalog(): FdiSeries[] {
  const result: FdiSeries[] = [];
  for (const direction of ['inward', 'outward'] as const) {
    const d = directions[direction];
    for (const measure of ['position', 'flow'] as const) {
      const m = measures[measure];
      const base: FdiSeries = {
        id: 'fdi_' + direction + '_' + measure,
        label: { en: d.en + ' FDI ' + m.en, zh: d.zh + '直接投资' + m.zh },
        queryId: measure === 'position' ? 'pos_aggregate' : 'flow_aggregate',
        framework: 'BPM6/BD4', unit: 'MIO_EUR', entity: 'TOTAL',
        presentation: 'directional', direction, instrument: 'total', side: 'net_' + direction,
      };
      const referenceId = base.id + '_bmd3';
      result.push({ ...base, referenceId });
      result.push({ ...base, id: base.id + '_spe', entity: 'SPE',
        label: { en: base.label.en + ' (SPEs only)', zh: base.label.zh + '（仅特殊目的实体）' } });
      const parts = measure === 'position' ? ['equity', 'debt'] as const : ['equity_ex_re', 'reinvested_earnings', 'debt'] as const;
      for (const key of parts) {
        const part = instruments[key];
        result.push({ ...base, id: base.id + '_' + key, instrument: part.key,
          label: { en: base.label.en + ' — ' + part.en, zh: base.label.zh + ' · ' + part.zh } });
      }
      const isInward = direction === 'inward';
      const side = isInward ? 'liabilities' : 'assets';
      const name = isInward ? 'Resident direct investment enterprise liabilities' : 'Resident direct investor assets abroad';
      const zhName = isInward ? '居民直接投资企业负债' : '居民直接投资者境外资产';
      for (const entity of ['TOTAL', 'SPE'] as const) {
        const spe = entity === 'SPE';
        result.push({ ...base, presentation: 'asset_liability', side, entity,
          id: (isInward ? 'fdi_dire_liabilities_' : 'fdi_dia_assets_') + measure + (spe ? '_spe' : ''),
          label: { en: name + ' — ' + (measure === 'flow' ? (isInward ? 'net incurrence' : 'net acquisition') : 'position') + (spe ? ' (SPEs only)' : ''),
            zh: zhName + (measure === 'flow' ? '净发生额' : '头寸') + (spe ? '（仅特殊目的实体）' : '') } });
      }
      for (const entity of ['TOTAL', 'NSPE'] as const) {
        const nspe = entity === 'NSPE';
        result.push({ ...base, id: base.id + '_pct_gdp' + (nspe ? '_nspe' : ''),
          queryId: 'indicators', presentation: 'directional', side: undefined, entity, unit: 'PC_GDP',
          indicator: measure === 'position' ? 'positions_pct_gdp' : 'flows_pct_gdp',
          label: { en: base.label.en + ' / GDP' + (nspe ? ' (excluding SPEs)' : ''), zh: base.label.zh + '占 GDP 比重' + (nspe ? '（不含特殊目的实体）' : '') } });
      }
      result.push({ ...base, id: referenceId, framework: 'BPM5/BD3',
        queryId: measure === 'position' ? 'bmd3_pos' : 'bmd3_flow', entity: null, side: undefined,
        label: { en: base.label.en + ' (BPM5/BD3)', zh: base.label.zh + '（BPM5/BD3）' } });
    }
    result.push({ id: 'fdi_' + direction + '_rate_of_return',
      label: { en: d.en + ' FDI income / positions', zh: d.zh + '直接投资收益占头寸比重' },
      queryId: 'indicators', framework: 'BPM6/BD4', presentation: 'directional', unit: 'PC', entity: 'TOTAL',
      direction, instrument: 'total', indicator: 'rate_of_return_income_over_positions_pct' });
  }
  for (const entity of ['TOTAL', 'NSPE'] as const) {
    const nspe = entity === 'NSPE';
    result.push({ id: 'fdi_intensity_pct_gdp' + (nspe ? '_nspe' : ''), label: {
      en: 'Mean inward and outward flows / GDP' + (nspe ? ' (excluding SPEs)' : ''),
      zh: '内外向直接投资流量均值占 GDP 比重' + (nspe ? '（不含特殊目的实体）' : '') },
      queryId: 'indicators', framework: 'BPM6/BD4', presentation: 'directional', unit: 'PC_GDP', entity,
      direction: null, instrument: null, indicator: 'fdi_intensity_mean_in_out_flows_pct_gdp' });
  }
  return result;
}
export const fdiSeries: readonly FdiSeries[] = catalog();
const byId = new Map(fdiSeries.map(series => [series.id, series]));

let pending: Promise<FdiStore> | undefined;
export function loadFdiStore(): Promise<FdiStore> {
  if (!pending) {
    pending = fetch((process.env.NEXT_PUBLIC_BASE_PATH ?? '') + '/research-data/fdi_observations.json').then(async response => {
      if (!response.ok) throw new Error('FDI data unavailable');
      const store: FdiStore = await response.json();
      if (store.schema_version !== 'atlas-fdi-store-v1' || !Array.isArray(store.records)) throw new Error('Unsupported FDI store');
      return store;
    }).catch(error => { pending = undefined; throw error; });
  }
  return pending;
}

const indices = new WeakMap<FdiStore, Map<string, FdiRow[]>>();
function rowsFor(store: FdiStore, country: string, query: string): FdiRow[] {
  let index = indices.get(store);
  if (!index) {
    index = new Map();
    for (const raw of store.records) {
      const key = raw.country_slug + ':' + raw.query_id;
      let bucket = index.get(key);
      if (!bucket) { bucket = []; index.set(key, bucket); }
      const publicStatus = ['official', 'provisional', 'official_flagged'].includes(raw.status);
      const publishable = publicStatus && !/[CN]/.test(raw.obs_flag ?? '') && Number.isFinite(raw.value);
      bucket.push(publishable || raw.value === null ? raw : { ...raw, value: null });
    }
    indices.set(store, index);
  }
  return index.get(country + ':' + query) ?? [];
}
function matches(store: FdiStore, series: FdiSeries, row: FdiRow): boolean {
  const codes = store.code_semantics;
  if (row.unit !== series.unit || store.queries[row.query_id].framework !== series.framework) return false;
  if (series.framework === 'BPM5/BD3') {
    const item = codes.post[row.post ?? ''];
    return item?.direction === series.direction && item.instrument === series.instrument &&
      row.partner === 'WORLD' && row.nace_r2 === 'FDI' &&
      (series.queryId === 'bmd3_pos' || codes.stk_flow[row.stk_flow ?? '']?.side === 'net');
  }
  const item = codes.fdi_item[row.fdi_item ?? ''];
  if (row.partner !== 'WRL_REST' || row.entity !== series.entity || !codes.entity[row.entity ?? ''] ||
    item?.direction !== series.direction || item.instrument !== series.instrument) return false;
  if (series.indicator !== undefined) return codes.indic_bp[row.indic_bp ?? ''] === series.indicator;
  const side = codes.stk_flow[row.stk_flow ?? ''];
  return side?.presentation === series.presentation && side.side === series.side && row.nace_r2 === 'FDI' &&
    (series.queryId !== 'pos_aggregate' || codes.counterp[row.counterp ?? ''] === 'immediate');
}
export function fdiHistory(store: FdiStore, seriesId: string, country: string): FdiRow[] {
  const series = byId.get(seriesId);
  if (!series) return [];
  return rowsFor(store, country, series.queryId).filter(row => matches(store, series, row))
    .sort((a, b) => Number(a.period) - Number(b.period));
}
export function fdiCommonYears(store: FdiStore, seriesId: string, countries: readonly string[]): number[] {
  const histories = [...new Set(countries)].map(country => new Set(
    fdiHistory(store, seriesId, country).filter(row => row.value !== null).map(row => Number(row.period))));
  if (!histories.length) return [];
  return [...histories[0]].filter(year => histories.every(years => years.has(year)));
}
export function fdiBreakdown(store: FdiStore, country: string, direction: Direction, kind: Kind, measure: Measure = 'position'): FdiRow[] {
  if (measure === 'flow' && kind === 'ultimate') return [];
  const queryId = (measure === 'flow' ? 'flow_' : 'pos_') + (kind === 'activity' ? 'activity' : 'partner');
  const codes = store.code_semantics;
  return rowsFor(store, country, queryId).filter(row => {
    const item = codes.fdi_item[row.fdi_item ?? ''];
    const side = codes.stk_flow[row.stk_flow ?? ''];
    if (row.unit !== 'MIO_EUR' || row.entity !== 'TOTAL' || side?.side !== 'net_' + direction ||
      item?.direction !== direction || item.instrument !== 'total') return false;
    if (measure === 'position' && codes.counterp[row.counterp ?? ''] !== (kind === 'ultimate' ? 'ultimate' : 'immediate')) return false;
    return kind === 'activity' ? row.partner === 'WRL_REST' && !!row.nace_r2 && !['FDI', 'TOTAL'].includes(row.nace_r2)
      : row.nace_r2 === 'FDI' && row.partner !== 'WRL_REST';
  });
}
export function fdiAttribution(store: FdiStore, locale: string): string {
  if (locale === 'en') return store.attribution;
  return '来源：欧盟统计局（' + Object.keys(store.tables).join('、') + '）。编排及中文标签由 Atlas 提供，欧盟统计局对此不承担责任。';
}

export function fdiSource(store: FdiStore, queryId: string) {
  const query = store.queries[queryId];
  const table = store.tables[query.table];
  return { table: query.table, url: query.url, updated: table.update_data, retrieved: query.retrieved_at, name: table.name, doi: table.doi };
}
export function fdiExplorerHref(locale: string, countries: readonly string[], seriesId: string, from?: number, to?: number): string {
  const params = new URLSearchParams({ tab: 'fdi', fdi_countries: countries.join(','), fdi_series: seriesId });
  if (from !== undefined) params.set('fdi_from', String(from));
  if (to !== undefined) params.set('fdi_to', String(to));
  return (locale === 'en' ? '/en/data/?' : '/data/?') + params.toString();
}
const statusLabels: Record<string, Label> = {
  official: { en: 'Published', zh: '已发布' }, provisional: { en: 'Provisional', zh: '暂定值' },
  official_flagged: { en: 'Published with a source flag', zh: '已发布（附来源标记）' },
  confidential: { en: 'Confidential', zh: '保密' }, not_for_publication: { en: 'Not for publication', zh: '不得公开' },
  missing_cannot_exist: { en: 'Source marks the value as inapplicable', zh: '来源标记为不适用' },
};
export function fdiStatusLabel(status: string, locale: string): string {
  return statusLabels[status]?.[locale === 'en' ? 'en' : 'zh'] ?? (locale === 'en' ? 'No published value' : '无已发布数值');
}
export function fdiUnitLabel(unit: string, locale: string): string {
  if (unit === 'PC_GDP') return locale === 'en' ? '% of GDP' : '占 GDP 的百分比';
  if (unit === 'MIO_EUR') return locale === 'en' ? 'million EUR' : '百万欧元';
  return unit === 'PC' ? '%' : unit;
}

const industries: Record<string, [string, string]> = {
  A: ['Agriculture, forestry and fishing', '农业、林业和渔业'],
  B: ['Mining and quarrying', '采矿和采石业'],
  C: ['Manufacturing', '制造业'],
  'C10-C12': ['Food products, beverages and tobacco', '食品、饮料和烟草制品制造'],
  C13_C14: ['Textiles and wearing apparel', '纺织和服装制造'],
  'C16-C18': ['Wood, paper, printing and reproduction', '木材、造纸、印刷和复制'],
  'C19-C22': ['Petroleum, chemicals, pharmaceuticals, rubber and plastics', '石油、化工、制药、橡胶及塑料制品'],
  C20: ['Chemicals and chemical products', '化学品和化学制品'],
  C21: ['Pharmaceutical products and preparations', '医药产品和制剂'],
  C22: ['Rubber and plastic products', '橡胶和塑料制品'],
  C24_C25: ['Basic and fabricated metals, excluding machinery and equipment', '基本金属和金属制品（不含机械设备）'],
  C26: ['Computer, electronic and optical products', '计算机、电子和光学产品'],
  C28: ['Machinery and equipment n.e.c.', '未另分类的机械设备'],
  C29: ['Motor vehicles, trailers and semi-trailers', '汽车、挂车及半挂车'],
  C29_C30: ['Motor vehicles, trailers, semi-trailers and other transport equipment', '汽车、挂车、半挂车及其他运输设备'],
  C_OTH: ['Other manufacturing (C15, C23, C27, C31, C32, C33)', '其他制造业（C15、C23、C27、C31、C32、C33）'],
  D35: ['Electricity, gas, steam and air conditioning supply', '电力、燃气、蒸汽和空调供应'],
  E: ['Water supply, sewerage, waste management and remediation', '供水、污水、废弃物管理和环境治理'],
  F: ['Construction', '建筑业'],
  G: ['Wholesale, retail and motor vehicle and motorcycle repair', '批发、零售及机动车修理'],
  'G-U': ['Services', '服务业'],
  H: ['Transportation and storage', '运输和仓储'],
  I: ['Accommodation and food service', '住宿和餐饮'],
  J: ['Information and communication', '信息和通信'],
  K: ['Financial and insurance activities', '金融和保险'],
  K64: ['Financial services excluding insurance and pension funding', '金融服务（不含保险和养老基金）'],
  K642: ['Holding companies', '控股公司活动'],
  L: ['Real estate activities', '房地产业'],
  M: ['Professional, scientific and technical activities', '专业、科学和技术服务'],
  M70: ['Head offices and management consultancy', '总部活动和管理咨询'],
  N: ['Administrative and support services', '行政和辅助服务'],
  PRV_RE: ['Private real estate activities', '私人房地产活动'],
};
const partnerGroups: Record<string, [string, string]> = {
  EU27_2020: ['EU-27 (from 2020)', '欧盟 27 国（2020 年起）'],
  EXT_EU27_2020: ['Extra-EU-27 (from 2020)', '欧盟 27 国以外（2020 年起）'],
  CN_X_HK: ['China excluding Hong Kong', '中国（不含香港）'],
  OFFSHO: ['Offshore financial centres', '离岸金融中心'],
};
export function fdiBreakdownLabel(row: FdiRow, kind: Kind, locale: string): string {
  const index = locale === 'en' ? 0 : 1;
  if (kind === 'activity') return industries[row.nace_r2 ?? '']?.[index] ?? row.nace_r2 ?? '';
  if (partnerGroups[row.partner]) return partnerGroups[row.partner][index];
  const code = row.partner === 'UK' ? 'GB' : row.partner;
  return /^[A-Z]{2}$/.test(code) ? new Intl.DisplayNames(locale, { type: 'region' }).of(code) ?? code : code;
}
