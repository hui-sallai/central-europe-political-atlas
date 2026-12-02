import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import test from "node:test";
import { checkFrozenFiles, firstGvcMirrorApproved, MIRROR_SYNC_FILE, gvcFirstMirror as t } from "../../docs/political-data/source-closure/ui-amendments.mjs";
import { DATA_REFRESH_FILE } from "../../docs/political-data/source-closure/data-refresh-amendments.mjs";
import { buildGvcAttribution } from "../../scripts/gvc-research/gvc-attribution.mjs";

const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const syncs = JSON.parse(fs.readFileSync(MIRROR_SYNC_FILE, "utf8")).syncs;
const refreshes = JSON.parse(fs.readFileSync(DATA_REFRESH_FILE, "utf8")).refreshes;
const hashes = {
  [t.source]: t.sourceSha256, [t.manifest]: t.manifestSha256, [t.mirror]: t.sourceSha256, [t.attribution]: t.attributionSha256,
};
const frozen = (over = {}) => checkFrozenFiles({
  baselineFiles: {}, currentFiles: Object.keys(over.hashes ?? hashes), hashOf: (p) => (over.hashes ?? hashes)[p],
  amendments: [], mirrorSyncs: over.syncs ?? syncs.filter((r) => r.sync_id === t.sync),
  dataRefreshes: over.refreshes ?? refreshes.filter((r) => r.run_id === t.run),
});

test("committed GVC mirror equals the admitted store and the derived attribution", () => {
  const store = fs.readFileSync(t.source), manifest = fs.readFileSync(t.manifest);
  assert.equal(sha(store), t.sourceSha256);
  assert.equal(sha(manifest), t.manifestSha256);
  assert.equal(sha(fs.readFileSync(t.mirror)), t.sourceSha256);
  const attribution = buildGvcAttribution({ storeBytes: store, manifestBytes: manifest, storeSha256: t.sourceSha256, mirrorPath: t.mirror });
  assert.equal(sha(attribution), t.attributionSha256);
  assert.deepEqual(fs.readFileSync(t.attribution), attribution);
  const doc = JSON.parse(attribution);
  assert.deepEqual(Object.keys(doc.tables).sort(), ["naio_10_fgdf", "naio_10_fgdm", "naio_10_fgfoem", "naio_10_fggvcm", "naio_10_fgte", "naio_10_fgtex"]);
  assert.equal(doc.extracts.length, 55);
  assert.equal(doc.describes.cells, 535365);
  assert(doc.extracts.every((e) => e.retrieved_at.endsWith("Z") && e.url.startsWith("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/naio_10_fg")));
  assert.match(doc.disclosure.en, /Eurostat/);
  assert(!/raw\/|\/Users\//.test(attribution.toString()), "no local or archive paths in the public file");
});

test("the GVC admission record keeps its own exporter approval and the current exporter is the latest approved one", () => {
  const pin = refreshes.find((r) => r.run_id === t.run).export_script_pin;
  assert.equal(pin.path, "scripts/export-research-data.mjs");
  assert.equal(pin.sha256, "541aa3827b5aae4fb12dcd307252237ef51360101a105fba23bc1a153b8d2ef0");
  // 2026-12-03: the energy and EU-funding mirror approval pins a later exporter, which supersedes this one.
  const pinned = refreshes.map((r, i) => [r, i]).filter(([r]) => r.status === "owner_approved" && r.export_script_pin);
  const latest = pinned.sort(([a, i], [b, j]) => a.approved_on.localeCompare(b.approved_on) || i - j).at(-1)[0].export_script_pin;
  assert.equal(sha(fs.readFileSync(latest.path)), latest.sha256);
  for (const run of ["eurostat-fats-20261130", "eurostat-comext-products-20261201"]) assert(refreshes.find((r) => r.run_id === run).export_script_pin, run + " keeps its own exporter approval");
});

test("the frozen-file rule admits exactly the approved pair and fails closed otherwise", () => {
  const ok = frozen();
  assert.deepEqual(ok.failures, []);
  assert.deepEqual(ok.amended.sort(), Object.keys(hashes).sort());
  const bad = "0".repeat(64);
  const record = syncs.find((r) => r.sync_id === t.sync);
  for (const [label, over] of [
    ["mirror drift", { hashes: { ...hashes, [t.mirror]: bad } }],
    ["attribution drift", { hashes: { ...hashes, [t.attribution]: bad } }],
    ["store drift", { hashes: { ...hashes, [t.source]: bad, [t.mirror]: bad } }],
    ["manifest drift", { hashes: { ...hashes, [t.manifest]: bad } }],
    ["no publication record", { syncs: [] }],
    ["no admission record", { refreshes: [] }],
    ["extra file in record", { syncs: [{ ...record, files: [...record.files, { path: "public/research-data/x.json", sha256: bad }] }] }],
    ["record not approved", { syncs: [{ ...record, status: "proposed" }] }],
    ["unlisted public GVC file", { hashes: { ...hashes, "public/research-data/gvc_figaro_extra.json": bad } }],
  ]) assert.equal(frozen(over).ok, false, label);
  assert.equal(firstGvcMirrorApproved(syncs, refreshes, t.sourceSha256, t.manifestSha256), true);
  assert.equal(firstGvcMirrorApproved(syncs, refreshes, bad, t.manifestSha256), false);
});
