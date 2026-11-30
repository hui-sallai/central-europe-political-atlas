#!/usr/bin/env node
// Candidate store builder for the inward FATS layer (owner brief 2026-11-30). STAGED: writes only the gitignored
// .tmp-fats/candidate/ directory. Admission into src/data/** is NOT authorized; docs/research-fats/admission_proposal.json
// describes the bounded scope and the exact hashes this builder reproduces offline from docs/research-fats/raw/.
//
// Scope (rule, not a hand selection): the four core variables (enterprises, persons employed, value added, turnover) for
// every acquired NACE code and control aggregate; persons employed and value added by single controlling economy; in the
// full partner tables (fats_ctrl, fats_g1b_08) the priority economies, the continental and EU aggregates, and every economy
// that reaches ≥ 1 % of the foreign-controlled total in at least one year for that country and variable; the EGI shares
// and the SBS totals used for the population check. The NACE Rev. 1.1 layer (2003–2007) stays staged only.
//
// Layout: columnar. `columns` names the fields; code columns hold an index into `dictionaries`. The stable observation id
// is `${query}:${geo}:${period}:${nace}:${indicator}:${c_ctrl ?? "NA"}` and is unique (checked).
//   node scripts/fats-research/build-fats-store.mjs          build .tmp-fats/candidate/fats_observations.json
//   node scripts/fats-research/build-fats-store.mjs --check  rebuild and compare with the hash in the admission proposal
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildRecords, GEOS, LAYERS, loadManifest, sha } from "./acquire-eurostat-fats.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const rel = (p) => path.join(root, p);
export const CANDIDATE = ".tmp-fats/candidate/fats_observations.json";
const PROPOSAL = "docs/research-fats/admission_proposal.json";
const check = process.argv.includes("--check");

const CORE = new Set(["ENT_NR", "EMP_NR", "AV_MEUR", "NETTUR_MEUR", "V11110", "V16110", "V12150", "V12110", "EMP_PC", "AV_PC", "EMP_PCH_PRE", "AV_PCH_PRE"]);
const BY_ECONOMY = new Set(["EMP_NR", "AV_MEUR", "V16110", "V12150"]);
const PRIORITY = new Set(["DE", "AT", "NL", "LU", "US", "CN_X_HK", "KR", "JP", "FR", "IT", "CH", "UK"]);
const DETAIL = { ctrl_detail: "WRL_REST", g1b08_detail: "WRL_X_REP" };
const CONTROLLING = new Set(["activ_controlling", "g1a08_controlling_a", "g1a08_controlling_b"]);

export function selectRecords(records) {
  const idx = new Map(records.map((r) => [r.id, r]));
  const large = new Set();
  for (const r of records) {
    if (!DETAIL[r.query_id] || r.control_group !== "single_economy" || !r.value) continue;
    const den = idx.get([r.query_id, r.geo, r.period, r.nace, r.indicator_code, DETAIL[r.query_id]].join(":"));
    if (den?.value && r.value / den.value >= 0.01) large.add(`${r.query_id}|${r.geo}|${r.indicator_code}|${r.c_ctrl}`);
  }
  return records.filter((r) => {
    if (r.layer === "ifats_pre2008" || !CORE.has(r.indicator_code)) return false;
    if (CONTROLLING.has(r.query_id)) return BY_ECONOMY.has(r.indicator_code);
    if (DETAIL[r.query_id]) {
      if (!BY_ECONOMY.has(r.indicator_code)) return false;
      return r.control_group !== "single_economy" || PRIORITY.has(r.c_ctrl) || large.has(`${r.query_id}|${r.geo}|${r.indicator_code}|${r.c_ctrl}`);
    }
    return true;
  });
}

