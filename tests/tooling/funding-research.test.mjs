import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const read = file => readFileSync(new URL("../../" + file, import.meta.url), "utf8");
const { outputText } = ts.transpileModule(read("src/lib/fundingResearch.ts"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
});
const { decodeFunding, fundingLines, fundingHistory, fundingExtract, sumFunding } =
  await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
const store = decodeFunding(JSON.parse(read("public/research-data/eu_funding_observations.json")));
const history = line => fundingHistory(store, line);
const latest = line => history(line).at(-1);
const oneDecimal = line => Number(latest(line).value.toFixed(1));
const find = (lines, series, programme = "2021-2027", fund = "COHESION") =>
  lines.find(line => line.series === series && line.programme === programme && line.fund === fund);

test("Cohesion rates use their own plans and cycles, without capping over-selection", () => {
  const cz = fundingLines(store, "CZ");
  const pay = find(cz, "cohesion_payment_rate");
  assert.equal(oneDecimal(pay), 42.4);
  assert.equal(latest(pay).period, "2026");
  const select = find(cz, "cohesion_selection_rate");
  assert.equal(oneDecimal(select), 98.7);
  assert.equal(oneDecimal(find(cz, "cohesion_declared_rate")), 39.6);
  assert.equal(latest(select).period, "2026-08");
  assert.match(fundingExtract(store, select).url, /3git-md5z/);
  assert.ok(oneDecimal(find(fundingLines(store, "RO"), "cohesion_selection_rate")) > 100);
  const old = find(cz, "cohesion_selection_cost", "2014-2020");
  assert.equal(old.rows[0].measure, "total_eligible_cost");
  assert.equal(find(cz, "cohesion_selection_rate", "2014-2020"), undefined);
  assert.throws(() => sumFunding([pay.rows[0], old.rows[0]], 0), /Incompatible funding/);
  assert.throws(() => history({...pay, denominator:select.denominator}), /Incompatible funding/);
  assert.equal(latest({...pay, denominator:pay.denominator.slice(1)}).value, null);
});

test("2014–20 rates count the YEI subtotal once and retain separate component observations", () => {
  const ro = fundingLines(store, "RO");
  const rate = find(ro, "cohesion_payment_rate", "2014-2020");
  const item = fund => find(ro, "cohesion_payments", "2014-2020", fund);
  const a = item("YEI ESF Matching Component"), b = item("YEI Specific Allocation"), total = item("YEI");
  assert.ok(Math.abs(latest(a).value + latest(b).value - latest(total).value) < 0.01);
  assert.throws(() => sumFunding([a.rows[0],total.rows[0]],0), /Incompatible funding/);
  assert.equal(oneDecimal(rate), 99.7);
  assert.deepEqual(latest(rate).amount.funds, ["CF","ERDF","ESF","YEI"]);
  const line = find(ro, "cohesion_annual_payments", "2014-2020", "ALL_REPORTED");
  assert.equal(latest(line).period, "2022");
  assert.throws(() => sumFunding([rate.rows[0],line.rows[0]],0), /Incompatible funding/);
});

test("Published RRF receipt stocks, grant and loan coverage, annual receipts and expenditure stay distinct", () => {
  const hu = fundingLines(store, "HU");
  const grants = find(hu, "rrf_received_pc_allocation", "2021-2026", "GRNT");
  const loans = find(hu, "rrf_received_pc_allocation", "2021-2026", "LOAN");
  assert.deepEqual([latest(grants).period,latest(grants).value,latest(loans).value], ["2025",2.2,19.9]);
  assert.throws(() => sumFunding([grants.rows[0],loans.rows[0]],0), /Incompatible funding/);
  assert.equal(find(fundingLines(store,"AT"), "rrf_received_pc_allocation","2021-2026","LOAN"), undefined);
  assert.equal(find(hu,"rrf_annual_receipts","2021-2026","GRNT").rows[0].basis, "annual_flow");
  assert.equal(find(hu,"rrf_use_by_type","2021-2026","GRNT").rows[0].source, "eurostat:gov_rrf_use");
});

test("Serbia offers only indicative IPA and the four individual shared programme allocations", () => {
  const rs = fundingLines(store, "RS");
  assert.deepEqual([...new Set(rs.map(l => l.series))].sort(),
    ["interreg_shared", "ipa2_serbia_indicative", "ipa2_serbia_total"]);
  const total = rs.find(l => l.series === "ipa2_serbia_total" && l.category === "TOTAL");
  assert.deepEqual([latest(total).period,latest(total).value], ["2014-2020",1539.1]);
  assert.equal(history(rs.find(l => l.series === "ipa2_serbia_indicative")).length,7);
  const programmes = rs.filter(l => l.series === "interreg_shared" && l.fund === "IPA");
  assert.equal(programmes.length, 4);
  assert.ok(programmes.every(l => store.labels.interreg[l.category].includes("Serbia") && l.rows[0].stage === "allocation"));
});
