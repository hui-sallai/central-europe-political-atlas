import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(read('src/lib/figaroResearch.ts'), {
  compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext},
});
const {decodeFigaro, figaroValue, figaroCounterparts, figaroIndustries} = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
const store = decodeFigaro(JSON.parse(read('public/research-data/gvc_figaro_observations.json')), JSON.parse(read('public/research-data/gvc_figaro_attribution.json')));
const get = (series, geo = 'HU', industry = 'TOTAL', partner = 'TOTAL', year = 2024) => figaroValue(store, series, geo, industry, partner, year);
const oneDecimal = value => Number(value.toFixed(1));

test('FIGARO published economy-wide rates use the original cells and single reference period', () => {
  const backward = get('gvc_backward');
  assert.equal(backward.value, 50.4);
  assert.equal(backward.firstEstimate, true);
  assert.equal(backward.kind, 'published');
  assert.deepEqual(backward.sourceIds, ['naio_10_fggvcm:HU:PTP_B:TOTAL:-:PC_GRSEXP:2024']);
  assert.equal(get('gvc_forward').value, 12.9);
  assert.equal(get('gvc_participation').value, 63.3);
  assert.equal(get('gvc_backward', 'HU', 'TOTAL', 'TOTAL', 2010).value, 54.4);
  assert.equal(get('gvc_backward', 'HU', 'TOTAL', 'TOTAL', 2010).firstEstimate, false);
  assert.equal(get('gvc_dva_final_use_gdp').value, 34.2);
  assert.equal(get('gvc_backward', 'HU', 'C29').value, null);
  assert.equal(get('gvc_backward', 'HU', 'TOTAL', 'DE').value, null);
  assert.equal(get('gvc_dva_final_use_gdp', 'HU', 'TOTAL', 'DE').value, null);
  assert.equal(get('gvc_backward', 'HU', 'TOTAL', 'TOTAL', 2025).value, null);
  assert.ok(store.attribution.extracts.some(q => q.extract === 'naio_10_fggvcm:HU' && q.retrieved_at && q.url.startsWith('https://ec.europa.eu/')));
});

test('published bilateral DVA percentages and exporting-industry Atlas ratios use the appropriate gross exports', () => {
  assert.equal(get('gvc_dva_share').value, 46.1);
  const bilateral = get('gvc_dva_share', 'HU', 'TOTAL', 'DE');
  assert.equal(bilateral.value, 41.9);
  assert.equal(bilateral.kind, 'published');
  const motor = get('gvc_dva_share', 'HU', 'C29');
  assert.equal(motor.kind, 'ratio');
  assert.deepEqual(motor.inputs.map(c => [c.unit, c.value]), [['THS_EUR', 7522237.809], ['MIO_EUR', 30590.047]]);
  assert.equal(oneDecimal(motor.value), 24.6);
  const industryPartner = get('gvc_dva_share', 'HU', 'C29', 'DE');
  assert.ok(industryPartner.sourceIds.every(id => id.includes(':C29:DE:')));
  const foreign = get('gvc_fva_origin_share', 'HU', 'C29', 'DE');
  assert.equal(oneDecimal(foreign.value), 17.8);
  assert.ok(foreign.sourceIds.includes('naio_10_fgte:HU:VALUE:C29:TOTAL:MIO_EUR:2024'));
  assert.equal(oneDecimal(get('gvc_final_use_destination_share', 'HU', 'TOTAL', 'DE').value), 15.5);
  assert.equal(oneDecimal(get('gvc_gross_destination_share', 'HU', 'TOTAL', 'DE').value), 19.1);
});

test('custom origin groups are disjoint and refer to foreign partners only', () => {
  const origin = partner => get('gvc_fva_origin_share', 'HU', 'TOTAL', partner).value;
  assert.ok(Math.abs(origin('EU_EX_DE') + origin('DE') - origin('EU27_2020')) < 1e-10);
  const rest = origin('REST_ORIGINS') + ['US', 'CN', 'JP', 'KR', 'RU'].reduce((sum, p) => sum + origin(p), 0);
  assert.ok(Math.abs(rest - origin('NEU27_2020')) < 1e-10);
  for (const series of ['gvc_fva_origin_share','gvc_final_use_destination_share','gvc_gross_destination_share']) {
    assert.equal(get(series, 'DE', 'TOTAL', 'DE').value, null);
    assert.equal(get(series, 'DE', 'TOTAL', 'EU_EX_DE').value, get(series, 'DE', 'TOTAL', 'EU27_2020').value);
  }
  assert.ok(figaroCounterparts(store, 'gvc_fva_origin_share', 'HU', 'C29').includes('REST_ORIGINS'));
});

test('exposure respects EU27 and Serbian coverage, official zeros and undefined ratios', () => {
  assert.deepEqual(figaroCounterparts(store,'gvc_partner_exposure_gdp','RS','TOTAL'), ['EU27_2020']);
  assert.deepEqual(figaroIndustries(store,'gvc_backward','RS'), []);
  assert.deepEqual(figaroIndustries(store,'gvc_partner_exposure_gdp','RS'), ['TOTAL']);
  assert.ok(figaroIndustries(store,'gvc_partner_exposure_value','RS').includes('C29'));
  assert.equal(get('gvc_partner_exposure_gdp','RS','TOTAL','EU27_2020').value, 14.9);
  assert.equal(get('gvc_partner_exposure_gdp','RS','TOTAL','EU27_2020',2010).value, 10.8);
  assert.equal(get('gvc_partner_exposure_value','RS','C29','EU27_2020').value, 645762.503);
  assert.equal(get('gvc_partner_exposure_value','RS','C29','EU27_2020').unit, 'THS_EUR');
  assert.equal(get('gvc_partner_exposure_gdp','RS','TOTAL','CN').reason, 'serbia');
  assert.equal(get('gvc_partner_exposure_gdp','HU','TOTAL','DE').reason, 'exposure');
  assert.equal(get('gvc_partner_exposure_gdp','AT','TOTAL','AL',2010).value, 0);
  const emptyRatio = get('gvc_dva_share','RO','C18','AT',2010);
  assert.equal(emptyRatio.value, null);
  assert.equal(emptyRatio.reason, 'denominator');
  assert.deepEqual(emptyRatio.inputs.map(cell => cell.value), [0,0]);
});
