// Bounded first-ingestion writer for the FIGARO value-added layer (owner approval 2026-12-02, "批准纳入候选数据库", of
// docs/research-gvc/admission_proposal.json, item A only). Only the official planner's isolated stage is writable;
// --plan, --manifest, --check-present and --check-admitted are read-only.
//
// The canonical write set is exactly two files: the normalized store (the candidate bytes reviewed in the proposal) and its
// source manifest. The raw FIGARO responses stay in their hash-pinned research archive (docs/research-gvc/raw); the
// manifest points to them and every reconstruction re-verifies their digests. Public mirror and presentation: not approved.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { buildStore, sha } from "./acquire-figaro-gvc.mjs";
import { LEDGER_PATH, verifyLedger } from "../data-refresh/lib.mjs";

const root = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."));
const dir = "src/data/gvc";
const research = "docs/research-gvc";
const sourceManifest = research + "/raw/manifest.json";
const expectedManifest = "87f08e9e7658c3e79f956bdce235029b133a07d835f81af8f886f69985a12f14";
const expectedStore = "598e05465d5a6b8db6b2d4a5a0ab8861ef6b866906eb45c8f3c32488aae721fe";
const expectedBytes = 5598017;
const expectedCells = 535365;
const expectedSeries = 35691;
export const unitId = "eurostat-figaro-gvc";
export const runId = "eurostat-figaro-gvc-20261202";
export const storeFile = dir + "/gvc_figaro_observations.json";
export const manifestFile = dir + "/gvc_manifest.json";
const registerFile = "docs/legal-security/data_refresh_amendments.json";
const planFile = research + "/verification/canonical-admission-plan.json";
export const firstIngestionPaths = [manifestFile, storeFile].sort();
const json = (value) => JSON.stringify(value, null, 2) + "\n";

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

/** Rebuild the reviewed candidate bytes from the archived raw responses (each digest re-verified by buildStore). */
function candidateBytes() {
  const seed = JSON.parse(requiredHash(sourceManifest, expectedManifest));
  for (const m of seed.responses) safePath(root, m.raw_file);
  const store = buildStore(seed);
  const bytes = Buffer.from(JSON.stringify(store) + "\n");
  assert.equal(store.cell_count, expectedCells);
  assert.equal(store.series_count, expectedSeries);
  assert.equal(bytes.length, expectedBytes);
  assert.equal(sha(bytes), expectedStore);
  return { seed, store, bytes };
}

function makeManifest(seed, store) {
  const proposal = JSON.parse(read(research + "/admission_proposal.json"));
  const rights = proposal.rights_assessment;
  assert.equal(rights?.id, "rights-eurostat-figaro-2026-12-02", "missing rights decision");
  return {
    schema_version: "atlas-gvc-manifest-v1", unit: unitId, first_run: runId,
    data_type: "trade_in_value_added", descriptive_only: true,
    research_snapshot: "cf7a18b9f01476194e5ba89af13b3f756e87c3ea",
    source_manifest: { path: sourceManifest, sha256: expectedManifest },
    normalized_store: { path: storeFile, sha256: expectedStore, bytes: expectedBytes, cells: expectedCells, series: expectedSeries,
      note: "Immutable admitted bytes. The internal status field keeps its research-stage value; admission is recorded by the register and the ledger." },
    admission_authority: { register: registerFile, ledger: LEDGER_PATH, proposal: research + "/admission_proposal.json",
      note: "Admission requires the owner-approved exact hashes and the linked apply receipt." },
    public_mirror: "not approved (item B of the proposal; separate owner decision)",
    presentation: "not approved (item C of the proposal; see docs/research-gvc/codex_handoff.md)",
    excluded_from_admission: [
      "FIGARO input-output and supply-use matrices (naio_10_fcp_*): not acquired",
      "industries and counterparts outside the bounded scope (staged research only, not acquired)",
      "all derived results (DVA/FVA shares, destination shares, residual checks): computed, never stored as observations",
    ],
    source_conditions: {
      publisher: "Eurostat", rights_decision: rights.id, registry_record: rights.registry_record,
      terms_url: "https://ec.europa.eu/eurostat/help/copyright-notice",
      attribution: "Cite Eurostat, the FIGARO table code (naio_10_fggvcm, naio_10_fgdm, naio_10_fgte, naio_10_fgfoem, naio_10_fgdf or naio_10_fgtex), the release of 20 July 2026 and the access date of the extract.",
      modifications: "The Atlas selected a subset of published FIGARO cells and computes descriptive ratios. Eurostat bears no responsibility for the Atlas calculations or translations.",
      exceptions: "Non-EU economies in FIGARO are modelled by Eurostat; the source registry flags possible third-party rights for commercial reuse. Serbia is published only as an fgtex reporter (exposure to the EU27 aggregate) and as a counterpart.",
    },
    disclosure: {
      en: proposal.required_notice_en,
      "zh-CN": proposal.required_notice_zh,
    },
    semantics: {
      value_added_vs_gross: store.concept_boundary,
      model: store.model_boundary,
      industry: "fgdm, fgfoem and fgte classify by exporting industry; fgdf and fgtex by industry of origin of the value added.",
      residual: "Gross exports minus DVA minus FVA leaves an unpublished residual (2.3–6.3% of gross exports for the total economy, 2010–2024).",
      revisions: "The latest year (2024) is Eurostat's first T-2 estimate; T-3 and T-4 are revised annually (ESMS 17.1).",
      missing: "Unpublished cells are null and stay absent; nothing is zero-filled. Published zeros are kept as zeros.",
    },
    tables: Object.fromEntries(Object.entries(store.tables).map(([t, v]) => [t, { label: v.label, counterpart_dimension: v.counterpart_dimension, fixed: v.fixed, dataset_updated_at: v.dataset_updated_at }])),
    sources: seed.responses.map((m) => ({ dataset: m.table + ":" + m.geo, url: m.url, retrieved_at: m.retrieved_at, dataset_updated_at: m.dataset_updated_at, sha256: m.raw_sha256, archive_sha256: m.archive_sha256, raw_file: m.raw_file, cells: m.cells })),
  };
}

