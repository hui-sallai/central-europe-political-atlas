import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AnnualSeries } from './exploratoryAnnualData';
import { decodeFatsResearch, fatsObservation, type FatsObservation } from './fatsResearch';
import { fdiHistory, type FdiStore } from './fdiResearch';
import { decodeFigaro, figaroValue } from './figaroResearch';
import { decodeTradeProducts, tradeResult, tradeSource } from './tradeProductResearch';

// Used by the static route during the site build. Large source stores never enter a client import.
function read<T>(path: string): T {
  return JSON.parse(readFileSync(join(process.cwd(), path), 'utf8')) as T;
}

export function structureSeries(): AnnualSeries[] {
  const fdi = read<FdiStore>('src/data/fdi/fdi_observations.json');
  const fats = decodeFatsResearch(read('src/data/fats/fats_observations.json'), read('src/data/fats/fats_manifest.json'));
  const tradeStore = decodeTradeProducts(read('src/data/trade/trade_product_observations.json'),
    read('src/data/trade/trade_manifest.json'), read('public/research-data/trade_product_attribution.json'));
  const figaro = decodeFigaro(read('src/data/gvc/gvc_figaro_observations.json'),
    read('public/research-data/gvc_figaro_attribution.json'));
  const series: Record<string, AnnualSeries['observations']> = {};
  const add = (id: string, country: string, year: number, value: number, flag = '') => {
    (series[id] ??= []).push({country, year, value, ...(flag ? {flag} : {})});
  };
  const vehicles = {classification:'cpa', product:'29', flow:'exports', partner:'WORLD', metric:'product_share'} as const;
  for (const [geo, country] of Object.entries(fdi.countries)) {
    for (const row of fdiHistory(fdi, 'fdi_inward_position_pct_gdp', country)) {
      if (row.value !== null && !/[bcdnuz]/i.test(row.obs_flag ?? ''))
        add('fdi_inward_position_gdp', country, Number(row.period), row.value, row.obs_flag);
    }
    for (const [framework, first, last, anchor, id] of [
      ['ifats_fats', 2008, 2020, 2014, 'fats_manuf_emp_pre2021'],
      ['ifats_ebs', 2021, 2024, 2024, 'fats_manuf_emp_ebs'],
    ] as const) {
      const selection = {framework, industry:'C', measure:'employment'} as const;
      const history = Array.from({length:last - first + 1}, (_, i) =>
        fatsObservation(fats, selection, country, first + i));
      const flags = (row: FatsObservation) => [row.numerator, row.denominator, row.sbs].map(cell => cell?.flag ?? '').join('');
      // A reported break starts a new series, even if observations on either side are published.
      const breaks = history.filter(row => flags(row).includes('b')).map(row => row.year);
      const start = Math.max(first, ...breaks.filter(year => year <= anchor));
      const end = Math.min(last + 1, ...breaks.filter(year => year > anchor));
      for (const row of history) {
        const flag = [...new Set(flags(row))].sort().join('');
        if (row.year >= start && row.year < end && row.eligibility === 'strict' &&
            row.share !== null && !/[bcdnuz]/i.test(flag)) {
          add(id, country, row.year, row.share, flag);
        }
      }
    }
    for (let year = 2008; year <= 2025; year++) {
      const exports = tradeResult(tradeStore, vehicles, country, year);
      if (exports.eligible && exports.value !== null) add('motor_export_share', country, year, exports.value);
      for (const id of ['gvc_backward','gvc_dva_share'] as const) {
        const result = figaroValue(figaro, id, geo, 'TOTAL', 'TOTAL', year);
        if (result.value !== null) add(id, country, year, result.value, result.firstEstimate ? 'first_estimate' : '');
      }
    }
  }
  const source = (table: string, vintage: string) => `Eurostat · ${table} · ${vintage}`;
  const browse = (table: string) => `https://ec.europa.eu/eurostat/databrowser/view/${table}/default/table`;
  const metadata = [
    {
      id:'motor_export_share', unit:'%', label:{en:'Motor vehicles’ share of goods exports', zh:'汽车产品占商品出口比重'},
      definition:{
        en:'Atlas ratio of CPA 2.2 division 29 (motor vehicles, trailers and semi-trailers) to TOTAL merchandise exports to the world, in EUR. Uses the Comext chapter-coverage screen. Includes intra-EU trade.',
        zh:'Atlas 以 CPA 2.2 第 29 类（汽车、挂车及半挂车）对世界出口额除以全部商品对世界出口额，金额均以欧元计。采用 Comext 章级覆盖筛选，含欧盟内部贸易。',
      },
      source:source('Comext DS-059366',tradeSource(tradeStore,'cpa_structure').retrieved.slice(0,10)),
      url:tradeSource(tradeStore,'cpa_structure').datasetUrl,
    },
    ...[
      ['fats_manuf_emp_pre2021','fats_g1a_08','sbs_na_sca_r2','2008–2020','2014'],
      ['fats_manuf_emp_ebs','fats_activ','sbs_ovw_act','2021–2024','2024'],
    ].map(([id,table,sbs,period,anchor]) => ({
      id, unit:'%',
      label:{en:`Foreign-controlled share of manufacturing employment (${period})`,zh:`外资控制企业占制造业就业比重（${period}）`},
      definition:{
        en:`Atlas ratio of persons employed in foreign-controlled enterprises to persons employed under all controllers, NACE Rev. 2 section C. Requires a strict same-sector SBS population match. Retains the country’s series segment covering ${anchor} and excludes flagged break years, differing definitions and low-reliability cells.`,
        zh:`Atlas 以外资控制企业从业人数除以全部控制方企业从业人数，限 NACE Rev. 2 的 C 门类（制造业）。仅纳入同一行业与 SBS 总体严格匹配的记录，取各国覆盖 ${anchor} 年的定义区段，并剔除带断点、定义不同或低可靠性标记的记录。`,
      },
      source:source(`Inward FATS ${table} · SBS ${sbs}`,fats.manifest.queries[id.endsWith('ebs')?'activ_aggregate':'g1a08_totals_a'].retrieved_at.slice(0,10)),
      url:fats.manifest.tables[table].doi_url,
    })),
    {
      id:'fdi_inward_position_gdp',unit:'% GDP',label:{en:'Inward FDI position / GDP',zh:'内向直接投资头寸占 GDP 比重'},
      definition:{
        en:'Eurostat’s published BPM6/BD4 directional inward position as a share of GDP. All entities, including SPEs, rest of world. Values flagged for a break, a differing definition or low reliability are excluded. Financial positions measure a different population from FATS enterprises.',
        zh:'欧盟统计局公布的 BPM6/BD4 方向原则内向头寸占 GDP 比重。涵盖所有实体（包括特殊目的实体），对手方为世界其他地区。剔除带断点、定义不同或低可靠性标记的记录。金融头寸与 FATS 企业活动的统计总体不同。',
      },
      source:source('bop_fdi6_ind',fdi.queries.indicators.retrieved_at.slice(0,10)),url:'https://doi.org/'+fdi.tables.bop_fdi6_ind.doi,
    },
    ...[
      ['gvc_backward','naio_10_fggvcm','Backward GVC participation','全球价值链后向参与度',
        'Published foreign value added as a percentage of gross exports, all exporting industries and destinations (PTP_B).',
        '来源直接公布的外国增加值占总出口比重，覆盖所有出口行业和目的地（PTP_B）。'],
      ['gvc_dva_share','naio_10_fgdm','Domestic value added in gross exports','国内增加值占总出口比重',
        'Published domestic value added as a percentage of gross exports, all exporting industries and destinations (PC_GRSEXP).',
        '来源直接公布的国内增加值占总出口比重，覆盖所有出口行业和目的地（PC_GRSEXP）。'],
    ].map(([id,table,en,zh,definitionEn,definitionZh]) => ({
      id,unit:'%',label:{en,zh},definition:{en:definitionEn+' FIGARO marks 2024 as a first estimate.',
        zh:definitionZh+'FIGARO 的 2024 年数据为首次估算值。'},
      source:source(`FIGARO ${table}`, [...new Set(figaro.attribution.extracts.filter(e => e.extract.startsWith(table+':')).map(e => e.retrieved_at.slice(0,10)))].sort().join(' / ')),
      url:browse(table),
    })),
  ];
  return metadata.map(variable => ({...variable, observations:series[variable.id]}));
}
