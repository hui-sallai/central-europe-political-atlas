import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { firstIngestionPaths, runId, safePath, authorizeFirstIngestion } from "../../scripts/fats-research/refresh-admission.mjs";
import { fatsRefreshRecords } from "../../scripts/fats-research/refresh-store-adapter.mjs";
import { sha256 } from "../../scripts/data-refresh/lib.mjs";

const writer = "scripts/fats-research/refresh-admission.mjs";
const proposal = JSON.parse(fs.readFileSync("docs/research-fats/verification/canonical-admission-plan.json"));
test("read-only FATS plan reproduces every proposed artifact, including the source manifest", () => {
  const replay = spawnSync(process.execPath, [writer,"--plan"],{encoding:"utf8"});
  assert.equal(replay.status,0,replay.stderr);
  const reconstructed = JSON.parse(replay.stdout);
  assert.deepEqual(reconstructed.files,proposal.files);
  assert.deepEqual(reconstructed.governance,proposal.governance);
  const metadata = fs.readFileSync("docs/research-fats/verification/proposed-fats-manifest.json");
  const pin = proposal.files.find(f => f.path.endsWith("/fats_manifest.json"));
  assert.equal(sha256(metadata),pin.sha256);
  const doc = JSON.parse(metadata);
  assert.equal(Object.keys(doc.tables).length,8);
  assert.equal(doc.sources.length,13);
  assert(doc.sources.every(s => s.retrieved_at.endsWith("Z") && s.dataset_updated_at && s.url.startsWith("https://ec.europa.eu/")));
  assert.equal(doc.tables.egi_em1.indicators.EMP_PCH_PRE.use,"reference_only_percentage_change");
  assert.equal(doc.tables.egi_va1.indicators.AV_PC.use,"published_EGI_reference");
  assert.deepEqual(firstIngestionPaths,proposal.files.map(f => f.path));
});

test("unregistered writer refuses direct and arbitrary targets in the research checkout", () => {
  for (const args of [["--target","src/data/fats"],["--offline"],["--online"],["--offline","--target","/other"]]) {
    assert.notEqual(spawnSync(process.execPath,[writer,...args]).status,0);
  }
  const exists = fs.existsSync("src/data/fats/fats_observations.json");
  assert.equal(spawnSync(process.execPath,[writer,"--check-admitted"]).status === 0,exists);
  assert(firstIngestionPaths.every(p => !p.startsWith("public/") && !p.includes("g1a03")));
});

test("FATS paths reject traversal and intermediate or dangling symbolic links", t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),"fats-path-test-"));
  t.after(() => fs.rmSync(tmp,{recursive:true,force:true}));
  fs.symlinkSync("missing",path.join(tmp,"redirect"));
  for (const name of ["redirect/output","redirect","../other","/absolute","dir//leaf","dir/./path","dir\\leaf"]) {
    assert.throws(() => safePath(tmp,name));
  }
  assert.equal(safePath(tmp,"a/new-file"),path.join(tmp,"a","new-file"));
});

test("canonical preflight refuses broader transaction modes and paths", () => {
  const plan = {run_id:runId,offline:true,mode:"annual",units:[{}]};
  assert.throws(() => authorizeFirstIngestion(".", ".", plan, {}, "owner"),/dedicated offline run/);
  plan.mode="eurostat-fats"; plan.stage="../escape";
  assert.throws(() => authorizeFirstIngestion(".", ".", plan, {}, "owner"),/\.tmp-data-refresh/);
});

test("refresh adapter retains the full query identity, unit and combined flags", () => {
  const fixture = {
    schema_version:"atlas-fats-store-v1",columns:["query_id","geo","period","nace","indicator_code","c_ctrl","value","obs_flag","status"],
    dictionaries:{query_id:["example"],geo:["HU"],period:["2024"],nace:["C"],indicator_code:["EMP_NR"],c_ctrl:["WRL_REST"],obs_flag:["bd|C"],status:["confidential"]},
    rows:[[0,0,0,0,0,0,null,0,0]],record_count:1,queries:{example:{table:"fats_activ",layer:"ifats_ebs"}},
    layers:{ifats_ebs:{classification:"NACE Rev. 2"}},countries:{HU:"hungary"}
  };
  const [row] = fatsRefreshRecords(fixture);
  assert.equal(row.key,"example:HU:2024:C:EMP_NR:WRL_REST");
  assert.equal(row.unit,"NR"); assert.equal(row.value,null);
  assert.deepEqual(JSON.parse(row.comparability),["bd|C","confidential"]);
  assert.equal(row.cross_country,null);
  for (const mutate of [
    d => {d.rows[0][6] = 0;}, d => {d.rows[0][2] = -1;}, d => {d.rows[0].pop();},
    d => d.dictionaries.geo.push("HU"), d => {d.schema_version="future";},
    d => {d.rows.push([...d.rows[0]]);d.record_count++;},
  ]) {
    const invalid = structuredClone(fixture); mutate(invalid);
    assert.throws(() => fatsRefreshRecords(invalid));
  }
});
