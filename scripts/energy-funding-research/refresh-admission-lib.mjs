// Shared bounded first-ingestion writer for the energy and EU-funding layers (owner approval 2026-12-02,
// "批准纳入候选数据库", of docs/research-energy-funding/admission_proposal.json, item A only). Each unit has its own entry
// script (refresh-admission-energy.mjs, refresh-admission-funding.mjs) because the official planner identifies a unit's
// acquisition script by the last element of its command. Only the official planner's isolated stage is writable;
// --plan, --manifest, --check-present and --check-admitted are read-only.
//
// The canonical write set of each unit is exactly two files: the normalized store (the candidate bytes reviewed in the
// proposal) and its source manifest. Raw responses stay in their hash-pinned research archive
// (docs/research-energy-funding/raw); every reconstruction re-verifies their digests. Public mirror and presentation: not
// approved.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { sha } from "../gvc-research/acquire-figaro-gvc.mjs";
import { LEDGER_PATH, verifyLedger } from "../data-refresh/lib.mjs";

const root = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."));
export const research = "docs/research-energy-funding";
const registerFile = "docs/legal-security/data_refresh_amendments.json";
const researchSnapshot = "9dcf208514a45157cc06aec0b23103b3d3cf17be";
const json = (value) => JSON.stringify(value, null, 2) + "\n";
const flagKeys = ["formal_model_input_change_allowed", "frozen_snapshot_change_allowed", "political_data_change_allowed", "model_change_allowed", "research_gate_change_allowed", "release_version_change_allowed"];

export function safePath(base, name) {
  const pieces = name.split("/");
  assert(pieces.every((p) => p && p !== "." && p !== ".." && !p.includes("\\")), "invalid relative file name");
  let p = base;
  for (const piece of pieces) {
    p = path.join(p, piece);
    const st = fs.lstatSync(p, { throwIfNoEntry: false });
    assert(!st?.isSymbolicLink(), "refusing symbolic link in " + name);
  }
  return p;
}
const read = (name) => fs.readFileSync(safePath(root, name));
function requiredHash(name, digest) {
  const bytes = read(name);
  assert.equal(sha(bytes), digest, "exact hash mismatch for " + name);
  return bytes;
}
function stageRoot() {
  return path.basename(root) === "stage" && path.basename(path.dirname(path.dirname(root))) === ".tmp-data-refresh"
    && /^[a-zA-Z0-9_-]+$/.test(path.basename(path.dirname(root)));
}
function fileSet(base, relative) {
  return fs.readdirSync(safePath(base, relative), { withFileTypes: true }).flatMap((entry) => {
    const p = relative + "/" + entry.name;
    assert(!entry.isSymbolicLink(), "unexpected link in first ingestion");
    if (entry.isDirectory()) return fileSet(base, p);
    assert(entry.isFile(), "unexpected entry in first ingestion");
    return [p];
  }).sort();
}

/**
 * spec: { unitId, runId, label, dir, storeFile, manifestFile, rawManifests: {path: sha256}, expected: {sha256, bytes, cells, series},
 *         build(): store object, manifest(store, proposal): object without the common header fields }
 */
