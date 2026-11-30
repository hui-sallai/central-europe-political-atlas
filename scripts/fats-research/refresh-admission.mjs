// Bounded first-ingestion writer. Only the official planner's isolated stage is writable.
// Plan, canonical-scope and post-admission checks are read-only.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { CONTROL, INDICATOR, LAYERS, QUERIES, sha } from "./acquire-eurostat-fats.mjs";
import { buildCandidate } from "./build-fats-store.mjs";
import { LEDGER_PATH, verifyLedger } from "../data-refresh/lib.mjs";

const root = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."));
const dir = "src/data/fats";
const research = "docs/research-fats";
const sourceManifest = research + "/raw/manifest.json";
const expectedManifest = "b7947d2377fea44ee8e46415b3b6488998c8fd714c836a4366a6727112f0e8af";
const expectedStore = "3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a";
const bounded = QUERIES.filter(q => q.layer !== "ifats_pre2008");
export const runId = "eurostat-fats-20261130";
export const manifestFile = dir + "/fats_manifest.json";
export const storeFile = dir + "/fats_observations.json";
const registerFile = "docs/legal-security/data_refresh_amendments.json";
const rawFile = id => dir + "/raw/" + id + ".json";
export const firstIngestionPaths = [storeFile, manifestFile, ...bounded.map(q => rawFile(q.id))].sort();
const json = value => JSON.stringify(value, null, 2) + "\n";

export function safePath(base, name) {
  const pieces = name.split("/");
  assert(pieces.every(p => p && p !== "." && p !== ".." && !p.includes("\\")), "invalid relative file name");
  let p = base;
  for (const piece of pieces) {
    p = path.join(p, piece);
    const st = fs.lstatSync(p, {throwIfNoEntry: false});
    assert(!st?.isSymbolicLink(), "refusing symbolic link in " + name);
  }
  return p;
}

function read(name) { return fs.readFileSync(safePath(root, name)); }
function requiredHash(name, digest) {
  const bytes = read(name);
  assert.equal(sha(bytes), digest, "exact hash mismatch for " + name);
  return bytes;
}

function stageRoot() {
  return path.basename(root) === "stage" && path.basename(path.dirname(path.dirname(root))) === ".tmp-data-refresh"
    && /^[a-zA-Z0-9_-]+$/.test(path.basename(path.dirname(root)));
}

function labels(table, dimension, map) {
  table[dimension] ??= {};
  for (const [code, label] of Object.entries(map)) {
    if (table[dimension][code]) assert.equal(table[dimension][code], label, "conflicting official label in one table");
    table[dimension][code] = label;
  }
}

const economyCodes = new Set(("AE AT AU BA BE BG BM BR CA CH CN_X_HK CY CZ DE DK EL ES FI FR HK HR HU IE IL IN IT JE JP KR KY KZ LI LT LU MK MT MX NL NO PL RO RS RU SE SG SI SK TR UA UK US VG ZA").split(" "));

