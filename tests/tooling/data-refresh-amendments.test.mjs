import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { approvedDataRefreshFiles, DATA_REFRESH_FILE, DATA_REFRESH_RUNS, NEW_PATH_SCOPE, newPathAllowed } from '../../docs/political-data/source-closure/data-refresh-amendments.mjs';
import { checkFrozenFiles } from '../../docs/political-data/source-closure/ui-amendments.mjs';
import { unapprovedFrozenChanges } from '../../scripts/political-data/germany/frozen-boundary.mjs';
import { findHashPins } from '../../scripts/data-refresh/lib.mjs';

const records = () => JSON.parse(fs.readFileSync(DATA_REFRESH_FILE, 'utf8')).refreshes;
const BASE = 'd68d0e10fa0c83b57e044af02e352379aa9e9d2d';

test('the approved runs pin exactly their files at their current hashes and match the ledger', () => {
  const { approved, problems } = approvedDataRefreshFiles(records());
  assert.deepEqual(problems, []);
  assert.deepEqual([...approved.keys()].sort(), [...new Set(Object.values(DATA_REFRESH_RUNS).flatMap((r) => r.paths))].sort());
  for (const [file, hash] of approved) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), hash, file);
  const ledger = fs.readFileSync('src/data/data-refresh/refresh_ledger.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
  for (const r of records()) {
    const entry = ledger.find((e) => e.run_id === r.run_id);
    assert.ok(entry, r.run_id);
    assert.equal(entry.formal_model_impact, 'none');
    assert.equal(entry.plan_sha256, r.ledger_plan_sha256);
  }
  assert.equal(ledger.find((e) => e.run_id === 'ledger-correction-20261110').corrects.run_id, 'historical-recovery-20261110');
  assert.equal(ledger.find((e) => e.run_id === 'serbia-20261114').inventory_regeneration.status, 'regenerated');
  // 2026-11-15: first Ministry of Finance ingestion (owner decision D); it creates exactly its three files.
  assert.deepEqual(ledger.find((e) => e.run_id === 'serbia-mfin-20261115').units.map((u) => u.unit), ['serbia-mfin']);
  // 2026-11-16: the single-vintage reference layer (owner decision "Single-vintage layer") creates exactly its store and
  // public copy, records 882 new observations and changes no existing store.
  const vintage = ledger.find((e) => e.run_id === 'single-vintage-reference-20261116');
  assert.deepEqual(vintage.units.map((u) => u.unit), ['single-vintage-reference']);
  assert.deepEqual(vintage.units[0].files.map((f) => [f.file, f.change]), [['src/data/historical/annual_single_vintage_reference.json', 'added'], ['public/research-data/annual_single_vintage_reference.json', 'added']]);
  assert.equal(vintage.units[0].new_periods.reduce((n, s) => n + s.periods.length, 0), 882);
  const fdi = ledger.find((e) => e.run_id === 'eurostat-fdi-20261128');
  assert.deepEqual(fdi.units.map((u) => u.unit), ['eurostat-fdi']);
  assert.ok(fdi.units[0].files.every((f) => f.change === 'added' && f.file.startsWith('src/data/fdi/')));
  assert.equal(fdi.units[0].files.length, 11);
  const fats = ledger.find((e) => e.run_id === 'eurostat-fats-20261130');
  assert.deepEqual(fats.units.map((u) => u.unit), ['eurostat-fats']);
  assert.equal(fats.units[0].files.length, 15);
  assert.ok(fats.units[0].files.every((f) => f.change === 'added' && f.file.startsWith('src/data/fats/')));
  assert.equal(fats.units[0].stores.length, 1);
  assert.deepEqual(
    ['kind','series','new_observations','revisions','deletions'].map((k) => fats.units[0].stores[0][k]),
    ['fats',38234,233362,0,0],
  );
  assert.deepEqual(DATA_REFRESH_RUNS[fats.run_id].paths.filter((p) => !newPathAllowed(fats.run_id, p)), ['src/data/data-refresh/refresh_ledger.jsonl']);
  // 2026-12-01: first ingestion of the bounded Comext product-trade candidate (owner approval of
  // docs/research-trade-structure/admission_proposal.json): exactly the store and its manifest; raw responses stay archived in docs/.
  const trade = ledger.find((e) => e.run_id === 'eurostat-comext-products-20261201');
  assert.deepEqual(trade.units.map((u) => u.unit), ['eurostat-comext-products']);
  assert.deepEqual(trade.units[0].files.map((f) => [f.file, f.change]), [['src/data/trade/trade_manifest.json', 'added'], ['src/data/trade/trade_product_observations.json', 'added']]);
  assert.equal(trade.units[0].files.find((f) => f.file.endsWith('trade_product_observations.json')).new_sha256, 'f53285707e7b6386027952285e840c9d1df4fafc68f3d9ddf65af1a350d096c6');
  assert.deepEqual(
    ['kind','series','new_observations','revisions','deletions'].map((k) => trade.units[0].stores[0][k]),
    ['trade_products',29924,681686,0,0],
  );
  assert.deepEqual(DATA_REFRESH_RUNS[trade.run_id].paths.filter((p) => !newPathAllowed(trade.run_id, p)), ['src/data/data-refresh/refresh_ledger.jsonl']);
  // 2026-12-02: first ingestion of the bounded FIGARO value-added candidate (owner approval of item A of
  // docs/research-gvc/admission_proposal.json): exactly the store and its manifest; raw responses stay archived in docs/.
  const gvc = ledger.find((e) => e.run_id === 'eurostat-figaro-gvc-20261202');
  assert.deepEqual(gvc.units.map((u) => u.unit), ['eurostat-figaro-gvc']);
  assert.deepEqual(gvc.units[0].files.map((f) => [f.file, f.change]), [['src/data/gvc/gvc_figaro_observations.json', 'added'], ['src/data/gvc/gvc_manifest.json', 'added']]);
  assert.equal(gvc.units[0].files.find((f) => f.file.endsWith('gvc_figaro_observations.json')).new_sha256, '598e05465d5a6b8db6b2d4a5a0ab8861ef6b866906eb45c8f3c32488aae721fe');
  assert.deepEqual(
    ['kind','series','new_observations','revisions','deletions'].map((k) => gvc.units[0].stores[0][k]),
    ['gvc_value_added',35691,535365,0,0],
  );
  assert.deepEqual(DATA_REFRESH_RUNS[gvc.run_id].paths.filter((p) => !newPathAllowed(gvc.run_id, p)), ['src/data/data-refresh/refresh_ledger.jsonl']);
  // 2026-12-02: first ingestion of the bounded energy and EU-funding candidates (owner approval of item A of
  // docs/research-energy-funding/admission_proposal.json): exactly each store and its manifest; raw responses stay archived in docs/.
  for (const [run, unit, dir, store, kind, series, cells] of [
    ['eurostat-energy-20261202', 'eurostat-energy', 'src/data/energy/', 'energy_observations.json', 'energy_balance', 6143, 212849],
    ['eu-funding-20261202', 'eu-funding', 'src/data/eu-funding/', 'eu_funding_observations.json', 'eu_funding_stages', 2277, 16281],
  ]) {
    const e = ledger.find((x) => x.run_id === run);
    assert.deepEqual(e.units.map((u) => u.unit), [unit]);
    assert.deepEqual(e.units[0].files.map((f) => f.file).sort(), [dir + store, dir + store.replace('observations', 'manifest')].sort());
    assert.ok(e.units[0].files.every((f) => f.change === 'added'));
    assert.deepEqual(['kind','series','new_observations','revisions','deletions'].map((k) => e.units[0].stores[0][k]), [kind, series, cells, 0, 0]);
    assert.deepEqual(DATA_REFRESH_RUNS[run].paths.filter((p) => !newPathAllowed(run, p)), ['src/data/data-refresh/refresh_ledger.jsonl']);
  }
  assert.deepEqual(DATA_REFRESH_RUNS['eurostat-fdi-20261128'].paths.filter((p) => !newPathAllowed('eurostat-fdi-20261128', p)), ['src/data/data-refresh/refresh_ledger.jsonl']);
  assert.deepEqual(DATA_REFRESH_RUNS['single-vintage-reference-20261116'].paths.filter((p) => newPathAllowed('single-vintage-reference-20261116', p)), ['public/research-data/annual_single_vintage_reference.json', 'src/data/historical/annual_single_vintage_reference.json']);
  assert.deepEqual(DATA_REFRESH_RUNS['serbia-mfin-20261115'].paths.filter((p) => newPathAllowed('serbia-mfin-20261115', p)), ['public/research-data/serbia/serbia_public_finance_mfin.json', 'src/data/serbia/raw/mfin_bilten_2026_08_table1.extract.json', 'src/data/serbia/serbia_public_finance_mfin.json']);
  const rightsEntry = ledger.find((e) => e.run_id === 'rights-update-20261111');
  assert.equal(rightsEntry.rights_update.source_id, 'src-sors');
  assert.deepEqual(rightsEntry.rights_update.fields.find((f) => f.field === 'raw_redistribution'), { field: 'raw_redistribution', before: 'not_cleared', after: 'cleared_with_conditions' });
});

