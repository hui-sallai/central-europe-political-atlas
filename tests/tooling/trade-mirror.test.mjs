import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import test from "node:test";
import { checkFrozenFiles, firstTradeMirrorApproved, MIRROR_SYNC_FILE, tradeFirstMirror as t } from "../../docs/political-data/source-closure/ui-amendments.mjs";
import { DATA_REFRESH_FILE } from "../../docs/political-data/source-closure/data-refresh-amendments.mjs";
import { buildTradeAttribution } from "../../scripts/trade-structure-research/trade-attribution.mjs";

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

test("committed trade mirror equals the admitted store and the derived attribution", () => {
  const store = fs.readFileSync(t.source), manifest = fs.readFileSync(t.manifest);
  assert.equal(sha(store), t.sourceSha256);
  assert.equal(sha(manifest), t.manifestSha256);
  assert.equal(sha(fs.readFileSync(t.mirror)), t.sourceSha256);
  const attribution = buildTradeAttribution({ storeBytes: store, manifestBytes: manifest, storeSha256: t.sourceSha256, mirrorPath: t.mirror });
  assert.equal(sha(attribution), t.attributionSha256);
  assert.deepEqual(fs.readFileSync(t.attribution), attribution);
  const doc = JSON.parse(attribution);
  assert.deepEqual(doc.datasets, ["DS-059328", "DS-059341", "DS-059366"]);
  assert.equal(doc.extracts.length, 17);
  assert(doc.extracts.every((e) => e.retrieved_at.endsWith("Z") && e.url.startsWith("https://ec.europa.eu/eurostat/api/comext/")));
  assert.match(doc.disclosure.en, /Eurostat/);
  assert(!/raw\/|\/Users\//.test(attribution.toString()), "no local or archive paths in the public file");
});

test("the trade admission record keeps its own exporter approval and the current exporter is the latest approved one", () => {
  const pin = refreshes.find((r) => r.run_id === t.run).export_script_pin;
  assert.equal(pin.path, "scripts/export-research-data.mjs");
  assert.equal(pin.sha256, "986f0477ffac0ba21c91b8fceb9f72dbb2c0002150a09775f10cccbde98a1e59");
  // 2026-12-02: the FIGARO mirror approval pins a later exporter, which supersedes this one as the latest approved exporter.
  const pinned = refreshes.map((r, i) => [r, i]).filter(([r]) => r.status === "owner_approved" && r.export_script_pin);
  const latest = pinned.sort(([a, i], [b, j]) => a.approved_on.localeCompare(b.approved_on) || i - j).at(-1)[0].export_script_pin;
  assert.equal(sha(fs.readFileSync(latest.path)), latest.sha256);
  assert(refreshes.find((r) => r.run_id === "eurostat-fats-20261130").export_script_pin, "FATS keeps its own exporter approval");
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
    ["unlisted public trade file", { hashes: { ...hashes, "public/research-data/trade_product_extra.json": bad } }],
  ]) assert.equal(frozen(over).ok, false, label);
  assert.equal(firstTradeMirrorApproved(syncs, refreshes, t.sourceSha256, t.manifestSha256), true);
  assert.equal(firstTradeMirrorApproved(syncs, refreshes, bad, t.manifestSha256), false);
});
