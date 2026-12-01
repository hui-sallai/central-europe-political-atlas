import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { authorizeFirstIngestion, firstIngestionPaths, runId, safePath, storeFile, unitId } from "../../scripts/trade-structure-research/refresh-admission.mjs";
import { tradeRefreshRecords } from "../../scripts/trade-structure-research/refresh-store-adapter.mjs";
import { sha256 } from "../../scripts/data-refresh/lib.mjs";

const writer = "scripts/trade-structure-research/refresh-admission.mjs";
const proposal = JSON.parse(fs.readFileSync("docs/research-trade-structure/verification/canonical-admission-plan.json"));

test("read-only trade plan reproduces the reviewed write set and manifest", () => {
  const replay = spawnSync(process.execPath, [writer, "--plan"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  assert.equal(replay.status, 0, replay.stderr);
  const reconstructed = JSON.parse(replay.stdout);
  assert.deepEqual(reconstructed.files, proposal.files);
  assert.deepEqual(reconstructed.governance, proposal.governance);
  assert.deepEqual(firstIngestionPaths, proposal.files.map((f) => f.path));
  assert.equal(proposal.files.find((f) => f.path === storeFile).sha256, "f53285707e7b6386027952285e840c9d1df4fafc68f3d9ddf65af1a350d096c6");
  const metadata = fs.readFileSync("docs/research-trade-structure/verification/proposed-trade-manifest.json");
  assert.equal(sha256(metadata), proposal.files.find((f) => f.path.endsWith("/trade_manifest.json")).sha256);
  const doc = JSON.parse(metadata);
  assert.equal(doc.sources.length, 17);
  assert(doc.sources.every((s) => s.retrieved_at.endsWith("Z") && s.dataset_updated_at && s.url.startsWith("https://ec.europa.eu/eurostat/api/comext/")));
  assert(doc.sources.every((s) => s.raw_file.startsWith("docs/research-trade-structure/raw/")));
  assert.match(doc.public_mirror, /^not approved/);
  assert.match(doc.presentation, /^not approved/);
  for (const g of ["mirror_publication_allowed", "exporter_change_allowed", "presentation_allowed", "formal_model_input_change_allowed"]) assert.equal(proposal.governance[g], false, g);
});

test("writer refuses direct and arbitrary targets and never writes public files", () => {
  for (const args of [["--target", "src/data/trade"], ["--offline"], ["--online"], ["--offline", "--target", "/other"], []]) {
    assert.notEqual(spawnSync(process.execPath, [writer, ...args]).status, 0, args.join(" "));
  }
  const exists = fs.existsSync(storeFile);
  assert.equal(spawnSync(process.execPath, [writer, "--check-admitted"]).status === 0, exists);
  assert(firstIngestionPaths.every((p) => p.startsWith("src/data/trade/") && !p.includes("/raw/")));
});

test("trade paths reject traversal and symbolic links", (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trade-path-test-"));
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

test("refresh adapter keeps the full product identity and refuses invalid rows", () => {
  const fixture = {
    schema_version: "atlas-trade-structure-store-v1", columns: ["query_id", "reporter", "partner", "product", "flow", "indicator", "period", "value", "source_flag"],
    dictionaries: { query_id: ["hs2_bilateral_HU"], reporter: ["HU"], partner: ["CN"], product: ["85"], flow: ["imports"], indicator: ["VALUE_EUR"], period: ["2025"], source_flag: [null] },
    rows: [[0, 0, 0, 0, 0, 0, 0, 0, 0]], record_count: 1, reporters: { HU: "hungary" },
    queries: { hs2_bilateral_HU: { dataset: "DS-059341", layer: "comext_hs", classification: "HS2-4-6" } },
  };
  const [row] = tradeRefreshRecords(fixture);
  assert.equal(row.key, "hs2_bilateral_HU:HU:CN:85:imports:VALUE_EUR:2025");
  assert.equal(row.series, "trade:hs2_bilateral_HU:HU:CN:85:imports:VALUE_EUR");
  assert.equal(row.value, 0, "a published zero stays zero");
  assert.equal(row.unit, "EUR"); assert.equal(row.country, "hungary"); assert.equal(row.cross_country, null);
  assert.deepEqual(tradeRefreshRecords({ records: [] }), []);
  for (const mutate of [
    (d) => { d.rows[0][7] = null; }, (d) => { d.rows[0][2] = 5; }, (d) => { d.rows[0].pop(); },
    (d) => d.dictionaries.partner.push("CN"), (d) => { d.schema_version = "future"; },
    (d) => { d.rows.push([...d.rows[0]]); d.record_count++; }, (d) => { d.dictionaries.source_flag = ["c"]; },
    (d) => { d.dictionaries.indicator = ["VALUE_USD"]; },
  ]) {
    const invalid = structuredClone(fixture); mutate(invalid);
    assert.throws(() => tradeRefreshRecords(invalid));
  }
});