test('a later run supersedes an earlier run for shared files', () => {
  const [eurostat, serbia] = records();
  const shared = 'src/data/data-coverage/descriptive_data_coverage_audit.json';
  const hashIn = (r) => r.files.find((f) => f.path === shared).sha256;
  assert.equal(approvedDataRefreshFiles([serbia, eurostat]).approved.get(shared), hashIn(serbia));
  assert.equal(approvedDataRefreshFiles([eurostat]).approved.get(shared), hashIn(eurostat));
});

test('fails closed: other paths, unknown runs, permissive flags and hash drift', () => {
  const r = records()[0];
  for (const file of ['src/data/observations/observations.json', 'src/data/high-frequency/snapshots/x.json', 'src/data/macro-drivers/macro_driver_observations.json', 'src/data/release.json']) {
    assert.ok(approvedDataRefreshFiles([{ ...r, files: [...r.files, { path: file, sha256: 'a'.repeat(64) }] }]).problems.length, file);
  }
  assert.ok(approvedDataRefreshFiles([{ ...r, run_id: 'monthly-eurostat-20261120' }]).problems.length);
  for (const flag of ['formal_model_input_change_allowed', 'frozen_snapshot_change_allowed', 'model_change_allowed', 'release_version_change_allowed']) assert.ok(approvedDataRefreshFiles([{ ...r, [flag]: true }]).problems.length, flag);
  const file = r.files[0].path;
  const run = (hash) => checkFrozenFiles({ baselineFiles: { [file]: '1'.repeat(64) }, currentFiles: [file], hashOf: () => hash, amendments: [], dataRefreshes: [r] });
  assert.equal(run(r.files[0].sha256).ok, true);
  assert.equal(run('0'.repeat(64)).ok, false);
  assert.equal(checkFrozenFiles({ baselineFiles: {}, currentFiles: [file], hashOf: () => r.files[0].sha256, amendments: [], dataRefreshes: [r] }).ok, false, 'not a new file');
  assert.deepEqual(unapprovedFrozenChanges(DATA_REFRESH_RUNS['monthly-eurostat-20261019'].paths.join('\n'), BASE), []);
  assert.deepEqual(unapprovedFrozenChanges('src/data/observations/observations.json', BASE), ['src/data/observations/observations.json']);
});