function makeManifest(seed, compact) {
  const tables = {}, queries = {};
  for (const q of bounded) {
    const m = seed.queries[q.id], t = seed.tables[m.table], c = seed.constraints[m.table];
    assert.equal(m.raw_file, research + "/raw/" + q.id + ".json");
    const raw = JSON.parse(requiredHash(m.raw_file, m.sha256));
    const dest = rawFile(q.id);
    queries[q.id] = {table:m.table, layer:m.layer, url:m.url, retrieved_at:m.retrieved_at,
      response_updated:m.updated, raw_file:dest, bytes:m.bytes, sha256:m.sha256};
    const table = tables[m.table] ??= {title:t.name, dataset_code:m.table, dataset_url:"https://ec.europa.eu/eurostat/databrowser/view/" + m.table + "/default/table?lang=en",
      doi:t.doi, doi_url:"https://doi.org/" + t.doi, update_data:t.update_data, update_structure:t.update_structure,
      dataflow:{url:t.dataflow_url, retrieved_at:t.retrieved_at, sha256:t.dataflow_sha256},
      content_constraint:{url:c.url, retrieved_at:c.retrieved_at, sha256:c.sha256}, framework:LAYERS[m.layer],
      indicators:{}, industries:{}, controlling_economies:{}, source_flags:{}};
    const indicators = raw.dimension.indic_sbs ?? raw.dimension.indic_sb;
    for (const [code,label] of Object.entries(indicators.category.label)) {
      if (!compact.dictionaries.indicator_code.includes(code)) continue;
      table.indicators[code] = {label, concept:INDICATOR[code][0], unit:INDICATOR[code][1],
        use:code.endsWith("_PCH_PRE") ? "reference_only_percentage_change" : m.layer === "egi_ratio" ? "published_EGI_reference" : m.layer.startsWith("sbs_") ? "population_check" : "additive"};
    }
    const industry = raw.dimension.nace_r2.category.label;
    labels(table, "industries", Object.fromEntries(Object.entries(industry).filter(([k]) => compact.dictionaries.nace.includes(k))));
    for (const [code,label] of Object.entries(raw.dimension.c_ctrl?.category.label ?? {})) {
      if (!compact.dictionaries.c_ctrl.includes(code)) continue;
      const kind = CONTROL[code] ?? (economyCodes.has(code) ? "single_economy" : "unclassified");
      table.controlling_economies[code] = {label,kind};
    }
    for (const [flag,label] of Object.entries(raw.extension?.status?.label ?? {})) {
      if (compact.dictionaries.obs_flag.includes(flag)) table.source_flags[flag] = label;
    }
  }
  return {
    schema_version:"atlas-fats-manifest-v1", unit:"eurostat-fats", proposed_first_run:runId,
    data_type:"descriptive_enterprise_activity", research_snapshot:"7223c1ec2168ddcb7b426d13706c8ee0bd922d8d",
    source_manifest_sha256:expectedManifest, normalized_store:{path:storeFile, sha256:expectedStore, records:compact.record_count},
    admission_authority:{register:registerFile, ledger:LEDGER_PATH, note:"Admission requires the owner-approved exact hashes and the linked apply receipt. The immutable store carries its original research-stage status."},
    source_conditions:{publisher:"Eurostat", terms_url:"https://ec.europa.eu/eurostat/help/copyright-notice",
      attribution:"Cite Eurostat, the dataset DOI or data code and the access date of the individual extract.",
      translation:"Atlas translations and descriptions are its own responsibility. Where there is a discrepancy, consult the original Eurostat text.",
      modifications:"The Atlas arranged a subset of Eurostat records and calculates descriptive shares. Eurostat bears no responsibility for the Atlas calculations or translations.",
      exceptions:"Third-party rights and statistical confidentiality apply. No residual reconstruction. Data from other providers or reporting economies require independent rights review."},
    disclosure:{en:"Source: Eurostat. Cite the dataset DOI or code and the actual access date for this extract. The Atlas selects and arranges the records, calculates descriptive shares and supplies its own translations. Eurostat bears no responsibility for those changes or translations. Official original-language definitions prevail. Third-party rights apply; confidential cells are withheld and must not be inferred.",
      "zh-CN":"来源为欧盟统计局（Eurostat）。引用时请注明数据集 DOI 或代码及该次提取的实际访问日期。Atlas 选取、编排记录，计算描述性占比，并提供译文。欧盟统计局不对这些修改或译文负责。统计定义以官方原文为准。第三方权利仍适用，保密单元格不披露，也不得反推。"},
    concept_sources:{inward_fats:"https://ec.europa.eu/eurostat/cache/metadata/en/fats_sims.htm", ebs_sbs:"https://ec.europa.eu/eurostat/cache/metadata/en/sbs_esms.htm",
      historical_sbs:"https://ec.europa.eu/eurostat/cache/metadata/en/sbs_h_esms.htm"},
    semantics:{control:"The ultimate controlling institutional unit is the unit at the head of the chain of control. Control concerns the ability to determine general corporate policy; it can involve direct or indirect control. Use Eurostat's published classifications.",
      domestic:"The ultimate controller is resident in the compiling economy.",foreign:"The ultimate controller is not resident in the compiling economy.",
      enterprise:"An organisational unit producing goods or services with autonomy in decision-making; one or more legal units may form one enterprise.",
      persons_employed:"Persons employed include employees and self-employed persons. Historical and EBS population and variable definitions are table-specific.",
      value_added:"Use the table-specific official indicator: V12150 is historical value added at factor cost (gross operating income adjusted for operating subsidies and indirect taxes). AV_MEUR is EBS value added, based on net operating income adjusted for depreciation, amortisation and employee benefits.",
      turnover:"Use the table-specific official indicator: V12110 covers historical turnover or gross premiums written. Under EBS, NETTUR_MEUR is income from ordinary activities after price reductions, discounts and rebates.",
      fdi:"FDI begins at 10% of voting power in the direct-investment relationship. FATS records enterprise activity by ultimate control.",
      strict_comparison:"Same year, table, framework, precise industry, population, additive variable and unit; positive denominator, no applicable definition-difference flag and exact-sector SBS evidence within the Atlas 2% screen.",
      parent_section:"A parent-section check permits only a qualified description where the sector is outside the SBS coverage. Withheld SBS cells remain withheld.",
      chronology:"Separate 2008–2020 and 2021–2024 frameworks. Break each series at missing, suppressed and recorded break observations. Serbia has no admitted pre-2021 FATS history.",
      controller_coverage:"The two full partner tables retain priority economies, groups and any qualifying economy reaching 1% on its unrounded share using the same-table foreign-controlled total. Industry extracts retain all acquired controlling economies for the selected measures. The archived descriptive output has 12 rows from three selections reaching 1% only after rounding; preserve the archive and label selection-policy differences. Overlapping aggregates cannot be summed; never infer a suppressed cell.",
      auxiliary_sbs:"The immutable candidate includes 1,124 historical SBS rows without an exact FATS WORLD match, including 880 Serbian rows from 2016–2020. They supply no FATS observation, denominator or eligible enterprise share.",
      egi:"The candidate retains 266 percentage-change rows. Official EGI percentage-change rows remain reference-only pending a separate use decision; percentages and percentage changes are distinct. Published EGI ratios do not override population restrictions."},
    tables, queries, sources:Object.entries(queries).map(([id,q]) => ({dataset:q.table + ":" + id, url:q.url, retrieved_at:q.retrieved_at, dataset_updated_at:tables[q.table].update_data, sha256:q.sha256, raw_file:q.raw_file})),
  };
}