function inputs() {
  const { seed, store, bytes } = candidateBytes();
  return new Map([[storeFile, bytes], [manifestFile, Buffer.from(json(makeManifest(seed, store)))]]);
}
const pins = (files) => [...files].map(([p, bytes]) => ({ path: p, bytes: bytes.length, sha256: sha(bytes) })).sort((a, b) => (a.path < b.path ? -1 : 1));

function fileSet(base, relative) {
  return fs.readdirSync(safePath(base, relative), { withFileTypes: true }).flatMap((entry) => {
    const p = relative + "/" + entry.name;
    assert(!entry.isSymbolicLink(), "unexpected link in first ingestion");
    if (entry.isDirectory()) return fileSet(base, p);
    assert(entry.isFile(), "unexpected entry in first ingestion");
    return [p];
  }).sort();
}

export function checkStore(base = root) {
  assert.deepEqual(fileSet(base, dir), firstIngestionPaths);
  assert.equal(base, root, "reconstruction resolves inputs against this checkout");
  const files = inputs();
  for (const [p, bytes] of files) assert(read(p).equals(bytes), "archive reconstruction differs from " + p);
  return firstIngestionPaths.map((p) => ({ path: p, sha256: sha(read(p)) }));
}

function approval(base, files) {
  const { refreshes } = JSON.parse(fs.readFileSync(safePath(base, registerFile)));
  const rec = refreshes.filter((r) => r.run_id === runId);
  assert.equal(rec.length, 1, "missing unique owner approval for this run");
  assert.equal(rec[0].unit, unitId);
  assert.equal(rec[0].status, "owner_approved");
  for (const k of ["formal_model_input_change_allowed", "frozen_snapshot_change_allowed", "political_data_change_allowed", "model_change_allowed", "research_gate_change_allowed", "release_version_change_allowed"]) assert.equal(rec[0][k], false);
  assert.deepEqual(rec[0].files.filter((f) => f.path !== LEDGER_PATH).map((f) => [f.path, f.sha256]).sort(),
    files.map((f) => [f.path, f.sha256]).sort(), "approval does not match both exact hashes");
  return rec[0];
}

export function authorizeFirstIngestion(base, stage, plan, unit, acceptStop) {
  assert.equal(plan.run_id, runId);
  assert(plan.offline && plan.mode === unitId && plan.units.length === 1 && acceptStop?.trim(), "requires the dedicated offline run and recorded owner decision");
  assert.equal(plan.stage, ".tmp-data-refresh/" + runId + "/stage");
  assert.equal(fs.realpathSync(stage), safePath(base, plan.stage));
  assert.equal(unit.unit, unitId);
  assert.equal(plan.coverage_reaudit, "not_needed", "the GVC admission cannot rewrite any coverage audit");
  assert.deepEqual(plan.changed_files.map((f) => f.file).sort(), firstIngestionPaths);
  const proposal = JSON.parse(fs.readFileSync(safePath(base, planFile)));
  assert.equal(sha(fs.readFileSync(safePath(base, LEDGER_PATH))), proposal.ledger_proposal.previous_file_sha256, "ledger changed since this review");
  assert.deepEqual(fileSet(stage, dir), firstIngestionPaths);
  assert(!fs.existsSync(safePath(base, dir)), "first ingestion requires an absent canonical directory");
  assert.deepEqual(unit.files.map((f) => f.file).sort(), firstIngestionPaths);
  assert(unit.files.every((f) => f.change === "added" && f.canonical_sha256 === null));
  const files = unit.files.map((f) => ({ path: f.file, sha256: sha(fs.readFileSync(safePath(stage, f.file))) }));
  assert.deepEqual(files.map((f) => [f.path, f.sha256]).sort(), proposal.files.map((f) => [f.path, f.sha256]).sort(), "staged bytes differ from the reviewed write set");
  approval(base, files);
  assert.equal(files.find((f) => f.path === storeFile).sha256, expectedStore);
}

