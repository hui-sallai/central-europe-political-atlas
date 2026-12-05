import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {createRequire,Module} from 'node:module';
const require=createRequire(import.meta.url),resolve=Module._resolveFilename;
Module._resolveFilename=function(id,...args){return resolve.call(this,id.startsWith('@/')?path.resolve('src',id.slice(2)):id,...args);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,resolveJsonModule:true,esModuleInterop:true}}).outputText,f);
const {partySystemIndices}=require('../../src/lib/partySystemIndices.ts');
const {balancedCountries,sigmaSeries,betaConvergence,williamsonSeries}=require('../../src/lib/convergence.ts');
const {debtDecomposition}=require('../../src/lib/debtDynamics.ts');
const {englishText}=require('../../src/i18n/reviewedText.ts');
const close=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,`${a} ≈ ${b}`);

test('party-system indices follow the textbook formulas', () => {
  // Votes 50/30/20 of 1000; seats 6/4/0 of 10.
  const r=partySystemIndices([{votes:500,seats:6},{votes:300,seats:4},{votes:200,seats:0}],1000,10);
  close(r.enpVotes,1/(0.25+0.09+0.04));
  close(r.enpSeats,1/(0.36+0.16));
  close(r.gallagher,Math.sqrt(0.5*(100+100+400)));
  close(r.votesWithoutSeats,20);
  assert.equal(r.seatLists,2);
});

test('party-system indices refuse incomplete inputs instead of estimating', () => {
  const missingVotes=partySystemIndices([{votes:500,seats:6},{votes:null,seats:4}],1000,10);
  assert.equal(missingVotes.enpVotes,null); assert.equal(missingVotes.gallagher,null); close(missingVotes.enpSeats,1/(0.36+0.16));
  const partialVotes=partySystemIndices([{votes:500,seats:6},{votes:300,seats:4}],1000,10); // lists cover 80% of valid votes
  assert.equal(partialVotes.enpVotes,null);
  const seatsShort=partySystemIndices([{votes:600,seats:6},{votes:400,seats:3}],1000,10);
  assert.equal(seatsShort.enpSeats,null); assert.equal(seatsShort.gallagher,null); assert.ok(seatsShort.enpVotes>1);
  const unrecordedZero=partySystemIndices([{votes:600,seats:10},{votes:400,seats:null}],1000,10);
  close(unrecordedZero.enpSeats,1); close(unrecordedZero.votesWithoutSeats,40);
  assert.equal(partySystemIndices([{votes:600,seats:6},{votes:400,seats:null}],1000,10).enpSeats,null,'unfilled chamber stays unknown');
});

test('sigma and beta convergence use a fixed balanced set', () => {
  const rows=[['a',2000,10],['a',2001,12],['b',2000,20],['b',2001,22],['c',2000,40],['c',2001,41],['d',2001,30]].map(([country,year,value])=>({country,year,value}));
  assert.deepEqual(balancedCountries(rows,2000,2001),['a','b','c']);
  const sigma=sigmaSeries(rows,['a','b','c'],2000,2001);
  assert.equal(sigma.length,2); assert.equal(sigma[0].countries,3); close(sigma[0].maxMinRatio,4);
  const mean=70/3,sd=Math.sqrt(((10-mean)**2+(20-mean)**2+(40-mean)**2)/3); close(sigma[0].cv,sd/mean);
  const beta=betaConvergence(rows,['a','b','c'],2000,2001);
  assert.ok(beta.slope<0,'lower starting levels grew faster');
  assert.equal(betaConvergence(rows,['a','b'],2000,2001),null);
});

test('Williamson index is population weighted and skips incomplete years', () => {
  const rows=[{region:'x',year:2000,value:10,population:1},{region:'y',year:2000,value:20,population:1},{region:'z',year:2000,value:30,population:2},{region:'x',year:2001,value:10,population:1}];
  const series=williamsonSeries(rows,['x','y','z'],[2000,2001]);
  assert.equal(series.length,1);
  const mean=(10+20+60)/4; close(series[0].index,Math.sqrt((0.25*(10-mean)**2+0.25*(20-mean)**2+0.5*(30-mean)**2))/mean);
});

