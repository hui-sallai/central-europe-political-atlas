import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {approvedRefreshHistory,seriesRefreshChanges,observationRefresh,addedPeriodCount,periodRanges}=require('../../src/lib/refreshProvenance.ts');
const {getRefreshManifest}=require('../../src/lib/refreshProvenance.server.ts');
const ledger=fs.readFileSync('src/data/data-refresh/refresh_ledger.jsonl','utf8'),approvals=JSON.parse(fs.readFileSync('docs/legal-security/data_refresh_amendments.json')).refreshes;
test('approved ledger projection reproduces run totals without exposing approval prose or local paths',()=>{
 const runs=approvedRefreshHistory(ledger,approvals);assert.equal(runs.length,12);const fdi=runs.find(r=>r.id==='eurostat-fdi-20261128');assert.equal(fdi.added,35707);assert.deepEqual(fdi.frequencies,['annual']);assert.equal(runs.find(r=>r.id==='single-vintage-reference-20261116').added,882);assert.equal(runs.find(r=>r.id==='historical-recovery-20261110').added,7799);const euro=runs.find(r=>r.id==='monthly-eurostat-20261019'),sors=runs.find(r=>r.id==='serbia-20261020');assert.equal(euro.added,39);assert.equal(euro.revised,252);assert.equal(sors.added,11);assert.equal(sors.revised,27);const sors2=runs.find(r=>r.id==='serbia-20261114');assert.equal(sors2.added,7);assert.equal(sors2.revised,65);
 const fats=runs.find(r=>r.id==='eurostat-fats-20261130');
 assert.equal(fats.added,233362);assert.equal(fats.seriesCount,36277);assert.equal(fats.storeSeriesCount,38234);assert.deepEqual(fats.frequencies,['annual']);
 assert.deepEqual(fats.changes,[],'the compact general refresh history leaves FATS detail to its research view');
 const trade=runs.find(r=>r.id==='eurostat-comext-products-20261201');
 assert.equal(trade.added,681686);assert.equal(trade.revised,0);assert.equal(trade.seriesCount,29924);assert.equal(trade.storeSeriesCount,29924);assert.deepEqual(trade.frequencies,['annual']);
 assert.deepEqual(trade.changes,[],'the compact general refresh history lists no per-series trade detail');
 const gvc=runs.find(r=>r.id==='eurostat-figaro-gvc-20261202');
 assert.equal(gvc.added,535365);assert.equal(gvc.revised,0);assert.equal(gvc.seriesCount,35691);assert.equal(gvc.storeSeriesCount,35691);assert.deepEqual(gvc.frequencies,['annual']);
 assert.deepEqual(gvc.changes,[],'the compact general refresh history lists no per-series FIGARO detail');
 const energy=runs.find(r=>r.id==='eurostat-energy-20261202'),funding=runs.find(r=>r.id==='eu-funding-20261202');
 assert.equal(energy.added,212849);assert.equal(energy.revised,0);assert.equal(energy.storeSeriesCount,6143);assert.deepEqual(energy.frequencies,['annual']);assert.deepEqual(energy.changes,[]);
 assert.equal(funding.added,16281);assert.equal(funding.revised,0);assert.equal(funding.storeSeriesCount,2277);assert.deepEqual(funding.frequencies,['annual / reporting cycle']);assert.deepEqual(funding.changes,[]);
 const text=JSON.stringify(runs);for(const privateField of ['src/data/','approved_by','owner_acceptance','plan_sha256','previous_git_blob','/Users/'])assert.equal(text.includes(privateField),false,privateField);
});
test('approval filtering fails closed for absent approval, wrong plan, rejected or wrong unit',()=>{
 for(const a of [[],approvals.map(a=>({...a,status:'pending'})),approvals.map(a=>({...a,ledger_plan_sha256:'wrong'})),approvals.map(a=>({...a,unit:'wrong'}))])assert.deepEqual(approvedRefreshHistory(ledger,a),[]);
 assert.deepEqual(approvedRefreshHistory('broken\n{}\n',approvals),[]);
});
test('missing counts and old values remain unavailable, not zero-filled or guessed',()=>{
 const r={run_id:'test',applied_at:'2026-10-20',plan_sha256:'plan',units:[{unit:'unit',source_family:'SORS',stores:[{path:'annual',kind:'serbia',revisions:3}],revisions:[{series:'serbia:x:RS',revisions:[{period:'2020',revised:2}]}]}]};
 const result=approvedRefreshHistory(JSON.stringify(r),[{run_id:'test',unit:'unit',status:'owner_approved',ledger_plan_sha256:'plan'}]);assert.equal(result[0].added,null);assert.equal(result[0].revised,3);assert.deepEqual(result[0].changes[0].revisions,[]);
});
test('exact record application dates and revisions never spill over to untouched periods or other layers',()=>{
 const runs=approvedRefreshHistory(ledger,approvals);const x=observationRefresh(runs,'austria','hicp_monthly_index','high_frequency','2026-08');assert.equal(x[0].kind,'revised');assert.equal(x[0].revision.previous,143.39);assert.equal(x[0].revision.revised,143.41);
 assert.deepEqual(observationRefresh(runs,'austria','hicp_monthly_index','high_frequency','1990-01'),[]);assert.deepEqual(seriesRefreshChanges(runs,'austria','hicp_monthly_index','annual_history'),[]);assert.equal(observationRefresh(runs,'austria','hicp_annual_rate','high_frequency','2026-09')[0].kind,'added');
});
test('minimal server projection preserves source-check dates separately and no invented publication date',()=>{
 const m=getRefreshManifest(),s=m.series.find(s=>s.dataset==='serbia_sors_annual'&&s.indicator==='real_gdp_growth'),h=m.series.find(s=>s.dataset==='high_frequency');assert.match(s.checked,/^2026-11-13T/);assert.equal(s.sourceUpdated,null);assert.equal(h.checked,null);assert.equal(h.sourceUpdated,null);
 assert.equal(JSON.stringify(m).includes('raw_file'),false);assert.equal(JSON.stringify(m).includes('src/data/'),false);assert.equal(m.series.some(s=>s.dataset==='serbia_sors_regional'),false);assert.equal(m.series.some(s=>s.dataset==='annual_panel'),false);
});
test('SORS revision units are normalized units, with BIS conversion and restrictions retained',()=>{
 const m=getRefreshManifest(),s=m.series.find(s=>s.dataset==='serbia_sors_annual'&&s.indicator==='exports_goods_services_rsd'),c=m.series.find(s=>s.dataset==='serbia_sors_monthly'&&s.indicator==='cpi_index_2006');assert.equal(s.revisionUnit,'mill. EUR');assert.equal(s.unit,'mill. RSD');assert.ok(s.methods.some(v=>v.includes('BIS')));assert.equal(c.crossCountry,false);assert.deepEqual(c.samples,[]);
});
test('approved ledger correction: corrected window beside the recorded placeholder, per-series detail as ranges, unrecorded is —',()=>{
 const runs=approvedRefreshHistory(ledger,approvals),r=runs.find(r=>r.id==='historical-recovery-20261110');
 assert.deepEqual(r.appliedCorrection,{recorded:'2026-11-10T12:00:00.000Z',notBefore:'2026-11-09T21:09:28.241Z',notAfter:'2026-11-09T21:33:12.000Z',correction:'ledger-correction-20261110'});
 assert.equal(r.applied,'2026-11-09T21:09:28.241Z/2026-11-09T21:33:12.000Z');assert.equal(r.seriesCount,606);assert.equal(r.added,7799);
 assert.equal(r.changes.reduce((n,c)=>n+addedPeriodCount(c),0),7799);
 assert.equal(observationRefresh(runs,'austria','automotive_export_share','annual_history','2014')[0].kind,'added');
 assert.deepEqual(observationRefresh(runs,'austria','automotive_export_share','annual_history','2021'),[]);
 assert.deepEqual(observationRefresh(runs,'austria','automotive_export_share','annual_observations','2014'),[]);
 assert.equal(observationRefresh(runs,'czechia','bilateral_fx_local_per_eur','monthly_history','1999-01')[0].run,'historical-recovery-20261110');
 assert.deepEqual(observationRefresh(runs,'czechia','bilateral_fx_local_per_eur','monthly_history','1999'),[],'period format must match');
 // Without the correction's own approval nothing is corrected and the series count stays unrecorded (—), never 0.
 const plain=approvedRefreshHistory(ledger,approvals.filter(a=>a.run_id!=='ledger-correction-20261110')).find(r=>r.id==='historical-recovery-20261110');
 assert.equal(plain.appliedCorrection,undefined);assert.equal(plain.applied,'2026-11-10T12:00:00.000Z');assert.equal(plain.seriesCount,null);
 const wrongPlan=approvals.map(a=>a.run_id==='ledger-correction-20261110'?{...a,ledger_plan_sha256:'wrong'}:a);
 assert.equal(approvedRefreshHistory(ledger,wrongPlan).find(r=>r.id==='historical-recovery-20261110').seriesCount,null);
 assert.equal(runs.find(r=>r.id==='serbia-20261020').seriesCount,11);
 assert.deepEqual(periodRanges(['2001','2002','2004','1999']),[['1999','1999'],['2001','2002'],['2004','2004']]);
 assert.equal(JSON.stringify(runs).includes('chain_repair'),false);
});
