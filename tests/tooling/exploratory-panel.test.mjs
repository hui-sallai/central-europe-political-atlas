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
const { analyzeExploratoryPanel } = require("../../src/lib/exploratoryPanel.ts");

// Synthetic unbalanced design for testing only. x is deliberately correlated with both effects.
const countries = Array.from({ length: 9 }, (_, i) => "fixture-" + i);
const rows = countries.flatMap((country, i) => Array.from({ length: 11 }, (_, j) => {
  const x = i * 0.6 - j * 0.7 + Math.sin(i - 3 * j);
  const y = 2 * x + i * 2 + j * 0.7 + Math.cos(i * 5 + j);
  return { country, year: 2000 + j, values: { x, y } };
}).filter((_, j) => (2 * i + j) % 6 !== 2));
const spec = { countries, start_year: 2000, end_year: 2010, outcome: "y", explanatory_variables: ["x"] };

function residualize(values, effects) {
  // Frisch–Waugh–Lovell reference using converged alternating projections on the observed rows.
  const groups = effects.map(effect => Map.groupBy(rows.keys(), i => effect === "intercept" ? "" : rows[i][effect]));
  const residuals = [...values];
  for (let sweep = 0; sweep < 1000; sweep++) {
    let largest = 0;
    for (const partition of groups) for (const indices of partition.values()) {
      const mean = indices.reduce((sum, i) => sum + residuals[i], 0) / indices.length;
      largest = Math.max(largest, Math.abs(mean));
      for (const i of indices) residuals[i] -= mean;
    }
    if (largest < 1e-13) return residuals;
  }
  assert.fail("Unbalanced reference projections did not converge");
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `expected ${expected}, observed ${actual}`);
}

for (const fixed_effects of ["none", "country", "country_year"]) {
  const effects = fixed_effects === "none" ? ["intercept"] : fixed_effects === "country" ? ["country"] : ["country", "year"];
  for (const standard_errors of ["cluster_country", "robust"]) {
    test(`unbalanced complete-case ${fixed_effects} / ${standard_errors} matches partial regression and sandwich reference`, () => {
      const x = residualize(rows.map(row => row.values.x), effects);
      const y = residualize(rows.map(row => row.values.y), effects);
      const xtx = x.reduce((sum, v) => sum + v * v, 0);
      const slope = x.reduce((sum, v, i) => sum + v * y[i], 0) / xtx;
      const scores = x.map((v, i) => v * (y[i] - v * slope));
      const n = rows.length;
      const k = 2 + (effects.includes("country") ? countries.length - 1 : 0) + (effects.includes("year") ? 10 : 0);
      const clustered = standard_errors === "cluster_country";
      const clusterScores = countries.map(country => scores.reduce((sum, v, i) => sum + (rows[i].country === country ? v : 0), 0));
      const meat = (clustered ? clusterScores : scores).reduce((sum, v) => sum + v * v, 0);
      const scale = clustered ? (9 / 8) * (n - 1) / (n - k) : n / (n - k);
      const se = Math.sqrt(scale * meat) / xtx;
      const analysis = analyzeExploratoryPanel(rows, { ...spec, fixed_effects, standard_errors }, true);
      assert.equal(analysis.reason, null);
      const { result, sample } = analysis;
      const coefficient = result.coefficients[0];
      close(coefficient.coefficient, slope);
      close(coefficient.standard_error, se);
      const critical = clustered ? 2.306004135204166 : 1.96; // two-sided t, df=8, or asymptotic normal
      close(coefficient.ci_95_low, slope - critical * se);
      close(coefficient.ci_95_high, slope + critical * se);
      assert.equal(result.diagnostics.degrees_of_freedom, clustered ? 8 : null);
      assert.equal(Boolean(result.diagnostics.cluster_warning), clustered);
      assert.equal(sample.included, rows.length);
      assert.equal(sample.expected, 99);
    });
  }
}

