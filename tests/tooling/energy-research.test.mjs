import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(read('src/lib/energyResearch.ts'), {
  compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext},
});
const {decodeEnergy, energyCategories, energyPeriods, energyValue, energySeries} = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
const store = decodeEnergy(JSON.parse(read('public/research-data/energy_observations.json')));
const get = (geo, series, category = energySeries[series].initial, year = 2024) => energyValue(store,geo,series,category,year);

test('Published energy percentages keep their sign, provisional status and real coverage', () => {
  assert.equal(get('RO','energy_import_dependency_gas').value,-0.468);
  assert.equal(get('AT','energy_import_dependency_gas','G3000',2022).value,149.119);
  const solarAndOther = get('DE','renewable_share_electricity','REN_ELC',2025);
  assert.equal(solarAndOther.value, 57.9);
  assert.equal(solarAndOther.calculated,false);
  assert.equal(solarAndOther.status,'provisional');
  assert.equal(get('RS','renewable_share_electricity','REN_ELC',2025).status,'missing');
  assert.equal(energyPeriods(store,'RS','renewable_share_electricity','REN_ELC').at(-1),2024);
  assert.equal(energyPeriods(store,'DE','energy_intensity','EI_GDP_CLV15')[0],1991);
  assert.equal(get('DE','energy_intensity','EI_GDP_PPS').unit,'KGOE_TEUR_PPS');
});

test('Named gas origins are distinguished from regional aggregates and trading countries', () => {
  const russian = (geo,year=2024) => get(geo,'gas_supplier_share','RU',year);
  assert.equal(get('AT','gas_supplier_share','NSP').value,100);
  for (const geo of ['AT','PL','RO','SI','HR']) {
    assert.equal(russian(geo).status,'unidentified');
    assert.equal(russian(geo).value,null);
  }
  assert.ok(russian('AT',2008).value > 70);
  assert.equal(russian('AT',2009).status,'unidentified');
  assert.equal(Math.round(russian('PL',2022).value),19);
  assert.equal(russian('PL',2023).status,'unidentified');
  assert.equal(russian('DE').value,0);
  assert.equal(Math.round(russian('RS').value),96);
});

test('Generation and industrial use ratios retain their own denominators and source cells', () => {
  const solar = get('HU','electricity_mix','RA420');
  assert.equal(solar.value,9200 / 37987.362 * 100);
  assert.equal(solar.calculated,true);
  assert.ok(solar.inputs.every(cell => cell.unit==='GWH'));
  const chemicals = get('HU','industry_energy_by_branch','FC_IND_CPC_E');
  assert.equal(chemicals.value,1181.103 / 4157.212 * 100);
  assert.equal(chemicals.inputs[1].id,'nrg_bal_c:HU:FC_IND_E:TOTAL:-:KTOE:2024');
  assert.equal(energyCategories(store,'HU','industry_energy_by_branch').includes('FC_IND_NE'),false);
  assert.equal(get('HU','industry_energy_by_branch','FC_IND_NE').value,null);
});
