import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import test from "node:test";
import { checkFrozenFiles, energyFundingFirstMirror as t, firstEnergyFundingMirrorApproved, MIRROR_SYNC_FILE } from "../../docs/political-data/source-closure/ui-amendments.mjs";
import { DATA_REFRESH_FILE } from "../../docs/political-data/source-closure/data-refresh-amendments.mjs";
import { buildEnergyFundingAttribution } from "../../scripts/energy-funding-research/energy-funding-attribution.mjs";

const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const syncs = JSON.parse(fs.readFileSync(MIRROR_SYNC_FILE, "utf8")).syncs;
const refreshes = JSON.parse(fs.readFileSync(DATA_REFRESH_FILE, "utf8")).refreshes;
const hashes = { ...t.sources, ...Object.fromEntries(Object.entries(t.mirrors).map(([m, s]) => [m, t.sources[s]])), [t.attribution]: t.attributionSha256 };
const frozen = (over = {}) => checkFrozenFiles({
  baselineFiles: {}, currentFiles: Object.keys(over.hashes ?? hashes), hashOf: (p) => (over.hashes ?? hashes)[p],
  amendments: [], mirrorSyncs: over.syncs ?? syncs.filter((r) => r.sync_id === t.sync),
  dataRefreshes: over.refreshes ?? refreshes.filter((r) => t.runs.includes(r.run_id)),
});

test("committed energy and funding mirrors equal the admitted stores and the derived attribution", () => {
  for (const [p, h] of Object.entries(t.sources)) assert.equal(sha(fs.readFileSync(p)), h, p);
  for (const [m, s] of Object.entries(t.mirrors)) assert.deepEqual(fs.readFileSync(m), fs.readFileSync(s), m);
  const part = (dir, name, mirror) => ({ storeBytes: fs.readFileSync(`${dir}/${name}_observations.json`), manifestBytes: fs.readFileSync(`${dir}/${name}_manifest.json`), mirrorPath: mirror });
  const attribution = buildEnergyFundingAttribution({
    energy: part("src/data/energy", "energy", "public/research-data/energy_observations.json"),
    funding: part("src/data/eu-funding", "eu_funding", "public/research-data/eu_funding_observations.json"),
  });
  assert.equal(sha(attribution), t.attributionSha256);
  assert.deepEqual(fs.readFileSync(t.attribution), attribution);
  const doc = JSON.parse(attribution);
  assert.deepEqual(doc.describes.map((d) => [d.file, d.cells, d.admitted_run]), [["energy_observations.json", 212849, "eurostat-energy-20261202"], ["eu_funding_observations.json", 16281, "eu-funding-20261202"]]);
  assert.equal(doc.extracts.length, 85);
  assert(doc.extracts.every((e) => e.url.startsWith("https://")));
  assert.match(doc.disclosure.en, /Eurostat/);
  assert.match(doc.funding_semantics.comparison_rule, /stage, basis, programme_period, unit and source/);
  assert(!/raw\/|\/Users\//.test(attribution.toString()), "no local or archive paths in the public file");
});

test("both admission records pin the current exporter, which is the latest approved one", () => {
  const pins = t.runs.map((run) => refreshes.find((r) => r.run_id === run).export_script_pin);
  assert.equal(pins[0].sha256, pins[1].sha256);
  assert.equal(sha(fs.readFileSync(pins[0].path)), pins[0].sha256);
  const pinned = refreshes.map((r, i) => [r, i]).filter(([r]) => r.status === "owner_approved" && r.export_script_pin);
  assert.equal(pinned.sort(([a, i], [b, j]) => a.approved_on.localeCompare(b.approved_on) || i - j).at(-1)[0].export_script_pin.sha256, pins[0].sha256);
  for (const run of ["eurostat-fats-20261130", "eurostat-comext-products-20261201", "eurostat-figaro-gvc-20261202"]) assert(refreshes.find((r) => r.run_id === run).export_script_pin, run + " keeps its own exporter approval");
});

test("the frozen-file rule admits exactly the approved trio and fails closed otherwise", () => {
  const ok = frozen();
  assert.deepEqual(ok.failures, []);
  assert.deepEqual(ok.amended.sort(), Object.keys(hashes).sort());
  const bad = "0".repeat(64);
  const record = syncs.find((r) => r.sync_id === t.sync);
  for (const [label, over] of [
    ["energy mirror drift", { hashes: { ...hashes, "public/research-data/energy_observations.json": bad } }],
    ["funding mirror drift", { hashes: { ...hashes, "public/research-data/eu_funding_observations.json": bad } }],
    ["attribution drift", { hashes: { ...hashes, [t.attribution]: bad } }],
    ["store drift", { hashes: { ...hashes, "src/data/energy/energy_observations.json": bad } }],
    ["manifest drift", { hashes: { ...hashes, "src/data/eu-funding/eu_funding_manifest.json": bad } }],
    ["no publication record", { syncs: [] }],
    ["one admission record missing", { refreshes: refreshes.filter((r) => r.run_id === t.runs[0]) }],
    ["extra file in record", { syncs: [{ ...record, files: [...record.files, { path: "public/research-data/x.json", sha256: bad }] }] }],
    ["record not approved", { syncs: [{ ...record, status: "proposed" }] }],
  ]) assert.equal(frozen(over).ok, false, label);
  assert.equal(firstEnergyFundingMirrorApproved(syncs, refreshes, t.sources), true);
  assert.equal(firstEnergyFundingMirrorApproved(syncs, refreshes, { ...t.sources, "src/data/energy/energy_manifest.json": bad }), false);
});
