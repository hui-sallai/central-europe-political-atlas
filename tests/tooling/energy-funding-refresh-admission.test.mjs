import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import * as energy from "../../scripts/energy-funding-research/refresh-admission-energy.mjs";
import * as funding from "../../scripts/energy-funding-research/refresh-admission-funding.mjs";
import { safePath } from "../../scripts/energy-funding-research/refresh-admission-lib.mjs";
import { energyRefreshRecords, fundingRefreshRecords } from "../../scripts/energy-funding-research/refresh-store-adapter.mjs";
import { sha256 } from "../../scripts/data-refresh/lib.mjs";

const units = [
  { mod: energy, writer: "scripts/energy-funding-research/refresh-admission-energy.mjs", store: "71ef601f1e4ac63af7499b0fd8721d7a6309e9f86ebd86668474e24a786f78d0", dir: "src/data/energy/" },
  { mod: funding, writer: "scripts/energy-funding-research/refresh-admission-funding.mjs", store: "9f270f675fa6692e98811f094044cf825c397bad441afca70e709ac770118c38", dir: "src/data/eu-funding/" },
];

for (const u of units) {
  test(`read-only ${u.mod.unitId} plan reproduces the reviewed write set and manifest`, () => {
    const proposal = JSON.parse(fs.readFileSync(u.mod.planFile));
    const replay = spawnSync(process.execPath, [u.writer, "--plan"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    assert.equal(replay.status, 0, replay.stderr);
    const reconstructed = JSON.parse(replay.stdout);
    assert.deepEqual(reconstructed.files, proposal.files);
    assert.deepEqual(reconstructed.governance, proposal.governance);
    assert.deepEqual(u.mod.firstIngestionPaths, proposal.files.map((f) => f.path));
    assert.equal(proposal.files.find((f) => f.path === u.mod.storeFile).sha256, u.store);
    const metadata = fs.readFileSync(`docs/research-energy-funding/verification/proposed-${u.mod.unitId}-manifest.json`);
    assert.equal(sha256(metadata), proposal.files.find((f) => f.path === u.mod.manifestFile).sha256);
    const doc = JSON.parse(metadata);
    assert(Array.isArray(doc.sources) && doc.sources.length > 0 && doc.sources.every((s) => s.dataset && s.url && s.sha256));
    assert.match(doc.public_mirror, /^not approved/);
    assert.match(doc.presentation, /^not approved/);
    for (const g of ["mirror_publication_allowed", "exporter_change_allowed", "presentation_allowed", "formal_model_input_change_allowed"]) assert.equal(proposal.governance[g], false, g);
  });

  test(`${u.mod.unitId} writer refuses direct and arbitrary targets and never writes public files`, () => {
    for (const args of [["--target", u.dir], ["--offline"], ["--online"], ["--offline", "--target", "/other"], []]) {
      assert.notEqual(spawnSync(process.execPath, [u.writer, ...args]).status, 0, args.join(" "));
    }
    assert.equal(spawnSync(process.execPath, [u.writer, "--check-admitted"]).status === 0, fs.existsSync(u.mod.storeFile));
    assert(u.mod.firstIngestionPaths.every((p) => p.startsWith(u.dir) && !p.includes("/raw/")));
  });

  test(`${u.mod.unitId} canonical preflight refuses broader modes and stages`, () => {
    const plan = { run_id: u.mod.runId, offline: true, mode: "annual", units: [{}] };
    assert.throws(() => u.mod.authorizeFirstIngestion(".", ".", plan, {}, "owner"), /dedicated offline run/);
    plan.mode = u.mod.unitId;
    assert.throws(() => u.mod.authorizeFirstIngestion(".", ".", plan, {}, ""), /dedicated offline run/);
    plan.stage = "../escape";
    assert.throws(() => u.mod.authorizeFirstIngestion(".", ".", plan, {}, "owner"), /\.tmp-data-refresh/);
  });
}

test("paths reject traversal and symbolic links", (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "energy-path-test-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.symlinkSync("missing", path.join(tmp, "redirect"));
  for (const name of ["redirect/output", "redirect", "../other", "/absolute", "dir//leaf", "dir/./path", "dir\\leaf"]) assert.throws(() => safePath(tmp, name));
  assert.equal(safePath(tmp, "a/new-file"), path.join(tmp, "a", "new-file"));
});

test("energy adapter keeps flags, zeros and absent cells, and refuses invalid rows", () => {
  const fixture = {
    schema_version: "atlas-energy-eurostat-store-v1", columns: ["table", "geo", "measure", "product", "partner", "unit", "values"],
    dictionaries: { table: ["nrg_ti_gas"], geo: ["AT"], measure: ["VALUE"], product: ["G3000"], partner: ["NSP"], unit: ["TJ_GCV"] },
    periods: [2023, 2024], rows: [[0, 0, 0, 0, 0, 0, [0, 5]]], flags: { "0:1": "p" }, series_count: 1, cell_count: 2,
    tables: { nrg_ti_gas: { measure_dimensions: [], product_dimension: "siec", partner_dimension: "partner" } },
  };
  const records = energyRefreshRecords(fixture);
  assert.equal(records.length, 2);
  assert.equal(records[0].key, "energy:nrg_ti_gas:AT:VALUE:G3000:NSP:TJ_GCV:2023");
  assert.equal(records[0].value, 0, "a published zero stays zero");
  assert.equal(records[1].comparability, "p", "the Eurostat flag is carried");
  assert.deepEqual(energyRefreshRecords({ records: [] }), []);
  for (const mutate of [
    (d) => { d.rows[0][6][0] = Number.NaN; }, (d) => { d.rows[0][1] = 5; }, (d) => { d.rows[0][6].pop(); },
    (d) => d.dictionaries.geo.push("AT"), (d) => { d.schema_version = "future"; }, (d) => { d.cell_count = 3; },
    (d) => { d.dictionaries.table = ["nrg_unknown"]; }, (d) => { d.rows[0][6][1] = null; d.cell_count = 1; },
  ]) {
    const invalid = structuredClone(fixture); mutate(invalid);
    assert.throws(() => energyRefreshRecords(invalid));
  }
});

test("funding adapter keeps stage and basis in the identity and refuses unknown stages", () => {
  const fixture = {
    schema_version: "atlas-eu-funding-store-v1", columns: ["source", "geo", "programme_period", "fund", "stage", "measure", "basis", "unit", "values"],
    dictionaries: { source: ["cohesion:pbbz-hmfu"], geo: ["CZ"], programme_period: ["2021-2027"], fund: ["ERDF"], stage: ["payment"], measure: ["total_net_payments"], basis: ["cumulative_at_year_end"], unit: ["EUR"] },
    periods: ["2025", "2026-08"], rows: [[0, 0, 0, 0, 0, 0, 0, 0, [10, null]]], series_count: 1, cell_count: 1,
  };
  const records = fundingRefreshRecords(fixture);
  assert.equal(records.length, 1, "an unpublished cell stays absent");
  assert.equal(records[0].key, "funding:cohesion:pbbz-hmfu:CZ:2021-2027:ERDF:payment:total_net_payments:cumulative_at_year_end:EUR:2025");
  assert.equal(records[0].source, "cohesion");
  for (const mutate of [(d) => { d.dictionaries.stage = ["commitment_total"]; }, (d) => { d.dictionaries.basis = ["mixed"]; }, (d) => { d.periods = ["2025", "Q3"]; }, (d) => { d.cell_count = 2; }]) {
    const invalid = structuredClone(fixture); mutate(invalid);
    assert.throws(() => fundingRefreshRecords(invalid));
  }
});
