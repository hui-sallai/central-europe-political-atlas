import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const file = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const manifestText = file('src/data/fats/fats_manifest.json');
const manifest = JSON.parse(manifestText);
const canonical = file('src/data/fats/fats_observations.json');
const doc = JSON.parse(canonical);
const reference = JSON.parse(file('docs/research-fats/verification/runtime-calculation-reference.json'));
const readModule = async () => {
  const source = file('src/lib/fatsResearch.ts').replace("import('../data/fats/fats_manifest.json')",
    'Promise.resolve({default:' + manifestText + '})');
  const {outputText} = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
};
const {decodeFatsResearch,fatsYears,fatsIndustries,fatsObservation,fatsEgiReference,fatsSource,fatsConnect,
  fatsControllers,fatsCommonYears,fatsControllerObservation,loadFatsResearch} = await readModule();
const store = decodeFatsResearch(doc,manifest);
const frameworks = ['ifats_fats','ifats_ebs'];
const measure = {ENT_NR:'enterprises',V11110:'enterprises',EMP_NR:'employment',V16110:'employment',
  AV_MEUR:'value_added',V12150:'value_added',NETTUR_MEUR:'turnover',V12110:'turnover'};
const sha = x => createHash('sha256').update(x).digest('hex');
const amount = cell => cell?.value == null ? '' : String(cell.value);
const share = value => value === null ? '' : String(Math.floor(value * 1e6 + .314159));
function compareFingerprints(groups,prefix) {
  const expected = Object.fromEntries(Object.entries(reference.groups).filter(([id])=>id.startsWith(prefix+'/')));
  assert.deepEqual(Object.keys(groups).sort(),Object.keys(expected).sort());
  for (const [id,rows] of Object.entries(groups)) {
    assert.deepEqual({rows:rows.length,sha256:sha(rows.sort().join('\n')+'\n')},expected[id],id);
  }
}

test('all admitted core shares, source flags, population checks, eligibility and temporal links reproduce the independent archive audit',()=>{
  const groups = {};
  assert.equal(sha(canonical),reference.candidate_sha256);
  for (const framework of frameworks) for (const [geo,country] of Object.entries(store.countries)) {
    for (const industry of fatsIndustries(store,framework)) for (const metric of ['enterprises','employment','value_added','turnover']) {
      let previous = null;
      for (const year of fatsYears(framework)) {
        const r = fatsObservation(store,{framework,industry,measure:metric},country,year);
        if (r.numerator || r.denominator) {
          const fields = [framework,geo,year,industry,(r.numerator ?? r.denominator).variable,r.numerator?.id,r.denominator?.id,
            r.numerator?.flag,r.denominator?.flag,amount(r.numerator),amount(r.denominator),share(r.share),r.population,
            r.populationWorld?.id,r.sbs?.id,r.eligibility,fatsConnect(previous,r) ? 'True' : 'False'];
          (groups['core/'+framework+'/'+geo] ??= []).push(fields.join('\t'));
        }
        previous = r;
      }
    }
  }
  compareFingerprints(groups,'core');
});

test('all bounded individual-controller numerator and denominator IDs, flags, and shares reproduce the raw-source reference',()=>{
  const groups = {}, names = doc.dictionaries;
  for (const a of doc.rows) {
    const q = names.query_id[a[0]],geo = names.geo[a[1]],year = +names.period[a[2]],industry = names.nace[a[3]],
      variable = names.indicator_code[a[4]],controller = names.c_ctrl[a[5]],source = manifest.queries[q];
    if (!['activ_controlling','ctrl_detail','g1a08_controlling_a','g1a08_controlling_b','g1b08_detail'].includes(q) ||
        manifest.tables[source.table].controlling_economies[controller]?.kind !== 'single_economy') continue;
    const r = fatsControllerObservation(store,{framework:source.layer,measure:measure[variable],industry,controller},store.countries[geo],year,q);
    assert.ok(r.numerator,q+':'+geo+':'+year+':'+industry+':'+variable+':'+controller);
    (groups['controller/'+q+'/'+geo] ??= []).push([r.numerator.id,r.denominator?.id,r.table,variable,r.numerator.flag,
      r.denominator?.flag,amount(r.numerator),amount(r.denominator),share(r.share)].join('\t'));
  }
  compareFingerprints(groups,'controller');
});

