import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { loadAtlasModule, projectRoot } from "../../scripts/atlas-models/load.mjs";

const { atlasModels, runAtlasModel } = loadAtlasModule("src/lib/atlasModels/index.ts");
const cli = (...args) => spawnSync(process.execPath, [join(projectRoot, "scripts/atlas-models/run.mjs"), ...args], { encoding: "utf8" });

test("the public runner reads only the requested observation store", () => {
  const params = { country: "serbia", sector: "household", year: 2024, shockPercent: 20, annualKwh: 3000 };
  const sources = {
    electricity: () => loadAtlasModule(atlasModels["electricity-cost"].sourceFile).records,
    panel: () => assert.fail("The electricity calculation should only need electricity observations"),
  };
  const run = runAtlasModel({ id: "electricity-cost", parameters: params }, sources);
  assert.equal(run.model.kind, "conditional_scenario");
  assert.equal(run.result.annualCostEur.change, 65.7);
  assert.deepEqual(run.parameters, params);
});

test("the CLI can list and reproduce all versioned models with a source hash", () => {
  assert.deepEqual(Object.keys(JSON.parse(cli("list").stdout)), Object.keys(atlasModels));
  const commands = [
    ["electricity-cost", "--country", "serbia", "--sector", "household", "--year", "2024", "--shock=-20"],
    ["growth-unemployment", "--countries", "all", "--from", "2016", "--to", "2025"],
    ["serbia-hicp-index", "--month", "2026-09", "--shock", "2"],
    ["german-export-exposure", "--year", "2025", "--partner", "usa", "--shock=-5"],
  ];
  for (const command of commands) {
    const actual = cli(...command);
    assert.equal(actual.status, 0, actual.stderr);
    const run = JSON.parse(actual.stdout);
    const model = atlasModels[command[0]];
    const hash = createHash("sha256").update(readFileSync(join(projectRoot, model.sourceFile))).digest("hex");
    assert.equal(run.sourceSha256, hash);
    assert.deepEqual(run.model, model);
    if (run.id === "electricity-cost") assert.ok(run.result.unitPriceEurPerKwh.change < 0);
    else if (run.id === "growth-unemployment") assert.equal(run.result.sample.included, 100);
    else if (run.id === "serbia-hicp-index") assert.equal(run.result.priorPeriod, "2025-09");
    else assert.equal(run.result.partnerIso3, "USA");
  }
});

test("a failed CLI request has no estimate on stdout and exits nonzero", () => {
  for (const args of [["missing-model"], ["electricity-cost", "--year", "2024", "--shock", ""],
                      ["growth-unemployment", "--countries", "all", "--from", "2016", "--to", "2025", "--typo", "9"]]) {
    const run = cli(...args);
    assert.equal(run.status, 1);
    assert.equal(run.stdout, "");
    assert.ok(run.stderr.trim());
  }
});