function checkAdmitted(requireLedgerPin = true) {
  const files = checkStore();
  const accepted = approval(root, files);
  const ledger = safePath(root, LEDGER_PATH);
  assert(verifyLedger(ledger).ok);
  const lines = fs.readFileSync(ledger, "utf8").trimEnd().split("\n");
  const found = lines.findIndex((line) => JSON.parse(line).run_id === runId);
  assert(found >= 0, "admission receipt missing");
  const ledgerHashAtAdmission = sha(lines.slice(0, found + 1).join("\n") + "\n");
  const registeredLedgerHash = accepted.files.find((f) => f.path === LEDGER_PATH)?.sha256;
  if (requireLedgerPin || registeredLedgerHash) assert.equal(registeredLedgerHash, ledgerHashAtAdmission, "missing exact ledger-at-admission pin");
  const entries = lines.map((line) => JSON.parse(line)).filter((e) => e.run_id === runId);
  assert.equal(entries.length, 1, "admission receipt duplicated");
  assert.equal(entries[0].plan_sha256, accepted.ledger_plan_sha256, "receipt does not belong to the approved plan");
  assert.equal(entries[0].units.length, 1);
  assert.equal(entries[0].units[0].unit, unitId);
  assert.deepEqual(entries[0].units[0].files.map((f) => [f.file, f.new_sha256]).sort(), files.map((f) => [f.path, f.sha256]).sort());
  console.log(registeredLedgerHash ? "Verified both GVC files, offline reproduction, approval and exact ledger receipt." : "Verified both GVC files and the linked receipt; register its final hash before closure.");
}

function main(args) {
  assert.equal(args.length, 1, "choose --plan, --manifest, --offline, --check-present or --check-admitted");
  if (args[0] === "--check-admitted") return checkAdmitted();
  if (args[0] === "--check-present") {
    if (!fs.existsSync(safePath(root, dir))) {
      const register = JSON.parse(read(registerFile));
      const approved = register.refreshes.some((r) => r.run_id === runId && r.status === "owner_approved");
      const applied = fs.readFileSync(safePath(root, LEDGER_PATH), "utf8").includes(`"run_id":"${runId}"`);
      assert(!(approved && applied), "approved and applied GVC store absent");
      console.log("No GVC store present; post-admission verification does not apply."); return;
    }
    if (stageRoot()) { checkStore(); console.log("Verified stage bytes from the retained archives."); return; }
    return checkAdmitted(false);
  }
  if (args[0] === "--manifest") { process.stdout.write(inputs().get(manifestFile)); return; }
  if (args[0] === "--plan") {
    const files = pins(inputs());
    const ledger = verifyLedger(safePath(root, LEDGER_PATH)); assert(ledger.ok);
    process.stdout.write(json({
      schema_version: "atlas-gvc-first-ingestion-review-v1", unit: unitId, run_id: runId,
      source_manifest_sha256: expectedManifest, candidate_sha256: expectedStore, files,
      governance: { register: registerFile, scope_module: "docs/political-data/source-closure/data-refresh-amendments.mjs",
        verification: "eurostat-figaro-gvc: exact first-ingestion scope, hash-verified offline rebuild and chained receipt (refresh-admission.mjs --check-admitted)",
        proposed_new_path_scope: files.map((f) => f.path), allowed_existing_change: LEDGER_PATH,
        formal_model_input_change_allowed: false, frozen_snapshot_change_allowed: false, political_data_change_allowed: false, model_change_allowed: false,
        research_gate_change_allowed: false, release_version_change_allowed: false, mirror_publication_allowed: false, exporter_change_allowed: false, presentation_allowed: false },
      ledger_proposal: { schema_version: "data-refresh-ledger-entry-v1", tool_version: "data-refresh-v1", run_id: runId, mode: unitId,
        previous_entry_sha256: ledger.last, previous_file_sha256: sha(read(LEDGER_PATH)), unit: unitId, revised: 0, deleted: 0,
        numerical_new_records: expectedCells, formal_model_impact: "none" },
    }));
    return;
  }
  assert(args[0] === "--offline" && stageRoot(), "offline writer requires an official .tmp-data-refresh run/stage; no direct or custom target");
  if (fs.existsSync(safePath(root, dir))) { checkStore(); return; }
  const files = inputs();
  const work = fs.mkdtempSync(safePath(root, "src/data/.gvc-stage-"));
  try {
    for (const [p, bytes] of files) fs.writeFileSync(path.join(work, path.relative(dir, p)), bytes, { flag: "wx" });
    fs.renameSync(work, safePath(root, dir));
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
  console.log("Prepared 2 GVC files in the transaction stage.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
