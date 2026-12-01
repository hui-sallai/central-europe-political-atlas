// Bounded first-ingestion writer for the product-trade layer (owner approval 2026-12-01 of
// docs/research-trade-structure/admission_proposal.json). Only the official planner's isolated stage is writable;
// --plan, --manifest, --check-present and --check-admitted are read-only.
//
// The canonical write set is exactly two files: the normalized store (the candidate bytes reviewed in the proposal) and its
// source manifest. The raw Comext responses stay in their hash-pinned research archive (docs/research-trade-structure/raw);
// the manifest points to them and every reconstruction re-verifies their digests.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { buildRows, rowId, sha, storeText } from "./acquire-comext-trade.mjs";
import { selectRows } from "./build-trade-store.mjs";
import { LEDGER_PATH, verifyLedger } from "../data-refresh/lib.mjs";

const root = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."));
const dir = "src/data/trade";
const research = "docs/research-trade-structure";
const sourceManifest = research + "/raw/manifest.json";
const expectedManifest = "23c616194927535bb762ad1c2499daa7298103f03960df1026012007efd7d58f";
const expectedStore = "f53285707e7b6386027952285e840c9d1df4fafc68f3d9ddf65af1a350d096c6";
const expectedBytes = 21909713;
const expectedRecords = 681686;
export const unitId = "eurostat-comext-products";
export const runId = "eurostat-comext-products-20261201";
export const storeFile = dir + "/trade_product_observations.json";
export const manifestFile = dir + "/trade_manifest.json";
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

/** Rebuild the reviewed candidate bytes from the archived raw responses (each digest re-verified by buildRows). */
function candidateBytes() {
  const seed = JSON.parse(requiredHash(sourceManifest, expectedManifest));
  for (const q of seed.query_order) safePath(root, seed.queries[q].raw_file);
  const rows = selectRows(buildRows(seed));
  assert.equal(new Set(rows.map(rowId)).size, rows.length, "duplicate observation ids");
  const bytes = Buffer.from(storeText(seed, rows).replace('"status":"staged_not_admitted"', '"status":"candidate_not_admitted"'));
  assert.equal(rows.length, expectedRecords);
  assert.equal(bytes.length, expectedBytes);
  assert.equal(sha(bytes), expectedStore);
  return { seed, bytes };
}

function makeManifest(seed) {
  const rights = JSON.parse(read(research + "/rights_assessments.json")).assessments.find((a) => a.id === "rights-eurostat-comext-2026-12-01");
  assert(rights, "missing rights decision");
  const comext = seed.query_order.filter((q) => seed.queries[q].source === "eurostat_comext");
  return {
    schema_version: "atlas-trade-manifest-v1", unit: unitId, first_run: runId,
    data_type: "merchandise_trade_by_product", descriptive_only: true,
    research_snapshot: "ed1bdba7f14f29cb3ecb74c42d978ad9de441e99",
    source_manifest: { path: sourceManifest, sha256: expectedManifest },
    normalized_store: { path: storeFile, sha256: expectedStore, bytes: expectedBytes, records: expectedRecords,
      note: "Immutable admitted bytes. The internal status field keeps its research-stage value; admission is recorded by the register and the ledger." },
    admission_authority: { register: registerFile, ledger: LEDGER_PATH, proposal: research + "/admission_proposal.json",
      note: "Admission requires the owner-approved exact hashes and the linked apply receipt." },
    public_mirror: "not approved (separate owner decision; per-reporter split recommended)",
    presentation: "not approved (separate owner decision; see docs/research-trade-structure/codex_handoff.md)",
    excluded_from_admission: [
      "SORS 1701IND01 (reference only)",
      "country-partner rows of non-focus HS chapters (staged research only)",
      "strategic rows for partners AT FR IT NL RU TW (staged research only)",
      "CPA three-digit rows for DE CN US (staged research only)",
      "all derived results (shares, RCA, concentration, bridges): computed, never stored as observations",
    ],
    source_conditions: {
      publisher: "Eurostat", rights_decision: rights.id, registry_record: rights.registry_record,
      terms_url: "https://ec.europa.eu/eurostat/help/copyright-notice",
      attribution: "Cite Eurostat, the Comext dataset code (DS-059341, DS-059366 or DS-059328) and the access date of the extract.",
      modifications: "The Atlas selected a subset of Comext cells and computes descriptive shares and indices. Eurostat bears no responsibility for the Atlas calculations or translations.",
      exceptions: "Confidential trade stays inside the not-elsewhere-specified codes and is never reconstructed. Serbian data are transmitted by SORS; the special trade system applies from 2010.",
    },
    disclosure: {
      en: "Source: Eurostat Comext. Cite the dataset code and the access date of this extract. The Atlas selects and arranges the records, calculates descriptive shares and supplies its own translations; Eurostat bears no responsibility for those changes or translations. Official original-language definitions prevail. Confidential trade is not disclosed and must not be inferred.",
      "zh-CN": "来源为欧盟统计局 Comext 数据库。引用时请注明数据集代码及本次提取的访问日期。Atlas 选取并编排记录、计算描述性占比并提供译文；欧盟统计局不对这些修改或译文负责。统计定义以官方原文为准。保密贸易不披露，也不得反推。",
    },
    semantics: {
      flow: "Exports: Comext flow 2, FOB-type statistical value. Imports: flow 1, CIF-type statistical value.",
      partner: "Exports by last known destination; extra-EU imports by origin; intra-EU imports by consignment. Import partner shares are not shares by country of production.",
      aggregates: "WORLD, INT_EU27_2020 and EXT_EU27_2020 are aggregates and are never added to member partners.",
      classification: "HS chapters and subheadings follow the CN of the reference year; HS editions 2002, 2007, 2012, 2017 and 2022 are crossed without correspondence weights. CPA 2.2 and BEC Rev.4 are Eurostat's own product groupings.",
      serbia: "Serbia (reporter XS) is kept from 2005; only 2010+ is cross-country eligible (special trade system).",
      eligibility: "A reporter-year-flow enters cross-country product shares only if the chapter sum is within ±0.5% of TOTAL and chapter 99 is at most 5%.",
      missing: "Absent cells are absent; nothing is zero-filled. Published zeros are kept as zeros.",
    },
    structures: Object.fromEntries(Object.entries(seed.structures).map(([d, s]) => [d, { name: s.name, url: s.url, retrieved_at: s.retrieved_at, update_data: s.update_data, raw_file: s.raw_file, sha256: s.raw_sha256, archive_sha256: s.archive_sha256 }])),
    sources: comext.map((q) => {
      const m = seed.queries[q];
      return { dataset: m.dataset + ":" + q, url: m.url, retrieved_at: m.retrieved_at, dataset_updated_at: m.update_data, sha256: m.raw_sha256, archive_sha256: m.archive_sha256, raw_file: m.raw_file, cells: m.cells };
    }),
  };
}

