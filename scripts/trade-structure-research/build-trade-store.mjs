#!/usr/bin/env node
// Bounded candidate store for the product-trade layer (owner brief 2026-12-01). STAGED: writes only the gitignored
// .tmp-trade/candidate/. Admission into src/data/** is NOT authorized; docs/research-trade-structure/admission_proposal.json
// records the scope rule and the exact hash this builder reproduces offline from the archived raw responses.
//
// Scope rule (VALUE_EUR unless stated):
//   hs2_bilateral_*     partners WORLD, INT_EU27_2020, EXT_EU27_2020: every HS chapter and TOTAL;
//                       country partners: TOTAL and the focus chapters 27 30 39 40 72 84 85 87 90 94
//   strategic_*         partners WORLD, INT_EU27_2020, EXT_EU27_2020, DE, CN, US, KR, JP; QUANTITY_KG only with partner WORLD
//   hs2_eu27_reference  every row (EU27-reference denominators)
//   cpa_structure       partners WORLD, INT_EU27_2020, EXT_EU27_2020: every code; DE, CN, US: two-digit divisions and TOTAL
//   bec4_enduse         every row
// The full acquisition (.tmp-trade/trade_staged_observations.json) stays staged for research.
//   node scripts/trade-structure-research/build-trade-store.mjs [--check]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildRows, loadManifest, rowId, sha, storeText } from "./acquire-comext-trade.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const rel = (p) => path.join(root, p);
export const CANDIDATE = ".tmp-trade/candidate/trade_product_observations.json";
const PROPOSAL = "docs/research-trade-structure/admission_proposal.json";
const check = process.argv.includes("--check");

const AGG = new Set(["WORLD", "INT_EU27_2020", "EXT_EU27_2020"]);
export const FOCUS = new Set(["TOTAL", "27", "30", "39", "40", "72", "84", "85", "87", "90", "94"]);
const STRAT_PARTNERS = new Set([...AGG, "DE", "CN", "US", "KR", "JP"]);

export function selectRows(rows) {
  return rows.filter(([q, , partner, product, , indicator]) => {
    if (q.startsWith("hs2_bilateral_")) return AGG.has(partner) || FOCUS.has(product);
    if (q.startsWith("strategic_")) return indicator === "VALUE_EUR" ? STRAT_PARTNERS.has(partner) : partner === "WORLD";
    if (q === "cpa_structure") return AGG.has(partner) || /^(\d\d|TOTAL)$/.test(product);
    return ["hs2_eu27_reference", "bec4_enduse"].includes(q);
  });
}

function main() {
  const manifest = loadManifest();
  const rows = selectRows(buildRows(manifest));
  const ids = new Set(rows.map(rowId));
  if (ids.size !== rows.length) throw new Error("duplicate observation ids in the candidate");
  const text = storeText(manifest, rows).replace('"status":"staged_not_admitted"', '"status":"candidate_not_admitted"');
  const hash = sha(Buffer.from(text));
  if (check) {
    const p = JSON.parse(fs.readFileSync(rel(PROPOSAL), "utf8"));
    if (p.candidate_store.sha256 !== hash || p.candidate_store.record_count !== rows.length) {
      console.error(`candidate ${hash} (${rows.length}) differs from the proposal ${p.candidate_store.sha256} (${p.candidate_store.record_count})`);
      process.exit(1);
    }
    console.log(JSON.stringify({ status: "pass", records: rows.length, sha256: hash }));
    return;
  }
  fs.mkdirSync(path.dirname(rel(CANDIDATE)), { recursive: true });
  fs.writeFileSync(rel(CANDIDATE), text);
  console.log(JSON.stringify({ path: CANDIDATE, records: rows.length, bytes: Buffer.byteLength(text), sha256: hash }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