function candidateBytes(seed) {
  const bytes = Buffer.from(buildCandidate(seed, bounded));
  assert.equal(bytes.length, 7483954);
  assert.equal(sha(bytes), expectedStore);
  return bytes;
}

function inputs() {
  const seed = JSON.parse(requiredHash(sourceManifest, expectedManifest));
  for (const q of bounded) safePath(root, seed.queries[q.id].raw_file);
  const bytes = candidateBytes(seed);
  const compact = JSON.parse(bytes);
  const manifest = makeManifest(seed, compact);
  return new Map([[storeFile, bytes], [manifestFile, Buffer.from(json(manifest))],
    ...bounded.map(q => [rawFile(q.id), requiredHash(seed.queries[q.id].raw_file, seed.queries[q.id].sha256)])]);
}

function pins(files) {
  return [...files].map(([path,bytes]) => ({path, bytes:bytes.length, sha256:sha(bytes)})).sort((a,b) => a.path < b.path ? -1 : 1);
}

function fileSet(base, relative) {
  return fs.readdirSync(safePath(base, relative), {withFileTypes:true}).flatMap(entry => {
    const p = relative + "/" + entry.name;
    assert(!entry.isSymbolicLink(), "unexpected link in first ingestion");
    if (entry.isDirectory()) return fileSet(base, p);
    assert(entry.isFile(), "unexpected entry in first ingestion");
    return [p];
  }).sort();
}

