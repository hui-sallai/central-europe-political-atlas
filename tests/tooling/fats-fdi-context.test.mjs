import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import {parseCsv} from "../../scripts/political-data/czechia/build-ps2025.mjs";

const read = path => readFileSync(new URL("../../"+path,import.meta.url),"utf8");
const {outputText} = ts.transpileModule(read("src/lib/fatsFdiContext.ts"),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext},
});
const {inwardPartnerShares} = await import("data:text/javascript;base64,"+Buffer.from(outputText).toString("base64"));
const store = JSON.parse(read("src/data/fdi/fdi_observations.json"));
test("same-year FDI counterparts reproduce both same-basis world denominators in every independently reconciled comparison",()=>{
  const [header,...lines]=parseCsv(read("docs/research-fats/results/counterpart_vs_controlling_economy.csv"));
  const observations=lines.filter(line=>line.length===header.length);
  assert.equal(observations.length,1427);
  for(const line of observations){
    const r=Object.fromEntries(header.map((h,i)=>[h,line[i]]));
    const result=inwardPartnerShares(store,r.country,Number(r.period),r.economy);
    for(const basis of ["immediate","ultimate"]){
      const p=result[basis], expected=r["fdi_"+basis+"_share_of_inward_position_pct"];
      assert.equal(p.numerator?.status??"no_cell",r["fdi_"+basis+"_status"]);
      assert.equal(p.denominator?.status??"no_cell",r["fdi_"+basis+"_total_status"]);
      if(expected==="") assert.equal(p.share,null);
      else {
        assert.ok(p.share!==null&&Math.abs(p.share-Number(expected))<=0.00500001, [r.country,r.period,basis,r.economy].join(" / "));
        assert.equal(p.numerator.counterp,p.denominator.counterp);
        assert.equal(p.denominator.partner,"WRL_REST");
      }
    }
  }
});