function inputs() {
  const { seed, bytes } = candidateBytes();
  return new Map([[storeFile, bytes], [manifestFile, Buffer.from(json(makeManifest(seed)))]]);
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
  assert.equal(plan.coverage_reaudit, "not_needed", "the trade admission cannot rewrite any coverage audit");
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
  console.log(registeredLedgerHash ? "Verified both trade files, offline reproduction, approval and exact ledger receipt." : "Verified both trade files and the linked receipt; register its final hash before closure.");
}

function main(args) {
  assert.equal(args.length, 1, "choose --plan, --manifest, --offline, --check-present or --check-admitted");
  if (args[0] === "--check-admitted") return checkAdmitted();
  if (args[0] === "--check-present") {
    if (!fs.existsSync(safePath(root, dir))) {
      const register = JSON.parse(read(registerFile));
      const approved = register.refreshes.some((r) => r.run_id === runId && r.status === "owner_approved");
      const applied = fs.readFileSync(safePath(root, LEDGER_PATH), "utf8").includes(`"run_id":"${runId}"`);
      assert(!(approved && applied), "approved and applied trade store absent");
      console.log("No trade store present; post-admission verification does not apply."); return;
    }
    if (stageRoot()) { checkStore(); console.log("Verified stage bytes from the retained archives."); return; }
    return checkAdmitted(false);
  }
  if (args[0] === "--manifest") { process.stdout.write(inputs().get(manifestFile)); return; }
  if (args[0] === "--plan") {
    const files = pins(inputs());
    const ledger = verifyLedger(safePath(root, LEDGER_PATH)); assert(ledger.ok);
    process.stdout.write(json({
      schema_version: "atlas-trade-first-ingestion-review-v1", unit: unitId, run_id: runId,
      source_manifest_sha256: expectedManifest, candidate_sha256: expectedStore, files,
      governance: { register: registerFile, scope_module: "docs/political-data/source-closure/data-refresh-amendments.mjs",
        verification: "eurostat-comext-products: exact first-ingestion scope, hash-verified offline rebuild and chained receipt (refresh-admission.mjs --check-admitted)",
        proposed_new_path_scope: files.map((f) => f.path), allowed_existing_change: LEDGER_PATH,
        formal_model_input_change_allowed: false, frozen_snapshot_change_allowed: false, political_data_change_allowed: false, model_change_allowed: false,
        research_gate_change_allowed: false, release_version_change_allowed: false, mirror_publication_allowed: false, exporter_change_allowed: false, presentation_allowed: false },
      ledger_proposal: { schema_version: "data-refresh-ledger-entry-v1", tool_version: "data-refresh-v1", run_id: runId, mode: unitId,
        previous_entry_sha256: ledger.last, previous_file_sha256: sha(read(LEDGER_PATH)), unit: unitId, revised: 0, deleted: 0,
        numerical_new_records: expectedRecords, formal_model_impact: "none" },
    }));
    return;
  }
  assert(args[0] === "--offline" && stageRoot(), "offline writer requires an official .tmp-data-refresh run/stage; no direct or custom target");
  if (fs.existsSync(safePath(root, dir))) { checkStore(); return; }
  const files = inputs();
  const work = fs.mkdtempSync(safePath(root, "src/data/.trade-stage-"));
  try {
    for (const [p, bytes] of files) fs.writeFileSync(path.join(work, path.relative(dir, p)), bytes, { flag: "wx" });
    fs.renameSync(work, safePath(root, dir));
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
  console.log("Prepared 2 trade files in the transaction stage.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