test('actual country subsets, exact and qualified data, Poland and Serbia, original controller and source scope',()=>{
  const core = {framework:'ifats_ebs',industry:'B-S_X_O_S94',measure:'employment'};
  const all = Object.values(store.countries);
  assert.deepEqual(fatsCommonYears(store,core,all).published,[2021,2022,2023,2024]);
  assert.deepEqual(fatsCommonYears(store,core,all).strict,[]);
  assert.deepEqual(fatsCommonYears(store,core,['hungary','czechia']).strict,[2021,2022,2023,2024]);
  const ind = {...core,industry:'C29_C30'};
  assert.deepEqual(fatsCommonYears(store,ind,['hungary','czechia']).strict,[]);
  assert.ok(fatsCommonYears(store,ind,['hungary','czechia']).qualified.length);
  assert.deepEqual(fatsCommonYears(store,core,['xx']).absolute,[]);
  assert.deepEqual(fatsCommonYears(store,core,['hungary','hungary']).published,[]);
  const old = {...core,framework:'ifats_fats',industry:'B-N_S95_X_K'};
  assert.equal(fatsObservation(store,old,'serbia',2019).reason,'country_outside_framework');
  const pl = fatsObservation(store,old,'poland',2020);
  assert.equal(pl.eligibility,'definition_or_population_mismatch');
  assert.equal(pl.share.toFixed(2),'30.87');
  assert.equal(fatsEgiReference(store,'poland',2020,'employment').value,20.13);
  assert.equal(fatsEgiReference(store,'poland',2020,'EMP_PCH_PRE'),null);
  assert.equal(fatsConnect(pl,fatsObservation(store,core,'poland',2021)),false);
  assert.deepEqual(fatsControllers(store,{...core,measure:'turnover'},all),[]);
  assert.ok(fatsControllers(store,core,['hungary']).includes('KR'));
  assert.ok(!fatsControllers(store,core,all).includes('EUR'));
  assert.equal(fatsObservation(store,{...core,controller:'EUR'},'hungary',2024).share,null);
  assert.equal(fatsSource(store,pl.query).sha256,manifest.queries[pl.query].sha256);
  assert.equal(fatsSource(store,pl.query).table,'fats_g1a_08');
});

test('columnar validation rejects malformed schemas, duplicate identities, negative, boolean and fractional indices, and disclosure of withheld cells',()=>{
  const single = {...doc,rows:[doc.rows[0]],record_count:1};
  const metadata = {...manifest,normalized_store:{...manifest.normalized_store,records:1}};
  for (const edit of [
    d=>{d.schema_version='future';},
    d=>{d.columns.reverse();},
    d=>{d.dictionaries.geo=[...d.dictionaries.geo,d.dictionaries.geo[0]];},
    d=>{d.rows[0].pop();},
    ...[-1,999,true,0.5,'0'].map(i=>d=>{d.rows[0][0]=i;}),
    d=>{d.rows[0][6]=true;},
    d=>{d.rows[0][6]=Infinity;},
    d=>{d.rows[0][6]=0;d.rows[0][7]=d.dictionaries.obs_flag.indexOf('bd|C');},
  ]) {
    const d=structuredClone(single); edit(d);
    assert.throws(()=>decodeFatsResearch(d,metadata),/Invalid Eurostat/);
  }
  const duplicate={...doc,rows:[doc.rows[0],doc.rows[0]],record_count:2};
  assert.throws(()=>decodeFatsResearch(duplicate,{...manifest,normalized_store:{...manifest.normalized_store,records:2}}));
});

test('an unsuccessful on-demand request clears its cache; a valid concurrent retry downloads and decodes only once',async t=>{
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{
    calls++;
    if(calls===1) return new Response('',{status:404});
    if(calls===2) return new Response('{}');
    return new Response(canonical);
  });
  await assert.rejects(loadFatsResearch(),/unavailable/);
  await assert.rejects(loadFatsResearch(),/Invalid/);
  const [a,b]=await Promise.all([loadFatsResearch(),loadFatsResearch()]);
  assert.equal(a,b); assert.equal(calls,3);
});
