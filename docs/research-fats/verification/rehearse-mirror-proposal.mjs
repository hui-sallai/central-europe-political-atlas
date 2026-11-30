// Offline rehearsal of the proposed code. The exporter writes to an in-memory sink.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import vm from "node:vm";

const here = import.meta.dirname;
const root = path.resolve(here, "../../..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-fats-mirror-proposal-"));
const sha = b => createHash("sha256").update(b).digest("hex");
const read = (base, name) => fs.readFileSync(path.join(base, name));
const ui = "docs/political-data/source-closure/ui-amendments.mjs";
const exporter = "scripts/export-research-data.mjs";
const test = "tests/tooling/ui-amendment.test.mjs";
const inputs = [ui, exporter, test];
const checks = [];
function check(name, run) {
  run();
  checks.push(name);
}
try {
  for (const name of [...inputs, ...["news-refresh", "data-refresh", "political-admission"].map(s =>
    "docs/political-data/source-closure/" + s + "-amendments.mjs")]) {
    const dst = path.join(temp, name);
    fs.mkdirSync(path.dirname(dst), {recursive: true});
    fs.copyFileSync(path.join(root, name), dst);
  }

  const patch = fs.readFileSync(path.join(here, "first-mirror-publication.patch"));
  execFileSync("git", ["apply", "--whitespace=error", "-"], {cwd: temp, input: patch});
  const date = "2099-01-01"; // synthetic authorization for these isolated tests only
  const canonPatch = fs.readFileSync(path.join(here, "post-admission-rule.patch.in"), "utf8");
  execFileSync("git", ["apply", "--whitespace=error", "-"], {
    cwd: temp, input: canonPatch.replaceAll("@@ACTUAL_OWNER_DATE@@", date),
  });
  const {firstFatsMirrorApproved, fatsFirstMirror: spec, MIRROR_SYNC_FILE, checkFrozenFiles} =
    await import(pathToFileURL(path.join(temp, ui)));
  const {DATA_REFRESH_FILE} = await import(pathToFileURL(path.join(temp, "docs/political-data/source-closure/data-refresh-amendments.mjs")));
  const doc = JSON.parse(read(here, "refresh-amendment-template.json"));
  const approved = Object.assign(structuredClone(doc.proposed_record), {
    status: "owner_approved", approved_on: date, approved_by: "synthetic rehearsal",
    ledger_plan_sha256: "a".repeat(64), export_script_pin: {path: exporter, sha256: sha(read(temp, exporter))},
  });
  approved.files.push({...doc.after_apply_append_to_record_files, sha256: "b".repeat(64)});
  const sync = {
    sync_id: spec.sync, status: "owner_approved", verification: "research-export:check",
    canonical_data_change_allowed: false, political_data_change_allowed: false, model_change_allowed: false,
    release_version_change_allowed: false, new_research_decision: false,
    files: [{path: spec.mirror, sha256: spec.sha256}],
  };
  const original = read(root, ".tmp-fats/candidate/fats_observations.json");
  assert.equal(sha(original), spec.sha256);
  const code = read(temp, exporter).toString();
  const block = code.slice(code.indexOf("// First normalized FATS mirror."), code.indexOf("// Keep the admitted FDI store"));
  assert.ok(block.includes("execFileSync") && block.includes("writeFileSync"));
  const compiled = new vm.Script(block.replace("fileURLToPath(import.meta.url)", "exporterFile"));

  function run({source=original, mirror=[sync], admission=[approved], receipt=true, snapshot=code}={}) {
    const written = new Map();
    let receiptChecks = 0;
    const values = new Map([[spec.source, source], [DATA_REFRESH_FILE, JSON.stringify({refreshes: admission})],
      [MIRROR_SYNC_FILE, JSON.stringify({syncs: mirror})], [exporter, snapshot]]);
    const mockFs = {
      readFileSync(file) {
        const p = path.relative(temp, file);
        assert.ok(values.has(p) && values.get(p) !== null);
        return values.get(p);
      },
      writeFileSync(file, bytes) {
        assert.equal(file, path.join(temp, spec.mirror));
        assert.equal(receiptChecks, 1);
        written.set(file, Buffer.from(bytes));
      },
    };
    const exec = (bin, args) => {
      assert.equal(bin, process.execPath);
      assert.equal(args.length, 2);
      assert.equal(args[0], path.join(temp, "scripts/fats-research/refresh-admission.mjs"));
      assert.equal(args[1], "--check-admitted");
      if (!receipt) throw new Error("invalid synthetic ledger receipt");
      receiptChecks++;
    };
    let ok = true;
    try {
      compiled.runInNewContext({fs: mockFs, path, process, createHash, execFileSync: exec,
        projectRoot: temp, exporterFile:path.join(temp,exporter), DATA_REFRESH_FILE, MIRROR_SYNC_FILE,
        firstFatsMirrorApproved, fatsFirstMirror: spec});
    } catch {
      ok = false;
    }
    assert.equal(written.size, Number(ok));
    if (ok) assert.ok(original.equals([...written.values()][0]));
    return ok;
  }
  check("exact approved bytes, receipt and exporter publish one memory copy", () => assert.equal(run(), true));
  const cases = [
    ["no publication registration", {mirror: []}], ["pending publication", {mirror: [{...sync,status:"pending"}]}],
    ["duplicate publication record", {mirror: [sync,sync]}],
    ["approval for a different public path", {mirror: [{...sync,files:[{path:spec.mirror+".bak",sha256:spec.sha256}]}]}],
    ["extra raw archive in mirror record", {mirror: [{...sync,files:[...sync.files,{path:"public/research-data/raw.json",sha256:spec.sha256}]}]}],
    ["wrong public pin", {mirror: [{...sync,files:[{path:spec.mirror,sha256:"1".repeat(64)}]}]}],
    ["no canonical admission", {admission: []}], ["proposal-only canonical record", {admission: [doc.proposed_record]}],
    ["wrong canonical pin", {admission:[{...approved,files:approved.files.map(f=>f.path===spec.source?{...f,sha256:"2".repeat(64)}:f)}]}],
    ["missing canonical bytes", {source:null}], ["changed canonical bytes", {source:Buffer.from("changed")}],
    ["wrong exporter pin", {snapshot:code+"\n"}], ["missing exporter approval", {admission:[{...approved,export_script_pin:null}]}],
    ["failed post-admission/ledger verification", {receipt:false}],
  ];
  for (const [name, opts] of cases) check(name+" blocks all mirror writes", () => assert.equal(run(opts), false));
  const baselineFiles = {};
  const files = {[spec.source]:spec.sha256,[spec.mirror]:spec.sha256};
  const closure = (hashes, mirrors, refreshes, baseline=baselineFiles) =>
    checkFrozenFiles({baselineFiles:baseline,currentFiles:Object.keys(hashes),hashOf:p=>hashes[p],
      amendments:[],mirrorSyncs:mirrors,dataRefreshes:refreshes}).ok;
  check("checkpoint accepts the single exact new mirror", () => assert.equal(closure(files,[sync],[approved]),true));
  check("checkpoint denies absent owner publication registration", () => assert.equal(closure(files,[],[approved]),false));
  check("checkpoint denies mirror-only admission", () => assert.equal(closure(files,[sync],[]),false));
  check("checkpoint denies mismatched published bytes", () => assert.equal(closure({...files,[spec.mirror]:"4".repeat(64)},[sync],[approved]),false));
  check("checkpoint checks existing identical mirror against current source", () => assert.equal(closure({[spec.mirror]:spec.sha256},[sync],[approved],{[spec.mirror]:spec.sha256}),false));
  check("checkpoint rejects neighboring new raw/metadata exports", () => {
    for (const f of ["public/research-data/fats_manifest.json","public/research-data/fats/raw/activ_aggregate.json"]) {
      assert.equal(closure({...files,[f]:spec.sha256},[sync],[approved]),false);
    }
  });
  const result = {status:"proposal_rehearsal_passed",conditions:checks.length,checks,
    patch_sha256:sha(patch), mirror:{path:spec.mirror,bytes:original.length,sha256:spec.sha256},
    proposed_files:inputs.map(p=>({path:p,before_sha256:sha(read(root,p)),after_sha256:sha(read(temp,p))})),
    package_builder_sha256:sha(read(root,"scripts/release/build-research-package.mjs")),
    registry_changes_applied:false, repository_mirror_written:false};
  console.log(JSON.stringify(result,null,2));
} finally {
  fs.rmSync(temp, { recursive:true, force:true });
}