export function checkStore(base = root) {
  assert.deepEqual(fileSet(base, dir), firstIngestionPaths);
  const metadata = JSON.parse(fs.readFileSync(safePath(base, manifestFile)));
  assert.equal(metadata.schema_version, "atlas-fats-manifest-v1");
  assert.deepEqual(Object.keys(metadata.queries).sort(), bounded.map(q => q.id).sort());
  for (const q of bounded) {
    const m = metadata.queries[q.id];
    assert.equal(m.raw_file, rawFile(q.id));
    assert.equal(m.table, q.table);
    assert.equal(m.layer, q.layer);
    safePath(base, m.raw_file);
  }
  // The reconstruction helper resolves input paths against this copy of the repository.
  assert.equal(base, root);
  const original = requiredHash(storeFile, expectedStore);
  assert(original.equals(candidateBytes(metadata)), "archive reconstruction differs from the immutable store");
  return firstIngestionPaths.map(p => ({path:p,sha256:sha(read(p))}));
}

function approval(base, files) {
  const {refreshes} = JSON.parse(fs.readFileSync(safePath(base, registerFile)));
  const rec = refreshes.filter(r => r.run_id === runId);
  assert.equal(rec.length, 1, "missing unique owner approval for this run");
  assert.equal(rec[0].unit, "eurostat-fats");
  assert.equal(rec[0].status, "owner_approved");
  for (const k of ["formal_model_input_change_allowed","frozen_snapshot_change_allowed","political_data_change_allowed","model_change_allowed","research_gate_change_allowed","release_version_change_allowed"]) assert.equal(rec[0][k], false);
  assert.deepEqual(rec[0].files.filter(f => f.path !== LEDGER_PATH).map(f => [f.path,f.sha256]).sort(),
    files.map(f => [f.path,f.sha256]).sort(), "approval does not match all fifteen exact hashes");
  return rec[0];
}

export function authorizeFirstIngestion(base, stage, plan, unit, acceptStop) {
  assert.equal(plan.run_id, runId);
  assert(plan.offline && plan.mode === "eurostat-fats" && plan.units.length === 1 && acceptStop?.trim(), "requires the dedicated offline run and recorded owner decision");
  assert.equal(plan.stage, ".tmp-data-refresh/" + runId + "/stage");
  assert.equal(fs.realpathSync(stage), safePath(base, plan.stage));
  assert.equal(unit.unit, "eurostat-fats");
  assert.equal(plan.coverage_reaudit, "not_needed", "the FATS admission cannot rewrite any coverage audit");
  assert.deepEqual(plan.changed_files.map(f => f.file).sort(), firstIngestionPaths);
  const proposal = JSON.parse(fs.readFileSync(safePath(base, research + "/verification/canonical-admission-plan.json")));
  assert.equal(sha(fs.readFileSync(safePath(base, LEDGER_PATH))), proposal.ledger_proposal.previous_file_sha256, "ledger changed since this review");
  assert.deepEqual(fileSet(stage, dir), firstIngestionPaths);
  assert(!fs.existsSync(safePath(base, dir)), "first ingestion requires an absent canonical directory");
  safePath(base, LEDGER_PATH);
  assert.deepEqual(unit.files.map(f => f.file).sort(), firstIngestionPaths);
  assert(unit.files.every(f => f.change === "added" && f.canonical_sha256 === null));
  const files = unit.files.map(f => ({path:f.file,sha256:sha(fs.readFileSync(safePath(stage, f.file)))}));
  assert.deepEqual(files.map(f => [f.path,f.sha256]).sort(), proposal.files.map(f => [f.path,f.sha256]).sort(), "staged bytes differ from the reviewed write set");
  approval(base,files);
  assert.equal(files.find(f => f.path === storeFile).sha256, expectedStore);
}