test("per-country years, missing variables, true zero and descriptive preview before approval", () => {
  const damaged = rows.map((row, i) => ({
    ...row, values: { ...row.values, x: i === 0 ? null : i === 1 ? 0 : row.values.x, y: i === 2 ? NaN : row.values.y },
  }));
  const { sample, reason, result } = analyzeExploratoryPanel(damaged, spec, false);
  assert.equal(result, null);
  assert.equal(reason, "approval");
  assert.equal(sample.included, rows.length - 2);
  assert.equal(sample.missingByVariable.x, 99 - rows.length + 1);
  assert.equal(sample.missingByVariable.y, 99 - rows.length + 1);
  assert.ok(sample.byCountry[0].years.includes(rows[1].year));
  assert.ok(sample.byCountry[0].missingYears.includes(rows[0].year));
  assert.ok(sample.byCountry[0].missingYears.includes(rows[2].year));
});
test("reject insufficient country/year coverage, duplicate keys and collinear regressors", () => {
  const selected = { ...spec, fixed_effects: "country_year", standard_errors: "cluster_country" };
  assert.equal(analyzeExploratoryPanel(rows, { ...selected, countries: countries.slice(0, 7) }, true).reason, "coverage");
  assert.equal(analyzeExploratoryPanel(rows, { ...selected, start_year: 2004 }, true).reason, "coverage");
  assert.equal(analyzeExploratoryPanel([...rows, rows[0]], selected, true).reason, "selection");
  const duplicate = rows.map(row => ({ ...row, values: { ...row.values, copy: row.values.x } }));
  assert.equal(analyzeExploratoryPanel(duplicate, { ...selected, explanatory_variables: ["x", "copy"] }, true).reason, "rank");
});

test("admitted production and energy presets agree with independent R lm and country CR1 intervals", () => {
  // R 4.6.1: lm(y ~ predictors + factor(country) + factor(year)) on complete country-years.
  // CR1 = (X'X)^−1 (sum_g X'g e_g e'g Xg) (X'X)^−1 * G/(G−1) * (n−1)/(n−k).
  const data = require("../../src/lib/exploratoryAnnualSample.server.ts").annualExploration();
  const expected = {
    production: {
      n: 68, clusters: 8,
      terms: {
        fats_manuf_emp_pre2021: [0.0371206533893, 0.194478555987, -0.422748056512, 0.496989363291],
        gvc_backward: [0.2051371421738, 0.475967689274, -0.920347598857, 1.330621883205],
      },
    },
    energy: {
      n: 84, clusters: 10,
      terms: { energy_dependency: [-0.0783096797215, 0.183744451047, -0.493968505783, 0.33734914634] },
    },
  };
  for (const [name, preset] of Object.entries(data.presets)) {
    const reference = expected[name];
    const spec = {
      countries: [...new Set(data.rows.map(row => row.country))],
      start_year: preset.from, end_year: preset.to, outcome: preset.outcome,
      explanatory_variables: preset.predictors, fixed_effects: "country_year", standard_errors: "cluster_country",
    };
    const { result, sample } = analyzeExploratoryPanel(data.rows, spec, true);
    assert.equal(sample.included, reference.n);
    assert.equal(result.diagnostics.clusters, reference.clusters);
    if (name === "energy") {
      const poland = sample.byCountry.find(group => group.country === "poland");
      assert.deepEqual(poland.years, [2022, 2023, 2024]);
      assert.ok(poland.missingYears.includes(2021));
    }
    for (const term of result.coefficients) {
      const [beta, se, low, high] = reference.terms[term.variable];
      close(term.coefficient, beta);
      close(term.standard_error, se);
      close(term.ci_95_low, low);
      close(term.ci_95_high, high);
    }
  }
});

test("industrial growth requires twelve eligible months in both immediately adjacent years", () => {
  const { industrialOutputGrowth } = require("../../src/lib/exploratoryAnnualSample.server.ts");
  const { monthlyComparisonData } = require("../../src/lib/monthlyComparisonData.server.ts");
  const payload = monthlyComparisonData();
  const germanRows = payload.rows.filter(row => row[1] === "germany" && row[2] === "industrial_production_index");
  const annualYears = rows => industrialOutputGrowth({ ...payload, rows }).observations.map(r => r.year);
  assert.ok(annualYears(germanRows).includes(2019));
  for (const removed of ["2018-05", "2018-"]) {
    const years = annualYears(germanRows.filter(row => !row[3].startsWith(removed)));
    assert.ok(!years.includes(2018) && !years.includes(2019));
    assert.ok(years.includes(2020));
  }
});