test('debt decomposition is an identity and never differences across layers', () => {
  const m=(pairs)=>new Map(pairs.map(([y,v,l])=>[y,{value:v,layer:l}]));
  const {rows,gaps}=debtDecomposition({
    debt:m([[2019,60,'h'],[2020,70,'h'],[2021,68,'o'],[2022,66,'o']]),
    balance:m([[2020,-5,'h'],[2021,-3,'o'],[2022,-2,'o']]),
    gdpEuro:m([[2020,100,'h'],[2021,105,'o'],[2022,110,'o']]),
    euroSince:1999,
  });
  assert.deepEqual(gaps,[{year:2021,reason:'vintage_seam'}]);
  const [y2020,y2022]=rows;
  close(y2020.change,10); close(y2020.deficit,5); close(y2020.other,5); assert.equal(y2020.growth,null,'no 2019 GDP');
  close(y2022.deficit+y2022.growth+y2022.stockFlow,y2022.change);
  close(y2022.growth,-68*(110/105-1)/(110/105));
  const nonEuro=debtDecomposition({debt:m([[2021,50,'o'],[2022,52,'o']]),balance:m([[2022,-4,'o']]),gdpEuro:m([[2021,100,'o'],[2022,120,'o']]),euroSince:null});
  assert.equal(nonEuro.rows[0].growth,null,'euro-converted GDP is not the debt currency');
});

test('English fallback text loses Chinese punctuation once fully translated', () => {
  assert.equal(englishText('选择指标、2–10 个国家与时期。同口径比较只使用共同观测；定义不一致时可改为描述性并列。'),'Choose an indicator, 2–10 countries and a period. Like-for-like comparisons use common observations only; differing definitions can be shown side by side.');
  assert.doesNotMatch(englishText('规格：正式 baseline v1'),/[：（），；]/);
});

const {ballotPartySystem}=require('../../src/lib/ballotPartySystem.ts');
const {politicalBallotElections}=require('../../src/lib/politicalBallots.ts');
const ballot=(category,geography,totalSeats,rows,shareBasis='valid_votes')=>({category,geography,label:{en:geography,'zh-CN':geography},shareBasis,totalSeats,valid:rows.reduce((t,[v])=>t+v,0),results:rows.map(([votes,seats])=>({votes,seats}))});

test('ballot party-system scope: whole chamber, list tier and constituency mean', () => {
  const whole=ballotPartySystem({totalSeats:10,ballots:[ballot('national','national',10,[[500,6],[300,4],[200,0]])]});
  assert.deepEqual(whole.scope,{kind:'whole_chamber',seats:10});
  close(whole.indices.gallagher,Math.sqrt(0.5*(100+100+400)));
  const tier=ballotPartySystem({totalSeats:12,ballots:[ballot('national','national',10,[[500,6],[300,4],[200,0]]),ballot('minority','m1',2,[[10,1]],'points')]});
  assert.deepEqual(tier.scope,{kind:'list_tier',seats:10,chamberSeats:12});
  // Lists are never merged across constituencies: the mean is taken over per-constituency indices.
  const a=ballot('territorial','t1',2,[[60,1],[40,1]]), b=ballot('territorial','t2',2,[[90,2],[10,0]]);
  const mean=ballotPartySystem({totalSeats:5,ballots:[a,b,ballot('diaspora','abroad',1,[[5,1]])]});
  assert.deepEqual(mean.scope,{kind:'constituency_mean',constituencies:2,seats:4,chamberSeats:5});
  close(mean.indices.enpVotes,(1/(0.36+0.16)+1/(0.81+0.01))/2);
  close(mean.indices.votesWithoutSeats,(0+10)/2);
  // One constituency without complete votes leaves the mean undefined.
  const broken=ballot('territorial','t3',2,[[null,1],[40,1]]);
  assert.equal(ballotPartySystem({totalSeats:6,ballots:[a,b,broken]}).indices.enpVotes,null);
  assert.equal(ballotPartySystem({totalSeats:2,ballots:[ballot('minority','m1',2,[[10,1],[5,1]],'points')]}),null);
});

test('ballot party-system indices on admitted records', () => {
  const at=politicalBallotElections('austria').find(e=>e.id==='el-at-nr-2019-09-29');
  close(ballotPartySystem(at).indices.gallagher,1.89,0.01);
  const si=ballotPartySystem(politicalBallotElections('slovenia').find(e=>e.id==='el-si-dz-2022-04-24'));
  assert.deepEqual(si.scope,{kind:'list_tier',seats:88,chamberSeats:90});
  close(si.indices.votesWithoutSeats,24.06,0.01);
  const hr=ballotPartySystem(politicalBallotElections('croatia').find(e=>e.id==='el-hr-sabor-2024-04-17'));
  assert.equal(hr.scope.kind,'constituency_mean');
  assert.equal(hr.constituencies.length,10);
  close(hr.indices.gallagher,hr.constituencies.reduce((t,c)=>t+c.indices.gallagher,0)/10);
  for (const c of ['austria','croatia','romania','slovenia']) for (const e of politicalBallotElections(c)) assert.notEqual(ballotPartySystem(e)?.indices.enpVotes ?? null,null,e.id);
});