test('the refresh ledger is provenance, not a pin; other references still count', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pins-'));
  fs.mkdirSync(path.join(root, 'src/data/data-refresh'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src/data/models'), { recursive: true });
  const hash = 'b'.repeat(64);
  fs.writeFileSync(path.join(root, 'src/data/data-refresh/refresh_ledger.jsonl'), JSON.stringify({ previous_sha256: hash }) + '\n');
  assert.deepEqual(findHashPins(root, { 'public/x.json': hash })['public/x.json'], []);
  fs.writeFileSync(path.join(root, 'src/data/models/output.json'), JSON.stringify({ input_sha256: hash }));
  assert.deepEqual(findHashPins(root, { 'public/x.json': hash })['public/x.json'], ['src/data/models/output.json']);
});

test('the rebuilt recovery inventory is not a pin; a model output with the same hash still is', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pins-inv-'));
  fs.mkdirSync(path.join(root, 'src/data/data-coverage'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src/data/models'), { recursive: true });
  const hash = 'c'.repeat(64);
  fs.writeFileSync(path.join(root, 'src/data/data-coverage/historical_recovery_inventory.json'), JSON.stringify({ store_sha256: hash }));
  assert.deepEqual(findHashPins(root, { 'src/data/serbia/x.json': hash })['src/data/serbia/x.json'], []);
  fs.writeFileSync(path.join(root, 'src/data/data-coverage/other_manifest.json'), JSON.stringify({ store_sha256: hash }));
  assert.deepEqual(findHashPins(root, { 'src/data/serbia/x.json': hash })['src/data/serbia/x.json'], ['src/data/data-coverage/other_manifest.json']);
});

test('historical recovery: new files only within the declared scope, at exact hashes, and only for a run that allows them', () => {
  const rec = records().find((r) => r.run_id === 'historical-recovery-20261110');
  const { added } = approvedDataRefreshFiles(records());
  assert.ok(added.size > 0);
  const fatsRun = 'eurostat-fats-20261130', tradeRun = 'eurostat-comext-products-20261201', gvcRun = 'eurostat-figaro-gvc-20261202';
  const energyRun = 'eurostat-energy-20261202', fundingRun = 'eu-funding-20261202';
  for (const [p] of added) {
    for (const [run, dir] of [[energyRun, 'src/data/energy/'], [fundingRun, 'src/data/eu-funding/']]) {
      if (p.startsWith(dir)) {
        assert.ok(DATA_REFRESH_RUNS[run].paths.includes(p) && newPathAllowed(run, p), p);
        for (const other of [rec.run_id, fatsRun, tradeRun, gvcRun, energyRun, fundingRun].filter((o) => o !== run)) assert.equal(newPathAllowed(other, p), false, `${other} cannot create ${dir}`);
      } else assert.equal(newPathAllowed(run, p), false, `${run} cannot create other approved data`);
    }
    if (p.startsWith('src/data/energy/') || p.startsWith('src/data/eu-funding/')) continue;
    if (!p.startsWith('src/data/gvc/')) assert.equal(newPathAllowed(gvcRun, p), false, 'GVC cannot create other approved data');
    if (p.startsWith('src/data/gvc/')) {
      assert.ok(DATA_REFRESH_RUNS[gvcRun].paths.includes(p) && newPathAllowed(gvcRun, p), p);
      for (const other of [rec.run_id, fatsRun, tradeRun]) assert.equal(newPathAllowed(other, p), false, `${other} cannot create GVC data`);
    } else if (p.startsWith('src/data/fats/')) {
      assert.ok(DATA_REFRESH_RUNS[fatsRun].paths.includes(p) && newPathAllowed(fatsRun, p), p);
      assert.equal(newPathAllowed(rec.run_id, p), false, 'historical recovery cannot create FATS data');
      assert.equal(newPathAllowed(tradeRun, p), false, 'trade cannot create FATS data');
    } else if (p.startsWith('src/data/trade/')) {
      assert.ok(DATA_REFRESH_RUNS[tradeRun].paths.includes(p) && newPathAllowed(tradeRun, p), p);
      assert.equal(newPathAllowed(rec.run_id, p), false, 'historical recovery cannot create trade data');
      assert.equal(newPathAllowed(fatsRun, p), false, 'FATS cannot create trade data');
    } else {
      assert.ok(NEW_PATH_SCOPE.some((re) => re.test(p)), p);
      assert.equal(newPathAllowed(fatsRun, p), false, 'FATS cannot create other approved data');
      assert.equal(newPathAllowed(tradeRun, p), false, 'trade cannot create other approved data');
    }
  }
  for (const outside of ['public/research-data/trade_product_observations.json', 'src/data/trade/raw/x.json', 'src/data/network/x.json']) assert.equal(newPathAllowed(tradeRun, outside), false, outside);
  for (const outside of ['public/research-data/gvc_figaro_observations.json', 'src/data/gvc/raw/x.json', 'src/data/gvc/other.json', 'src/data/trade/x.json']) assert.equal(newPathAllowed(gvcRun, outside), false, outside);
  for (const outside of ['public/research-data/energy_observations.json', 'src/data/energy/raw/x.json', 'src/data/energy/other.json', 'src/data/eu-funding/eu_funding_observations.json']) assert.equal(newPathAllowed(energyRun, outside), false, outside);
  for (const outside of ['public/research-data/eu_funding_observations.json', 'src/data/eu-funding/raw/x.json', 'src/data/eu-funding/other.json', 'src/data/energy/energy_observations.json']) assert.equal(newPathAllowed(fundingRun, outside), false, outside);
  const newFile = [...added.keys()][0], hash = added.get(newFile);
  const run = (file, h, recs = records()) => checkFrozenFiles({ baselineFiles: {}, currentFiles: [file], hashOf: () => h, amendments: [], dataRefreshes: recs });
  assert.equal(run(newFile, hash).ok, true);
  assert.equal(run(newFile, '0'.repeat(64)).ok, false, 'hash drift');
  for (const outside of ['src/data/observations/new.json', 'src/data/historical/raw/annual/x.json', 'public/research-data/new.json', 'src/data/historical/raw/annual/full/../x.json']) assert.equal(newPathAllowed(rec.run_id, outside), false, outside);
  assert.equal(newPathAllowed('serbia-20261020', newFile), false, 'runs without allow_new_paths cannot add files');
  const other = { ...records().find((r) => r.run_id === 'serbia-20261020'), files: [...records().find((r) => r.run_id === 'serbia-20261020').files, { path: newFile, sha256: hash }] };
  assert.equal(run(newFile, hash, [other]).ok, false, 'a run without allow_new_paths cannot admit a new file');
});

test('ledger correction: a later run supersedes a new file hash in run order, never in file order', () => {
  const recs = records(), inv = 'src/data/data-coverage/historical_recovery_inventory.json';
  const recovery = recs.find((r) => r.run_id === 'historical-recovery-20261110'), correction = recs.find((r) => r.run_id === 'ledger-correction-20261110');
  const hashIn = (r) => r.files.find((f) => f.path === inv).sha256;
  assert.notEqual(hashIn(recovery), hashIn(correction));
  const rights = recs.find((r) => r.run_id === 'rights-update-20261111');
  assert.notEqual(hashIn(correction), hashIn(rights));
  assert.equal(approvedDataRefreshFiles([recovery, correction]).added.get(inv), hashIn(correction));
  assert.equal(approvedDataRefreshFiles([correction, recovery]).added.get(inv), hashIn(correction), 'reversed file order');
  assert.equal(approvedDataRefreshFiles([recovery]).added.get(inv), hashIn(recovery));
  const serbiaRun = recs.find((r) => r.run_id === 'serbia-20261114');
  assert.notEqual(hashIn(rights), hashIn(serbiaRun));
  assert.equal(approvedDataRefreshFiles(recs.filter((r) => r !== serbiaRun)).added.get(inv), hashIn(rights));
  assert.equal(approvedDataRefreshFiles(recs).added.get(inv), hashIn(serbiaRun));
  assert.equal(approvedDataRefreshFiles([rights, correction, recovery]).added.get(inv), hashIn(rights), 'reversed file order, three runs');
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(inv)).digest('hex'), hashIn(serbiaRun));
  for (const id of ['ledger-correction-20261110', 'rights-update-20261111']) for (const p of DATA_REFRESH_RUNS[id].paths) assert.ok(p.endsWith('refresh_ledger.jsonl') || newPathAllowed(id, p), p);
  assert.equal(newPathAllowed('ledger-correction-20261110', 'src/data/observations/new.json'), false);
});