function checkAdmitted(requireLedgerPin = true) {
  const files = checkStore();
  const accepted = approval(root, files);
  const ledger = safePath(root, LEDGER_PATH);
  assert(verifyLedger(ledger).ok);
  const lines = fs.readFileSync(ledger, "utf8").trimEnd().split("\n");
  const found = lines.findIndex(line => JSON.parse(line).run_id === runId);
  const ledgerHashAtAdmission = sha(lines.slice(0, found + 1).join("\n") + "\n");
  const registeredLedgerHash = accepted.files.find(f => f.path === LEDGER_PATH)?.sha256;
  if (requireLedgerPin || registeredLedgerHash) assert.equal(registeredLedgerHash, ledgerHashAtAdmission, "missing exact ledger-at-admission pin");
  const entries = lines.map(line => JSON.parse(line)).filter(e => e.run_id === runId);
  assert.equal(entries.length,1,"admission receipt missing or duplicated");
  assert.equal(entries[0].units.length,1);
  assert.equal(entries[0].units[0].unit,"eurostat-fats");
  assert.deepEqual(entries[0].units[0].files.map(f => [f.file,f.new_sha256]).sort(), files.map(f => [f.path,f.sha256]).sort());
  console.log(registeredLedgerHash ? "Verified all fifteen files, offline reproduction, approval and exact ledger receipt." : "Verified all fifteen files and the linked receipt; register its final hash before closure.");
}

function main(args) {
  assert.equal(args.length, 1, "choose --plan, --manifest, --offline, --check-present or --check-admitted");
  if (args[0] === "--check-admitted") return checkAdmitted();
  if (args[0] === "--check-present") {
    if (!fs.existsSync(safePath(root,dir))) {
      const register = JSON.parse(read(registerFile));
      assert(!register.refreshes.some(r => r.run_id === runId && r.status === "owner_approved"), "approved store absent");
      console.log("No FATS store present; post-admission verification does not apply."); return;
    }
    if (stageRoot()) { checkStore(); console.log("Verified stage bytes from the retained archives."); return; }
    return checkAdmitted(false);
  }
  if (args[0] === "--manifest") { process.stdout.write(inputs().get(manifestFile)); return; }
  if (args[0] === "--plan") {
    const files = pins(inputs());
    const ledger = verifyLedger(safePath(root, LEDGER_PATH)); assert(ledger.ok);
    process.stdout.write(json({schema_version:"atlas-fats-first-ingestion-review-v1",status:"proposed_not_approved", unit:"eurostat-fats", run_id:runId,
      source_manifest_sha256:expectedManifest, candidate_sha256:expectedStore, files,
      governance:{register:registerFile, scope_module:"docs/political-data/source-closure/data-refresh-amendments.mjs",
        registered_baseline:"d68d0e10fa0c83b57e044af02e352379aa9e9d2d", approved_on:null, approved_by:null, ledger_plan_sha256:null,
        verification:"eurostat-fats: exact first-ingestion scope, hash-verified offline rebuild and chained receipt (refresh-admission.mjs --check-admitted)",
        proposed_new_path_scope:files.map(f => f.path), allowed_existing_change:LEDGER_PATH,
        formal_model_input_change_allowed:false, frozen_snapshot_change_allowed:false, political_data_change_allowed:false, model_change_allowed:false,
        research_gate_change_allowed:false, release_version_change_allowed:false, mirror_publication_allowed:false, exporter_change_allowed:false},
      ledger_proposal:{schema_version:"data-refresh-ledger-entry-v1", tool_version:"data-refresh-v1", run_id:runId, mode:"eurostat-fats",
        previous_entry_sha256:ledger.last, previous_file_sha256:sha(read(LEDGER_PATH)), unit:"eurostat-fats", revised:0, deleted:0,
        numerical_new_records:233362, formal_model_impact:"none", materialize_on_apply:["planned_at","applied_at","plan_sha256","repository_head_at_plan","owner_acceptance_of_stop_conditions","stage_validators","units","final_ledger_sha256"]}}));
    return;
  }
  assert(args[0] === "--offline" && stageRoot(), "offline writer requires an official .tmp-data-refresh run/stage; no direct or custom target");
  if (fs.existsSync(safePath(root, dir))) { checkStore(); return; }
  const files = inputs();
  const work = fs.mkdtempSync(safePath(root,"src/data/.fats-stage-"));
  try {
    fs.mkdirSync(path.join(work,"raw"));
    for (const [p,bytes] of files) fs.writeFileSync(path.join(work,path.relative(dir,p)), bytes, {flag:"wx"});
    fs.renameSync(work,safePath(root,dir));
  } finally { fs.rmSync(work,{recursive:true,force:true}); }
  console.log("Prepared 15 FATS files in the transaction stage.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode=1; }
}
