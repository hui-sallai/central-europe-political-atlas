import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const file = path => fs.readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const js = ts.transpileModule(file('src/lib/fdiResearch.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const { fdiSeries, fdiCommonYears, fdiHistory, fdiBreakdown, fdiBreakdownLabel, fdiSource, fdiExplorerHref } =
  await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const canonical = file('src/data/fdi/fdi_observations.json');
const store = JSON.parse(canonical);
const countries = Object.values(store.countries);
const reference = JSON.parse(file('docs/research-fdi/results/summary.json')).common_periods;
const observation = (id, country, year) => fdiHistory(store, id, country).find(row => +row.period === year);

test('public export reproduces all admitted bytes, IDs, metadata and withholding; no other store is mixed in', () => {
  assert.equal(file('public/research-data/fdi_observations.json'), canonical);
  assert.equal(store.records.length, store.record_count);
  assert.equal(new Set(store.records.map(row => row.id)).size, store.record_count);
  for (const row of store.records) {
    if (['confidential', 'not_for_publication', 'missing_cannot_exist'].includes(row.status)) assert.equal(row.value, null);
    if (row.value !== null) assert.ok(Number.isFinite(row.value));
    assert.ok(store.tables[store.queries[row.query_id].table]);
  }
});

test('all ten and EU nine reproduce every adjudicated series; a pair uses its own published cells', () => {
  for (const [id, periods] of Object.entries(reference)) {
    assert.deepEqual(fdiCommonYears(store, id, countries), periods.all_ten.map(Number), id + ': all ten');
    assert.deepEqual(fdiCommonYears(store, id, countries.filter(country => country !== 'serbia')),
      periods.eu_nine.map(Number), id + ': EU nine');
  }
  const id = 'fdi_inward_position';
  assert.ok(fdiCommonYears(store, id, ['hungary', 'poland']).includes(2017));
  assert.ok(!fdiCommonYears(store, id, ['hungary', 'poland', 'austria']).includes(2017));
  assert.deepEqual(fdiCommonYears(store, id, []), []);
  assert.deepEqual(fdiCommonYears(store, id, ['hungary', 'unsupported']), []);
  assert.deepEqual(fdiCommonYears(store, 'unsupported', countries), []);
});

test('Hungarian ratios use the published denominator; liability and directional flows preserve distinct values and vintages', () => {
  const total = observation('fdi_inward_position_pct_gdp', 'hungary', 2025);
  const excluded = observation('fdi_inward_position_pct_gdp_nspe', 'hungary', 2025);
  assert.deepEqual([total.value, excluded.value, total.unit, excluded.unit], [89.4, 53.1, 'PC_GDP', 'PC_GDP']);
  assert.equal(Math.round((total.value - excluded.value) * 10) / 10, 36.3);
  assert.deepEqual(fdiCommonYears(store, 'fdi_inward_position_pct_gdp_nspe', countries), []);
  assert.equal(observation('fdi_dire_liabilities_flow', 'hungary', 2023).value, -62728.1);
  assert.equal(observation('fdi_inward_flow', 'hungary', 2023).value, -35093.7);
  const catalog = JSON.parse(file('docs/research-fdi/results/series_catalogue.json')).series;
  for (const record of catalog) {
    assert.equal(fdiSeries.find(series => series.id === record.series_id).presentation, record.presentation);
  }
  const legacyExport = JSON.parse(file('public/research-data/derived_metrics.json')).records;
  const legacyLabel = legacyExport.find(item => item.indicator_id === 'fdi_inflow');
  assert.deepEqual([legacyLabel.indicator_name_zh, legacyLabel.indicator_name_en], ['FDI 流入', 'FDI inflow']);
  assert.equal(legacyExport[0].by_indicator.find(item => item.id === 'fdi_inflow').label, 'FDI 流入');
  const { records } = JSON.parse(file('src/data/observations/observations.json'));
  assert.equal(records.find(row => row.indicator === 'fdi_inflow' && row.country_slug === 'hungary' && row.year === 2023).value, -63063.9);
});

test('selection is query-qualified and annual even when world total occurs again in activity/partner extracts', () => {
  const all = fdiSeries.flatMap(series => countries.flatMap(country => {
    const rows = fdiHistory(store, series.id, country);
    assert.ok(rows.every(row => row.query_id === series.queryId && row.unit === series.unit));
    assert.equal(new Set(rows.map(row => row.period)).size, rows.length, series.id + ': ' + country);
    return rows;
  }));
  assert.ok(all.some(row => row.value === 0));
  assert.ok(all.some(row => row.value < 0));
  assert.ok(all.some(row => row.status === 'provisional' && row.value !== null));
  assert.ok(all.some(row => row.status === 'not_for_publication' && row.value === null));
  const at = observation('fdi_inward_position', 'austria', 2017);
  assert.deepEqual([at.status, at.obs_flag, at.value], ['confidential', '|C', null]);
  const fault = { ...store, records: [{ ...at, value: 123456 }, { ...at, value: 234567, status: 'official', obs_flag: '|N' }] };
  assert.deepEqual(fdiHistory(fault, 'fdi_inward_position', 'austria').map(row => row.value), [null, null]);
});

test('BPM5/BD3 observations remain independent of modern totals and have their own framework, endpoint and vintage', () => {
  const series = fdiSeries.find(series => series.id === 'fdi_inward_position');
  const older = fdiSeries.find(s => s.id === series.referenceId);
  assert.equal(series.framework, 'BPM6/BD4');
  assert.equal(older.framework, 'BPM5/BD3');
  assert.equal(older.entity, null);
  for (const country of countries) {
    assert.ok(fdiHistory(store, older.id, country).every(row => +row.period <= 2012));
    assert.ok(fdiHistory(store, series.id, country).every(row => +row.period >= 2013));
  }
  for (const s of [older, series]) {
    const source = fdiSource(store, s.queryId);
    assert.ok(new URL(source.url).pathname.endsWith('/' + source.table));
    assert.ok(source.retrieved.startsWith('2026-11-28'));
    assert.ok(source.updated);
  }
});

test('counterpart, activity and instrument details remain exact published cells', () => {
  const ultimateCountries = countries.filter(c =>
    fdiBreakdown(store, c, 'inward', 'ultimate').some(row => row.value !== null)).sort();
  assert.deepEqual(ultimateCountries, ['austria', 'czechia', 'germany', 'hungary', 'romania']);
  for (const direction of ['inward', 'outward']) {
    const equity = fdiHistory(store, 'fdi_' + direction + '_position_equity', 'hungary');
    const re = fdiHistory(store, 'fdi_' + direction + '_flow_reinvested_earnings', 'hungary');
    assert.ok(equity.length && equity.every(row => store.code_semantics.fdi_item[row.fdi_item].instrument === 'equity'));
    assert.ok(re.length && re.every(row => store.code_semantics.fdi_item[row.fdi_item].instrument === 'reinvested_earnings'));
    assert.deepEqual(fdiBreakdown(store, 'hungary', direction, 'ultimate', 'flow'), []);
  }
  for (const kind of ['immediate', 'ultimate', 'activity']) {
    const rows = fdiBreakdown(store, 'hungary', 'inward', kind);
    assert.ok(rows.length);
    for (const row of rows) {
      if (kind === 'activity') assert.ok(!['TOTAL', 'FDI'].includes(row.nace_r2) && row.partner === 'WRL_REST');
      else assert.ok(row.partner !== 'WRL_REST' && store.code_semantics.counterp[row.counterp] === kind);
      for (const locale of ['en', 'zh-CN']) assert.ok(fdiBreakdownLabel(row, kind, locale));
    }
  }
});

test('research links carry country, series and actual selected years on each language route', () => {
  for (const [locale, path] of [['en', '/en/data/'], ['zh-CN', '/data/']]) {
    const url = new URL(fdiExplorerHref(locale, ['hungary', 'poland'], 'fdi_outward_flow', 2022, 2025), 'https://example.org');
    assert.equal(url.pathname, path);
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      tab: 'fdi', fdi_countries: 'hungary,poland', fdi_series: 'fdi_outward_flow', fdi_from: '2022', fdi_to: '2025',
    });
  }
});
