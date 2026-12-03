import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
require.extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
  }).outputText, filename,
);
const series = new Map(require('../../src/lib/exploratoryStructure.server.ts').structureSeries()
  .map(variable => [variable.id, variable.observations]));
const cell = (variable, country, year) => series.get(variable).find(row => row.country === country && row.year === year);

test('published structural values and derived shares use their own source denominators', () => {
  // Eurostat HU 2014: Comext CPA division 29 and TOTAL, FATS WRL_X_REP and WORLD.
  assert.equal(cell('motor_export_share','hungary',2014).value, 100 * 17922177444 / 83266116254);
  assert.equal(cell('fats_manuf_emp_pre2021','hungary',2014).value, 100 * 332622 / 678247);
  assert.equal(cell('fdi_inward_position_gdp','hungary',2025).value, 89.4);
  assert.equal(cell('gvc_dva_share','hungary',2024).value, 46.1);
  assert.deepEqual(cell('gvc_backward','hungary',2024), {country:'hungary',year:2024,value:50.4,flag:'first_estimate'});
});

test('both FATS frameworks and breaks limit usable manufacturing histories', () => {
  assert.ok(cell('fats_manuf_emp_pre2021','hungary',2017));
  for (const year of [2018,2019,2020,2021]) assert.equal(cell('fats_manuf_emp_pre2021','hungary',year), undefined);
  assert.equal(cell('fats_manuf_emp_ebs','hungary',2020), undefined);
  assert.ok(cell('fats_manuf_emp_ebs','hungary',2021));
  assert.equal(cell('fats_manuf_emp_pre2021','poland',2014), undefined);
  assert.equal(cell('gvc_backward','serbia',2024), undefined);
  assert.equal(cell('motor_export_share','serbia',2009), undefined);
});

test('the production structure preset uses the observed, unbalanced country-year intersection', () => {
  const overlap = series.get('motor_export_share').filter(({country, year}) =>
    cell('fats_manuf_emp_pre2021',country,year) && cell('gvc_backward',country,year));
  assert.equal(overlap.length,68);
  assert.equal(new Set(overlap.map(row => row.country)).size,8);
  assert.equal(new Set(overlap.map(row => row.year)).size,11);
});