export function buildCandidate(manifest, selectedQueries) {
  const records = selectRecords(buildRecords(manifest, selectedQueries));
  const cols = ["query_id", "geo", "period", "nace", "indicator_code", "c_ctrl", "value", "obs_flag", "status"];
  const coded = ["query_id", "geo", "period", "nace", "indicator_code", "c_ctrl", "obs_flag", "status"];
  const dict = Object.fromEntries(coded.map((c) => [c, [...new Set(records.map((r) => r[c] ?? null))].sort((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0))]));
  const pos = Object.fromEntries(coded.map((c) => [c, new Map(dict[c].map((v, i) => [v, i]))]));
  const rows = records.map((r) => cols.map((c) => (coded.includes(c) ? pos[c].get(r[c] ?? null) : r[c])));
  const queries = Object.fromEntries(Object.entries(manifest.queries).filter(([q]) => dict.query_id.includes(q)).map(([q, m]) => [q, { table: m.table, layer: m.layer, url: m.url, raw_sha256: m.sha256, retrieved_at: m.retrieved_at }]));
  const head = {
    schema_version: "atlas-fats-store-v1", data_type: "fats_descriptive", descriptive_only: true, status: "candidate_not_admitted",
    model_boundary: "Descriptive layer on foreign-controlled enterprises (inward FATS). Not a model input; separate from the admitted FDI store, observations.json and every history store.",
    concept_boundary: "Control = ultimate controlling institutional unit (UCI) holding more than half of the voting power, directly or indirectly. Not FDI (≥10 % of votes, immediate counterpart), not ownership by individuals, not project announcements.",
    layer_policy: "ifats_ebs (EBS Reg. 2019/2152, 2021+, total B-S_X_O_S94) and ifats_fats (Reg. 716/2007, 2008–2020, total B-N_S95_X_K) are separate layers with different populations; they are never joined into one series.",
    missing_value_policy: "Empty cells are absent. Flagged cells without a value (confidential 'C' and others) keep value null and the flag. Nothing is zero-filled, interpolated or derived as a residual.",
    share_policy: "Shares are computed only within one table, query, country, year, NACE code and additive variable; cross-country eligibility additionally requires no Eurostat flag 'd' and a population check against SBS within 2 % (docs/research-fats/methodological_framework.md).",
    attribution: "Source: Eurostat (fats_activ, fats_ctrl, fats_g1a_08, fats_g1b_08, egi_em1, egi_va1, sbs_ovw_act, sbs_na_sca_r2). Cite datasets by DOI and access date. Arrangement and labels are the Atlas's; Eurostat bears no responsibility for them.",
    id_rule: "id = query_id:geo:period:nace:indicator_code:(c_ctrl or NA)", countries: GEOS, layers: LAYERS, queries,
    columns: cols, dictionaries: dict, record_count: rows.length,
  };
  return `${JSON.stringify(head).replace(/}$/, "")},"rows":[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]}\n`;
}

function main() {
  const text = buildCandidate(loadManifest());
  const hash = sha(Buffer.from(text));
  const doc = JSON.parse(text);
  const ids = doc.rows.map((r) => doc.columns.map((c, i) => (doc.dictionaries[c] ? doc.dictionaries[c][r[i]] : r[i])));
  const idSet = new Set(ids.map((v) => [v[0], v[1], v[2], v[3], v[4], v[5] ?? "NA"].join(":")));
  if (idSet.size !== doc.rows.length) throw new Error("duplicate observation ids in the candidate store");
  if (check) {
    const proposal = JSON.parse(fs.readFileSync(rel(PROPOSAL), "utf8"));
    if (proposal.candidate_store.sha256 !== hash || proposal.candidate_store.record_count !== doc.record_count) {
      console.error(`candidate store ${hash} (${doc.record_count}) differs from the proposal ${proposal.candidate_store.sha256} (${proposal.candidate_store.record_count})`);
      process.exit(1);
    }
    console.log(JSON.stringify({ status: "pass", records: doc.record_count, sha256: hash }));
    return;
  }
  fs.mkdirSync(path.dirname(rel(CANDIDATE)), { recursive: true });
  fs.writeFileSync(rel(CANDIDATE), text);
  console.log(JSON.stringify({ path: CANDIDATE, records: doc.record_count, bytes: Buffer.byteLength(text), sha256: hash }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
