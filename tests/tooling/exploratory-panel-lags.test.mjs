import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { createRequire, Module } from "node:module";

const require = createRequire(import.meta.url);
const resolve = Module._resolveFilename;
Module._resolveFilename = function (id, ...args) {
  return resolve.call(this, id.startsWith("@/") ? path.resolve("src", id.slice(2)) : id, ...args);
};
require.extensions[".ts"] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, file);

const { comparePanelLags } = require("../../src/lib/exploratoryPanelLags.ts");
const { analyzeExploratoryPanel } = require("../../src/lib/exploratoryPanel.ts");
const { annualExploration } = require("../../src/lib/exploratoryAnnualSample.server.ts");
const data = annualExploration();
function preset(id) {
  const { outcome, predictors, from, to } = data.presets[id];
  return { outcome, explanatory_variables: predictors, countries: [...new Set(data.rows.map(row => row.country))],
    start_year: from, end_year: to, fixed_effects: "country_year", standard_errors: "cluster_country" };
}
const energy = preset("energy");
const production = preset("production");

test("zero lags reproduce the existing exploratory result and diagnostics", () => {
  const existing = analyzeExploratoryPanel(data.rows, energy, true);
  const comparison = comparePanelLags(data.rows, energy, { energy_dependency: 0 }, true);
  assert.deepEqual(comparison.current, existing);
  assert.deepEqual(comparison.lagged, existing);
});

test("calendar lookups accept pre-window years, preserve zero and interrupt at missing keys or cells", () => {
  const rows = [
    { country: "a", year: 2011, values: { x: 8, y: 1 } },
    { country: "a", year: 2012, values: { x: 0, y: 2 } },
    { country: "a", year: 2013, values: { x: 4, y: 1 } },
    { country: "a", year: 2014, values: { x: 3, y: 5 } },
    { country: "a", year: 2016, values: { x: 4, y: 1 } },
    { country: "a", year: 2017, values: { x: null, y: 2 } },
    { country: "a", year: 2018, values: { x: 1, y: 3 } },
  ].reverse();
  const spec = { ...energy, countries: ["a"], start_year: 2013, end_year: 2018, outcome: "y", explanatory_variables: ["x"] };
  const pair = comparePanelLags(rows, spec, { x: 2 }, false);
  assert.equal(pair.current.reason, "approval");
  assert.equal(pair.lagged.result, null);
  const expected = {country:"a", years:[2013,2014], missingYears:[2015,2016,2017,2018]};
  assert.deepEqual(pair.current.sample.byCountry, [expected]);
  assert.deepEqual(pair.current.sample, pair.lagged.sample);
  assert.deepEqual(pair.current.sample.missingByVariable, {y:1,x:4});
  assert.equal(comparePanelLags(rows, spec, {x:2}, true).lagged.reason, "coverage");
  assert.equal(comparePanelLags(rows, spec, {x:3}, true).lagged.reason, "selection");
});

test("distinct FATS frameworks and Poland's industrial unit transition remain visible in lagged support", () => {
  const model = { ...energy, countries:["poland"], start_year:2022, end_year:2025, outcome:"energy_dependency",
    explanatory_variables:["industrial_output_growth"] };
  const pl = comparePanelLags(data.rows, model, {industrial_output_growth:2}, false);
  assert.deepEqual(pl.lagged.sample.byCountry[0].years, [2024]);
  const ebs = { ...production, start_year:2021, end_year:2024, explanatory_variables:["fats_manuf_emp_ebs"] };
  const result = comparePanelLags(data.rows, ebs, {fats_manuf_emp_ebs:2}, true);
  assert.equal(result.lagged.reason,"coverage");
  assert.ok(result.lagged.sample.byCountry.every(c => c.years.every(y => y >= 2023)));
});

test("pooled, country FE and two-way FE reuse each matched country-year for both fits", () => {
  for (const fixed_effects of ["none","country","country_year"]) {
    const pair = comparePanelLags(data.rows, {...production,fixed_effects}, {gvc_backward:2,fats_manuf_emp_pre2021:1}, true);
    assert.deepEqual(pair.current.sample, pair.lagged.sample);
    assert.equal(pair.current.result.diagnostics.observations, 54);
    assert.equal(pair.lagged.result.diagnostics.observations, 54);
    assert.equal(pair.lagged.result.coefficients.length, 2);
    assert.notEqual(pair.current.result.coefficients[0].coefficient,pair.lagged.result.coefficients[0].coefficient);
  }
});

// Independent R references: self-join by country with year offsets, complete.cases on that joined
// table, lm(y ~ X + factor(country) + factor(year)), country score-sum sandwich with CR1/t(G−1).
test("matched actual estimates and clustered uncertainty agree with independent R references", () => {
  function verify(result, variable, expected) {
    const c = result.coefficients.find(term => term.variable === variable);
    const actual = [c.coefficient,c.standard_error,c.ci_95_low,c.ci_95_high];
    actual.forEach((value,i) => assert.ok(Math.abs(value-expected[i]) < 1e-8, variable + " " + value));
  }
  const a = comparePanelLags(data.rows, production, {gvc_backward:2,fats_manuf_emp_pre2021:1}, true);
  verify(a.current.result,"fats_manuf_emp_pre2021",[-0.165615295168,0.137461742359,-0.490660664817,0.159430074482]);
  verify(a.lagged.result,"fats_manuf_emp_pre2021",[0.022203812079,0.234297897879,-0.531822679343,0.576230303501]);
  verify(a.current.result,"gvc_backward",[0.893566707941,0.283986652870,0.222044981437,1.565088434446]);
  verify(a.lagged.result,"gvc_backward",[0.117593439060,0.505268660131,-1.077177088255,1.312363966375]);
  const b = comparePanelLags(data.rows, energy, {energy_dependency:2}, true);
  assert.equal(b.current.sample.included,84);
  assert.deepEqual(b.current.sample,b.lagged.sample);
  verify(b.current.result,"energy_dependency",[-0.078309679721,0.183744451047,-0.493968505783,0.337349146340]);
  verify(b.lagged.result,"energy_dependency",[0.027230499550,0.128245804428,-0.262881665536,0.317342664636]);
});