export function admission(spec) {
  const firstIngestionPaths = [spec.manifestFile, spec.storeFile].sort();
  const planFile = `${research}/verification/${spec.unitId}-canonical-admission-plan.json`;

  function candidateBytes() {
    for (const [p, digest] of Object.entries(spec.rawManifests)) requiredHash(p, digest);
    const store = spec.build();
    const bytes = Buffer.from(JSON.stringify(store) + "\n");
    assert.equal(store.cell_count, spec.expected.cells);
    assert.equal(store.series_count, spec.expected.series);
    assert.equal(bytes.length, spec.expected.bytes);
    assert.equal(sha(bytes), spec.expected.sha256);
    return { store, bytes };
  }

  function makeManifest(store) {
    const proposal = JSON.parse(read(research + "/admission_proposal.json"));
    const unit = proposal.units.find((u) => u.unit === spec.unitId);
    assert.equal(unit?.candidate_store.sha256, spec.expected.sha256, "proposal does not list this candidate");
    return {
      schema_version: spec.manifestSchema, unit: spec.unitId, first_run: spec.runId, descriptive_only: true,
      research_snapshot: researchSnapshot,
      source_manifests: Object.entries(spec.rawManifests).map(([p, digest]) => ({ path: p, sha256: digest })),
      normalized_store: { path: spec.storeFile, sha256: spec.expected.sha256, bytes: spec.expected.bytes, cells: spec.expected.cells, series: spec.expected.series,
        note: "Immutable admitted bytes. The internal status field keeps its research-stage value; admission is recorded by the register and the ledger." },
      admission_authority: { register: registerFile, ledger: LEDGER_PATH, proposal: research + "/admission_proposal.json",
        note: "Admission requires the owner-approved exact hashes and the linked apply receipt." },
      public_mirror: "not approved (item B of the proposal; separate owner decision)",
      presentation: "not approved (item C of the proposal; see docs/research-energy-funding/codex_handoff.md)",
      disclosure: { en: proposal.required_notice_en, "zh-CN": proposal.required_notice_zh },
      ...spec.manifest(store, proposal),
    };
  }

  function inputs() {
    const { store, bytes } = candidateBytes();
    return new Map([[spec.storeFile, bytes], [spec.manifestFile, Buffer.from(json(makeManifest(store)))]]);
  }
  const pins = (files) => [...files].map(([p, bytes]) => ({ path: p, bytes: bytes.length, sha256: sha(bytes) })).sort((a, b) => (a.path < b.path ? -1 : 1));

  function checkStore(base = root) {
    assert.deepEqual(fileSet(base, spec.dir), firstIngestionPaths);
    assert.equal(base, root, "reconstruction resolves inputs against this checkout");
    const files = inputs();
    for (const [p, bytes] of files) assert(read(p).equals(bytes), "archive reconstruction differs from " + p);
    return firstIngestionPaths.map((p) => ({ path: p, sha256: sha(read(p)) }));
  }

  function approval(base, files) {
    const { refreshes } = JSON.parse(fs.readFileSync(safePath(base, registerFile)));
    const rec = refreshes.filter((r) => r.run_id === spec.runId);
    assert.equal(rec.length, 1, "missing unique owner approval for this run");
    assert.equal(rec[0].unit, spec.unitId);
    assert.equal(rec[0].status, "owner_approved");
    for (const k of flagKeys) assert.equal(rec[0][k], false);
    assert.deepEqual(rec[0].files.filter((f) => f.path !== LEDGER_PATH).map((f) => [f.path, f.sha256]).sort(),
      files.map((f) => [f.path, f.sha256]).sort(), "approval does not match both exact hashes");
    return rec[0];
  }

  function authorizeFirstIngestion(base, stage, plan, unit, acceptStop) {
    assert.equal(plan.run_id, spec.runId);
    assert(plan.offline && plan.mode === spec.unitId && plan.units.length === 1 && acceptStop?.trim(), "requires the dedicated offline run and recorded owner decision");
    assert.equal(plan.stage, ".tmp-data-refresh/" + spec.runId + "/stage");
    assert.equal(fs.realpathSync(stage), safePath(base, plan.stage));
    assert.equal(unit.unit, spec.unitId);
    assert.equal(plan.coverage_reaudit, "not_needed", "this admission cannot rewrite any coverage audit");
    assert.deepEqual(plan.changed_files.map((f) => f.file).sort(), firstIngestionPaths);
    const proposal = JSON.parse(fs.readFileSync(safePath(base, planFile)));
    assert.equal(sha(fs.readFileSync(safePath(base, LEDGER_PATH))), proposal.ledger_proposal.previous_file_sha256, "ledger changed since this review");
    assert.deepEqual(fileSet(stage, spec.dir), firstIngestionPaths);
    assert(!fs.existsSync(safePath(base, spec.dir)), "first ingestion requires an absent canonical directory");
    assert.deepEqual(unit.files.map((f) => f.file).sort(), firstIngestionPaths);
    assert(unit.files.every((f) => f.change === "added" && f.canonical_sha256 === null));
    const files = unit.files.map((f) => ({ path: f.file, sha256: sha(fs.readFileSync(safePath(stage, f.file))) }));
    assert.deepEqual(files.map((f) => [f.path, f.sha256]).sort(), proposal.files.map((f) => [f.path, f.sha256]).sort(), "staged bytes differ from the reviewed write set");
    approval(base, files);
    assert.equal(files.find((f) => f.path === spec.storeFile).sha256, spec.expected.sha256);
  }

  function checkAdmitted(requireLedgerPin = true) {
    const files = checkStore();
    const accepted = approval(root, files);
    const ledger = safePath(root, LEDGER_PATH);
    assert(verifyLedger(ledger).ok);
    const lines = fs.readFileSync(ledger, "utf8").trimEnd().split("\n");
    const found = lines.findIndex((line) => JSON.parse(line).run_id === spec.runId);
    assert(found >= 0, "admission receipt missing");
    const ledgerHashAtAdmission = sha(lines.slice(0, found + 1).join("\n") + "\n");
    const registeredLedgerHash = accepted.files.find((f) => f.path === LEDGER_PATH)?.sha256;
    if (requireLedgerPin || registeredLedgerHash) assert.equal(registeredLedgerHash, ledgerHashAtAdmission, "missing exact ledger-at-admission pin");
    const entries = lines.map((line) => JSON.parse(line)).filter((e) => e.run_id === spec.runId);
    assert.equal(entries.length, 1, "admission receipt duplicated");
    assert.equal(entries[0].plan_sha256, accepted.ledger_plan_sha256, "receipt does not belong to the approved plan");
    assert.equal(entries[0].units.length, 1);
    assert.equal(entries[0].units[0].unit, spec.unitId);
    assert.deepEqual(entries[0].units[0].files.map((f) => [f.file, f.new_sha256]).sort(), files.map((f) => [f.path, f.sha256]).sort());
    console.log(registeredLedgerHash ? `Verified both ${spec.label} files, offline reproduction, approval and exact ledger receipt.` : `Verified both ${spec.label} files and the linked receipt; register its final hash before closure.`);
  }

  function main(args) {
    assert.equal(args.length, 1, "choose --plan, --manifest, --offline, --check-present or --check-admitted");
    if (args[0] === "--check-admitted") return checkAdmitted();
    if (args[0] === "--check-present") {
      if (!fs.existsSync(safePath(root, spec.dir))) {
        const register = JSON.parse(read(registerFile));
        const approved = register.refreshes.some((r) => r.run_id === spec.runId && r.status === "owner_approved");
        const applied = fs.readFileSync(safePath(root, LEDGER_PATH), "utf8").includes(`"run_id":"${spec.runId}"`);
        assert(!(approved && applied), `approved and applied ${spec.label} store absent`);
        console.log(`No ${spec.label} store present; post-admission verification does not apply.`); return;
      }
      if (stageRoot()) { checkStore(); console.log("Verified stage bytes from the retained archives."); return; }
      return checkAdmitted(false);
    }
    if (args[0] === "--manifest") { process.stdout.write(inputs().get(spec.manifestFile)); return; }
    if (args[0] === "--plan") {
      const files = pins(inputs());
      const ledger = verifyLedger(safePath(root, LEDGER_PATH)); assert(ledger.ok);
      process.stdout.write(json({
        schema_version: "atlas-energy-funding-first-ingestion-review-v1", unit: spec.unitId, run_id: spec.runId,
        source_manifests: spec.rawManifests, candidate_sha256: spec.expected.sha256, files,
        governance: { register: registerFile, scope_module: "docs/political-data/source-closure/data-refresh-amendments.mjs",
          verification: `${spec.unitId}: exact first-ingestion scope, hash-verified offline rebuild and chained receipt (${spec.entry.split("/").at(-1)} --check-admitted)`,
          proposed_new_path_scope: files.map((f) => f.path), allowed_existing_change: LEDGER_PATH,
          formal_model_input_change_allowed: false, frozen_snapshot_change_allowed: false, political_data_change_allowed: false, model_change_allowed: false,
          research_gate_change_allowed: false, release_version_change_allowed: false, mirror_publication_allowed: false, exporter_change_allowed: false, presentation_allowed: false },
        ledger_proposal: { schema_version: "data-refresh-ledger-entry-v1", tool_version: "data-refresh-v1", run_id: spec.runId, mode: spec.unitId,
          previous_entry_sha256: ledger.last, previous_file_sha256: sha(read(LEDGER_PATH)), unit: spec.unitId, revised: 0, deleted: 0,
          numerical_new_records: spec.expected.cells, formal_model_impact: "none" },
      }));
      return;
    }
    assert(args[0] === "--offline" && stageRoot(), "offline writer requires an official .tmp-data-refresh run/stage; no direct or custom target");
    if (fs.existsSync(safePath(root, spec.dir))) { checkStore(); return; }
    const files = inputs();
    const work = fs.mkdtempSync(safePath(root, `src/data/.${spec.dir.split("/").at(-1)}-stage-`));
    try {
      for (const [p, bytes] of files) fs.writeFileSync(path.join(work, path.relative(spec.dir, p)), bytes, { flag: "wx" });
      fs.renameSync(work, safePath(root, spec.dir));
    } finally { fs.rmSync(work, { recursive: true, force: true }); }
    console.log(`Prepared 2 ${spec.label} files in the transaction stage.`);
  }

  function run(argv) {
    try { main(argv); } catch (error) { console.error(error.message); process.exitCode = 1; }
  }
  return { firstIngestionPaths, planFile, authorizeFirstIngestion, checkStore, run };
}
