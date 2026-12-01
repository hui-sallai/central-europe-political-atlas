import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const data = read('src/data/trade/trade_product_observations.json');
const doc = JSON.parse(data);
const manifestText = read('src/data/trade/trade_manifest.json');
const manifest = JSON.parse(manifestText);
const credit = read('public/research-data/trade_product_attribution.json');
const attribution = JSON.parse(credit);
const independent = JSON.parse(read('docs/research-trade-structure/verification/admitted-runtime-reference.json'));

function moduleUrl(source) {
  const { outputText } = ts.transpileModule(source, {compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
  }});
  return 'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64');
}
const storeUrl = moduleUrl(read('src/lib/tradeProductStore.ts').replace(
  "import('../data/trade/trade_manifest.json')", 'Promise.resolve({default:' + manifestText + '})'));
const researchUrl = moduleUrl(read('src/lib/tradeProductResearch.ts').replaceAll(
  /(['"])\.\/tradeProductStore\1/g, JSON.stringify(storeUrl)));
const api = await import(researchUrl);
const { decodeTradeProducts, loadTradeProducts, tradeCell } = await import(storeUrl);
const store = decodeTradeProducts(doc, manifest, attribution);
const reporters = 'AT CZ DE HR HU PL RO SI SK XS'.split(' ');
const chapters = Array.from({length:97}, (_,i)=>i+1).filter(n=>n!==77).map(n=>String(n).padStart(2,'0'));
const yearRange = Array.from({length:24}, (_,i)=>2002+i);
function get(metric, reporter, year, product, options={}) {
  return api.tradeResult(store, {
    classification:'hs2', product, flow:'exports', partner:'WORLD', metric, ...options,
  }, reporter, year);
}
const scaled = n => n == null ? '' : String(Math.floor(n * 1_000_000 + .314159));

function fingerprints() {
  const groups = new Map();
  return {
    add(name, ...fields) {
      if (!groups.has(name)) groups.set(name, {count:0, hash:createHash('sha256')});
      const group = groups.get(name);
      group.count++;
      group.hash.update(fields.join('|')+'\n');
    },
    verify() {
      for (const [name, group] of groups) {
        assert.deepEqual({count:group.count, sha256:group.hash.digest('hex')}, independent.checks[name], name);
      }
    },
  };
}

function intervalFields(result) {
  if (!result.interval) return ['', '', '', ''];
  const {lower,upper,coverage,residual,approximationEligible} = result.interval;
  assert.ok(0 <= lower && lower <= upper && upper <= 1 + Number.EPSILON);
  assert.ok(coverage >= 0 && residual >= 0 && Math.abs(coverage + residual - 1) < 1e-12);
  assert.equal(approximationEligible, residual <= .05);
  return [lower,upper,coverage,residual].map(scaled);
}

test('all reporter-flow gates and product-concentration intervals reproduce the independent admitted-data census', () => {
  const checked = fingerprints();
  for (const r of reporters) for (const y of yearRange) for (const f of ['exports','imports']) {
    const gate = api.tradeHs2Gate(store,r,f,y);
    checked.add('gates',r,y,f,Number(gate.published),Number(gate.eligible));
    checked.add('product_hhi',r,y,f,...intervalFields(get('product_hhi',r,y,'TOTAL',{flow:f})));
  }
  checked.verify();
});

test('both regional-reference indices require every member product, accept actual zeroes and preserve missing results', () => {
  const checked = fingerprints();
  for (const y of yearRange) for (const product of chapters) {
    for (const metric of ['eu27_rca','atlas10_rca']) for (const r of reporters) {
      const result = get(metric,r,y,product);
      checked.add(metric,y,product,r,scaled(result.value));
      checked.add(metric+'_reporter_weight',y,product,r,scaled(result.reporterContributionPct));
    }
  }
  checked.verify();
  assert.equal(get('eu27_rca','XS',2009,'84').eligible,false);
  assert.equal(get('atlas10_rca','DE',2009,'84').value,null);
  for (const product of ['TOTAL','99']) assert.equal(get('eu27_rca','HU',2025,product).value,null);
});

test('national and partner shares, balances, partner intervals and strategic EUR/kg results match the independent reference', () => {
  const checked = fingerprints();
  const d = doc.dictionaries;
  for (const packed of doc.rows) {
    const [qi,ri,pi,ci,fi,ii,yi] = packed;
    const q=d.query_id[qi];
    if (q==='hs2_eu27_reference' || d.indicator[ii]!=='VALUE_EUR') continue;
    const cls = q.startsWith('hs2_bilateral_') ? 'hs2' : q.startsWith('strategic_') ? 'hs46' :
      q==='cpa_structure' ? 'cpa' : 'bec4';
    const r=d.reporter[ri], y=Number(d.period[yi]), flow=d.flow[fi], c=d.product[ci];
    const options={classification:cls,flow};
    const p=d.partner[pi];
    if (p!=='WORLD') {
      const result=get('partner_share',r,y,c,{...options,partner:p});
      checked.add('partner_shares/'+cls,r,y,flow,c,p,scaled(result.value));
      continue;
    }
    if (flow==='exports') checked.add('balances/'+cls,r,y,c,get('balance',r,y,c,options).value ?? '');
    checked.add('shares/'+cls,r,y,flow,c,scaled(get('product_share',r,y,c,options).value));
    checked.add('partner_hhi/'+cls,r,y,flow,c,...intervalFields(get('partner_hhi',r,y,c,options)));
    if (cls==='hs46') checked.add('unit_values',r,y,flow,c,scaled(get('unit_value',r,y,c,options).value));
  }
  checked.verify();
});

test('every admitted raw level retains its source identity, EUR or kg unit, and genuine zero status', () => {
  const d=doc.dictionaries;
  let publishedZeroes=0;
  for (const [qi,ri,pi,ci,fi,ii,yi,value,flag] of doc.rows) {
    const q=d.query_id[qi], r=d.reporter[ri], p=d.partner[pi], c=d.product[ci];
    const f=d.flow[fi], u=d.indicator[ii], y=Number(d.period[yi]);
    const expectedId=[q,r,p,c,f==='exports'?'2':'1',u,y].join(':');
    let cell;
    if (q==='hs2_eu27_reference') {
      cell=tradeCell(store,q,r,p,c,f,u,y);
    } else {
      const classification=q.startsWith('hs2_bilateral_') ? 'hs2' : q.startsWith('strategic_') ? 'hs46' :
        q==='cpa_structure' ? 'cpa' : 'bec4';
      const result=get(u==='VALUE_EUR'?'value':'mass',r,y,c,{classification,partner:p,flow:f});
      assert.equal(result.value,value,expectedId);
      assert.equal(result.unit,u==='VALUE_EUR'?'EUR':'kg',expectedId);
      assert.equal(result.status,value===0?'published_zero':'published',expectedId);
      [cell]=result.inputs;
    }
    assert.equal(cell?.id,expectedId);
    assert.equal(cell.value,value,expectedId);
    assert.equal(d.source_flag[flag],null,expectedId);
    if (value===0) publishedZeroes++;
  }
  assert.equal(publishedZeroes,independent.counts.zeroes);
});

test('500 archived share rows retain both exact source IDs and the published inputs and values', () => {
  const [header,...rows]=read('docs/research-trade-structure/results/product_shares_hs2.csv').trimEnd().split('\n');
  const columns = header.split(',');
  for (let i=0;i<500;i++) {
    const fields = rows[Math.floor(i*(rows.length-1)/499)].split(',');
    const row = Object.fromEntries(columns.map((key,index)=>[key,fields[index]]));
    const {inputs,value} = get('product_share',row.reporter,Number(row.year),row.product,{flow:row.flow});
    assert.ok(value !== null && Math.abs(value-Number(row.share_pct)) <= 0.000000501);
    assert.deepEqual(inputs.map(i=>[i.id,i.value]),[
      [row.numerator_id,Number(row.value_eur)],[row.denominator_id,Number(row.total_eur)],
    ]);
  }
});

test('product, year, territory and mass restrictions preserve missingness and source-specific coverage', () => {
  const cases=[
    ['value','HU',2025,'01',{partner:'CN'}],
    ['value','HU',2025,'850760',{classification:'hs46',partner:'CH'}],
    ['mass','HU',2025,'850760',{classification:'hs46',partner:'CN'}],
    ['value','XS',2025,'111',{classification:'bec4'}],
    ['value','CZ',2016,'870380',{classification:'hs46'}],
    ['value','HU',2011,'850760',{classification:'hs46'}],
    ['value','BE',2025,'84',{}],
    ['value','HU',2025,'291',{classification:'cpa',partner:'CN'}],
    ['product_share','HU',2025,'84',{partner:'CN'}],
    ['product_hhi','HU',2025,'84',{partner:'DE'}],
  ];
  for (const args of cases) assert.equal(get(...args).value,null,args.join(':'));
  const zero=get('value','SK',2006,'2709',{classification:'hs46'});
  assert.equal(zero.value,0);
  assert.ok(zero.inputs.some(i=>i.value===0 && i.id==='strategic_exports_1:SK:WORLD:2709:2:VALUE_EUR:2006'));
  assert.equal(get('value','XS',2009,'84').eligible,false);
});

test('decoder checks schema, source metadata, dictionary membership, row indices and duplicate full identities', () => {
  const decode = (candidate, m=manifest, a=attribution) => decodeTradeProducts(candidate,m,a);
  assert.throws(()=>decode({...doc,schema_version:'future'}));
  assert.throws(()=>decode({...doc,rows:doc.rows.slice(1)}));
  assert.throws(()=>decode(doc,{}));
  assert.throws(()=>decode(doc,manifest,{}));
  const axes = {...doc.dictionaries, query_id:[...doc.dictionaries.query_id,doc.dictionaries.query_id[0]]};
  assert.throws(()=>decode({...doc,dictionaries:axes}));
  const first=doc.rows[0];
  const changeFirst = replacement => {
    doc.rows[0]=replacement;
    try { assert.throws(()=>decode(doc)); } finally { doc.rows[0]=first; }
  };
  changeFirst(doc.rows[1]);
  for (const invalid of [-1,.5,true,'0',doc.dictionaries.reporter.length]) {
    const row=[...first];row[1]=invalid;changeFirst(row);
  }
  for (const invalid of [-1,null,Number.NaN,Number.POSITIVE_INFINITY]) {
    const row=[...first];row[7]=invalid;changeFirst(row);
  }
});

test('loader checks status and digest before decoding, recovers from failure, and reuses a single pending request', async t => {
  let mode='unavailable';
  let dataCalls=0,creditCalls=0;
  t.mock.method(globalThis,'fetch',async url=>{
    if (String(url).endsWith('/trade_product_attribution.json')) {
      creditCalls++;return new Response(mode==='wrong-credit' ? '{}' : credit);
    }
    assert.ok(String(url).endsWith('/trade_product_observations.json'));
    dataCalls++;
    if (mode==='unavailable') return new Response(null,{status:503});
    if (mode==='wrong-bytes') return new Response(data.slice(0,-1)+'!');
    return new Response(data);
  });
  await assert.rejects(loadTradeProducts());
  mode='wrong-bytes';
  await assert.rejects(loadTradeProducts(),/checksum/i);
  mode='wrong-credit';
  await assert.rejects(loadTradeProducts(),/checksum/i);
  mode='ok';
  const first=loadTradeProducts(), second=loadTradeProducts();
  assert.equal(first,second);
  const loaded=await first;
  assert.equal(await loadTradeProducts(),loaded);
  assert.equal(dataCalls,4);
  assert.equal(creditCalls,4);
});

test('the 1,800 same-year CPA/NACE/FDI selections preserve independent sector scopes, source cells and PR 15 eligibility', async () => {
  const fatsUrl=moduleUrl(read('src/lib/fatsResearch.ts'));
  const fdiUrl=moduleUrl(read('src/lib/fdiResearch.ts'));
  const contextSource=read('src/lib/tradeProductContext.ts')
    .replace('"./fatsResearch"',JSON.stringify(fatsUrl)).replace('"./fdiResearch"',JSON.stringify(fdiUrl))
    .replace('"./tradeProductResearch"',JSON.stringify(researchUrl));
  const { tradeSectorBridge, comextControllerPartner }=await import(moduleUrl(contextSource));
  const { decodeFatsResearch }=await import(fatsUrl);
  const fats=decodeFatsResearch(JSON.parse(read('src/data/fats/fats_observations.json')), JSON.parse(read('src/data/fats/fats_manifest.json')));
  const fdi=JSON.parse(read('src/data/fdi/fdi_observations.json'));
  const checked=fingerprints();
  const products=['20','21','26','27','272','28','29','291','293','30'];
  for (const r of reporters) for (let year=2008;year<=2025;year++) for (const cpa of products) {
    const pair=tradeSectorBridge(store,fats,fdi,store.reporters[r],year,cpa);
    checked.add('bridge_activity',r,year,cpa,pair.nace,pair.activityCode ?? '',pair.activity?.id ?? '',
      scaled(pair.activity?.value),pair.activity?.status ?? '');
    for (const [measure,field] of [['employment','employment'],['value_added','valueAdded']]) {
      const result=pair[field];
      checked.add('bridge_'+measure,r,year,cpa,result.numerator?.id ?? '', result.denominator?.id ?? '',
        result.numerator?.flag ?? '',result.denominator?.flag ?? '',scaled(result.share),result.eligibility);
      if (['272','291','293'].includes(cpa)) assert.equal(pair.broaderActivity,true);
    }
    for (const name of ['imports','exports']) {
      const value=pair[name];
      if (value.value!==null) {
        assert.deepEqual(value.inputs.map(i=>[i.query,i.reporter,i.year,i.flow,i.partner,i.product]),[
          ['cpa_structure',r,year,name,'WORLD',cpa],['cpa_structure',r,year,name,'WORLD','TOTAL'],
        ]);
      }
    }
  }
  checked.verify();
  assert.equal(comextControllerPartner('CN_X_HK'),'CN');
  assert.equal(comextControllerPartner('RS'),'XS');
  assert.equal(comextControllerPartner('UK'),'GB');
});

test('common periods follow exact reporter, code, flow, customs concept and reference observations', () => {
  const selection={metric:'product_share',classification:'hs2',flow:'exports',product:'84',partner:'WORLD'};
  const common=(sel,countries)=>api.tradeCommonYears(store,{...selection,...sel},countries);
  assert.deepEqual(common({},reporters),yearRange.filter(y=>y>=2010));
  assert.deepEqual(common({},['czechia','hungary','austria']),yearRange);
  assert.deepEqual(common({classification:'hs46',product:'850760'},['czechia','hungary']),yearRange.filter(y=>y>=2012));
  assert.deepEqual(common({classification:'bec4',product:'111'},['germany','serbia']),[]);
  assert.deepEqual(common({classification:'hs46',product:'850760'},['HU','not-a-reporter']),[]);
  assert.deepEqual(common({metric:'partner_share',flow:'imports',partner:'CN'},['DE','XS']),[]);
  assert.deepEqual(common({metric:'partner_share',flow:'imports',partner:'DE'},['HU','CZ']),yearRange.filter(y=>y>2004));
  for (const boundary of [2007,2012,2017,2022]) {
    assert.equal(api.tradeHistoryBreak('hs2','HU',boundary-1,boundary),true);
    assert.equal(api.tradeHistoryBreak('hs46','HU',boundary-1,boundary),true);
  }
  assert.equal(api.tradeHistoryBreak('cpa','HU',2016,2017),false);
  assert.equal(api.tradeHistoryBreak('hs2','XS',2009,2010),true);
});

test('historical change uses common published named chapters inside one edition and verifies both endpoint coverages', () => {
  const checked=fingerprints();
  for (const r of reporters) for (const f of ['exports','imports']) {
    for (const start of yearRange) for (const end of yearRange.filter(y=>y>start)) {
      const result=api.tradeStructureChange(store,r,f,start,end);
      const fields=result.index===null ? ['','','',''] : [scaled(result.index),
        scaled(result.fromCoveragePct),scaled(result.toCoveragePct),result.products.join(',')];
      checked.add('structural_change',r,f,start,end,...fields);
    }
  }
  checked.verify();
  assert.equal(get('value','SI',2022,'93').reason,'missing_cell');
  assert.equal(get('eu27_rca','DE',2022,'93').reason,'reference_incomplete');
  assert.equal(get('atlas10_rca','DE',2022,'93').reason,'reference_incomplete');
  assert.equal(api.tradeStructureChange(store,'SI','exports',2022,2023).products.includes('93'),false);
});

test('over-coverage is rejected without clamping or inventing a residual', () => {
  const q='hs2_bilateral_DE', d=doc.dictionaries;
  const matching=doc.rows.filter(row=>d.query_id[row[0]]===q && d.product[row[3]]==='84' &&
    d.flow[row[4]]==='exports' && d.indicator[row[5]]==='VALUE_EUR' && d.period[row[6]]==='2025');
  const cn=matching.find(row=>d.partner[row[2]]==='CN'), world=matching.find(row=>d.partner[row[2]]==='WORLD');
  assert.ok(cn && world);
  const original=cn[7];
  let mutated;
  try {
    cn[7]=world[7]+1;
    mutated=decodeTradeProducts(doc,manifest,attribution);
  } finally { cn[7]=original; }
  const base={classification:'hs2',flow:'exports',product:'84'};
  const hhi=api.tradeResult(mutated,{...base,partner:'WORLD',metric:'partner_hhi'},'DE',2025);
  assert.equal(hhi.reason,'scope_exceeds_total');
  assert.equal(hhi.interval,undefined);
  const share=api.tradeResult(mutated,{...base,partner:'CN',metric:'partner_share'},'DE',2025);
  assert.equal(share.reason,'scope_exceeds_total');
  assert.equal(share.value,null);
});
