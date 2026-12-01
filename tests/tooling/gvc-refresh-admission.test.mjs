import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { authorizeFirstIngestion, firstIngestionPaths, runId, safePath, storeFile, unitId } from "../../scripts/gvc-research/refresh-admission.mjs";
import { gvcRefreshRecords } from "../../scripts/gvc-research/refresh-store-adapter.mjs";
import { sha256 } from "../../scripts/data-refresh/lib.mjs";

const writer = "scripts/gvc-research/refresh-admission.mjs";
const proposal = JSON.parse(fs.readFileSync("docs/research-gvc/verification/canonical-admission-plan.json"));

test("read-only GVC plan reproduces the reviewed write set and manifest", () => {
  const replay = spawnSync(process.execPath, [writer, "--plan"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  assert.equal(replay.status, 0, replay.stderr);
  const reconstructed = JSON.parse(replay.stdout);
  assert.deepEqual(reconstructed.files, proposal.files);
  assert.deepEqual(reconstructed.governance, proposal.governance);
  assert.deepEqual(firstIngestionPaths, proposal.files.map((f) => f.path));
  assert.equal(proposal.files.find((f) => f.path === storeFile).sha256, "598e05465d5a6b8db6b2d4a5a0ab8861ef6b866906eb45c8f3c32488aae721fe");
  const metadata = fs.readFileSync("docs/research-gvc/verification/proposed-gvc-manifest.json");
  assert.equal(sha256(metadata), proposal.files.find((f) => f.path.endsWith("/gvc_manifest.json")).sha256);
  const doc = JSON.parse(metadata);
  assert.equal(doc.sources.length, 55);
  assert(doc.sources.every((s) => s.retrieved_at.endsWith("Z") && s.dataset_updated_at && s.url.startsWith("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/naio_10_fg")));
  assert(doc.sources.every((s) => s.raw_file.startsWith("docs/research-gvc/raw/")));
  assert.match(doc.public_mirror, /^not approved/);
  assert.match(doc.presentation, /^not approved/);
  for (const g of ["mirror_publication_allowed", "exporter_change_allowed", "presentation_allowed", "formal_model_input_change_allowed"]) assert.equal(proposal.governance[g], false, g);
});

test("writer refuses direct and arbitrary targets and never writes public files", () => {
  for (const args of [["--target", "src/data/gvc"], ["--offline"], ["--online"], ["--offline", "--target", "/other"], []]) {
    assert.notEqual(spawnSync(process.execPath, [writer, ...args]).status, 0, args.join(" "));
  }
  const exists = fs.existsSync(storeFile);
  assert.equal(spawnSync(process.execPath, [writer, "--check-admitted"]).status === 0, exists);
  assert(firstIngestionPaths.every((p) => p.startsWith("src/data/gvc/") && !p.includes("/raw/")));
});

test("GVC paths reject traversal and symbolic links", (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gvc-path-test-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.symlinkSync("missing", path.join(tmp, "redirect"));
  for (const name of ["redirect/output", "redirect", "../other", "/absolute", "dir//leaf", "dir/./path", "dir\\leaf"]) assert.throws(() => safePath(tmp, name));
  assert.equal(safePath(tmp, "a/new-file"), path.join(tmp, "a", "new-file"));
});

test("canonical preflight refuses broader modes and stages", () => {
  const plan = { run_id: runId, offline: true, mode: "annual", units: [{}] };
  assert.throws(() => authorizeFirstIngestion(".", ".", plan, {}, "owner"), /dedicated offline run/);
  plan.mode = unitId;
  assert.throws(() => authorizeFirstIngestion(".", ".", plan, {}, ""), /dedicated offline run/);
  plan.stage = "../escape";
  assert.throws(() => authorizeFirstIngestion(".", ".", plan, {}, "owner"), /\.tmp-data-refresh/);
});

test("refresh adapter keeps the full value-added identity, keeps zeros and refuses invalid rows", () => {
  const fixture = {
    schema_version: "atlas-gvc-figaro-store-v1", columns: ["table", "geo", "indicator", "nace_r2", "counterpart", "unit", "values"],
    dictionaries: { table: ["naio_10_fgfoem"], geo: ["HU"], indicator: ["VALUE"], nace_r2: ["C29"], counterpart: ["DE"], unit: ["THS_EUR"] },
    periods: [2023, 2024], rows: [[0, 0, 0, 0, 0, 0, [0, null]]], series_count: 1, cell_count: 1,
    tables: { naio_10_fgfoem: { counterpart_dimension: "c_orig", fixed: { c_imp: "TOTAL" } } },
  };
  const records = gvcRefreshRecords(fixture);
  assert.equal(records.length, 1, "an unpublished cell stays absent");
  assert.equal(records[0].key, "gvc:naio_10_fgfoem:HU:VALUE:C29:DE:THS_EUR:2023");
  assert.equal(records[0].value, 0, "a published zero stays zero");
  assert.equal(records[0].unit, "THS_EUR"); assert.equal(records[0].cross_country, null);
  assert.deepEqual(gvcRefreshRecords({ records: [] }), []);
  for (const mutate of [
    (d) => { d.rows[0][6][0] = Number.NaN; }, (d) => { d.rows[0][1] = 5; }, (d) => { d.rows[0][6].pop(); },
    (d) => d.dictionaries.geo.push("HU"), (d) => { d.schema_version = "future"; },
    (d) => { d.rows.push(structuredClone(d.rows[0])); d.series_count++; d.cell_count++; }, (d) => { d.dictionaries.unit = ["USD"]; },
    (d) => { d.cell_count = 2; }, (d) => { d.dictionaries.table = ["naio_10_unknown"]; },
  ]) {
    const invalid = structuredClone(fixture); mutate(invalid);
    assert.throws(() => gvcRefreshRecords(invalid));
  }
});
