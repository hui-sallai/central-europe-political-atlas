// Comparative institutional development (owner brief 2026-12-03; admitted by owner approval 2026-12-03, item A). Validates
// the admitted records in src/lib/institutions/development.json (an exact copy of the research records in
// docs/research-institutional-development/ apart from status and admission) and derives, together with the admitted
// registry (src/lib/institutions) and its election links, the per-country timelines, the as-at-date comparison and the
// election–period connections. Offline only: it reads repository files and never fetches. It writes only
// src/lib/institutions/development_derived.json; build-institutions.mjs runs it after regenerating the election links.
// Usage: node scripts/institutions/build-institutional-development.mjs           (validate and write the derived file)
//        node scripts/institutions/build-institutional-development.mjs --check   (validate; fail if the derived file would change)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRegistry, storeContext, LINKS_PATH } from "./build-institutions.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
export const RESEARCH_PATH = "docs/research-institutional-development/institutional_development_records.json";
export const RECORDS_PATH = "src/lib/institutions/development.json";
export const DERIVED_PATH = "src/lib/institutions/development_derived.json";
export const COMPARISON_DATES = ["1990-06-30", "1993-12-31", "1996-12-31", "1999-12-31", "2004-05-01", "2008-12-31", "2012-06-30", "2018-12-31", "2026-12-01"];
// Registry change dimensions grouped under the brief's research dimensions; the registry's own value is kept alongside.
export const REGISTRY_DIMENSION = {
  constitutional_framework: "constitution", electoral_system: "electoral_system", head_of_state_selection: "presidency",
  executive: "executive_legislative", government_system: "executive_legislative", legislature_structure: "parliament",
  legislative_term: "parliament", legislative_process: "parliament", dissolution: "parliament", judiciary_and_assembly_powers: "judiciary",
};
const STATUSES = new Set(["verified", "partially_verified"]);
const IMPLEMENTATION = new Set(["verified", "not_established", "not_applicable", "statutory_start_date", "derived_from_admitted_elections"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HAN = /[㐀-鿿]/;

function bilingual(v, where, problems, optional = false) {
  if (v === null || v === undefined) { if (!optional) problems.push(`${where}: missing bilingual text`); return; }
  if (typeof v.en !== "string" || !v.en.trim() || HAN.test(v.en)) problems.push(`${where}: invalid English text`);
  if (typeof v.zh !== "string" || !HAN.test(v.zh)) problems.push(`${where}: invalid Chinese text`);
}
const dateOrNull = (v, where, problems) => { if (v !== null && !DATE.test(v ?? "")) problems.push(`${where}: invalid date ${v}`); };

// Returns a list of problems; an empty list means the research records pass.
export function validateResearch(doc, { countries, meta }, knownHosts) {
  const problems = [];
  if (doc.schema_version !== "institutional-development-v1") problems.push("schema_version");
  if (doc.status !== "admitted" || doc.admission?.approved_on !== "2026-12-03") problems.push("status must be admitted with the 2026-12-03 approval");
  const dims = new Set(Object.keys(doc.dimensions));
  for (const [d, label] of Object.entries(doc.dimensions)) bilingual(label, `dimensions.${d}`, problems);
  for (const d of Object.values(REGISTRY_DIMENSION)) if (!dims.has(d)) problems.push(`registry dimension ${d} has no label`);
  const registryIds = new Set(Object.values(countries).flatMap((c) => [...c.changes.map((x) => x.change_id), ...c.sources.map((x) => x.source_id)]));
  const sources = new Map();
  for (const s of doc.sources) {
    if (sources.has(s.source_id) || registryIds.has(s.source_id)) problems.push(`duplicate source ${s.source_id}`);
    sources.set(s.source_id, s);
    for (const u of [s.url, s.text_url].filter(Boolean)) {
      let url; try { url = new URL(u); } catch { problems.push(`source ${s.source_id}: invalid url`); continue; }
      if (url.protocol !== "https:") problems.push(`source ${s.source_id}: not https`);
      if (!knownHosts(url.hostname)) problems.push(`source ${s.source_id}: host ${url.hostname} is not registered`);
    }
    if (!meta.countries.includes(s.country)) problems.push(`source ${s.source_id}: unknown country`);
    if (!s.publisher || !s.title || !s.kind || !s.language || !s.version) problems.push(`source ${s.source_id}: incomplete`);
    if (!DATE.test(s.retrieved_on ?? "") || s.access !== "browser_reading" || s.retrieval_sha256 !== null) problems.push(`source ${s.source_id}: retrieval fields`);
  }
  const ids = new Set();
  for (const r of doc.records) {
    const at = (p) => `${r.record_id}: ${p}`;
    if (ids.has(r.record_id) || registryIds.has(r.record_id)) problems.push(at("duplicate id")); ids.add(r.record_id);
    if (!meta.countries.includes(r.country)) problems.push(at("unknown country"));
    if (!r.record_id.startsWith(countries[r.country]?.iso2.toLowerCase() + "-dev-")) problems.push(at("id prefix"));
    if (!dims.has(r.dimension)) problems.push(at(`unknown dimension ${r.dimension}`));
    bilingual(r.title, at("title"), problems); bilingual(r.rule, at("rule"), problems); bilingual(r.note, at("note"), problems, true);
    if (!r.act || !r.provisions || !r.entry_into_force_basis) problems.push(at("act, provisions and entry_into_force_basis are required"));
    for (const k of ["adopted", "promulgated", "entry_into_force", "attested_from", "in_force_to_exclusive"]) dateOrNull(r[k], at(k), problems);
    const order = [r.adopted, r.promulgated, r.entry_into_force].filter(Boolean);
    if (order.some((d, i) => i && d < order[i - 1])) problems.push(at("adopted ≤ promulgated ≤ entry_into_force violated"));
    if (r.entry_into_force && r.attested_from) problems.push(at("attested_from is only for records without an entry-into-force date"));
    const start = r.entry_into_force ?? r.attested_from;
    if (start && r.in_force_to_exclusive && r.in_force_to_exclusive <= start) problems.push(at("in_force_to_exclusive must follow the start"));
    if (r.in_force_to_exclusive && !r.ended_by?.act) problems.push(at("an end date needs ended_by"));
    if (!STATUSES.has(r.status)) problems.push(at(`status ${r.status}`));
    if (!r.entry_into_force && r.status === "verified") problems.push(at("a record without an entry-into-force date cannot be verified"));
    const fi = r.first_implementation;
    if (!fi || !IMPLEMENTATION.has(fi.status)) problems.push(at("first_implementation.status"));
    else {
      dateOrNull(fi.date, at("first_implementation.date"), problems);
      if (["verified", "statutory_start_date"].includes(fi.status) && (!fi.date || !fi.event)) problems.push(at("first_implementation needs a date and an event"));
      if (fi.status === "verified" && !(fi.evidence_source_ids ?? []).length) problems.push(at("verified implementation needs evidence_source_ids"));
      if (fi.status === "derived_from_admitted_elections" && fi.rule !== "first_general_election_after_entry") problems.push(at("unknown implementation rule"));
      if (fi.date && start && fi.date < start) problems.push(at("implementation precedes entry into force"));
      bilingual(fi.event, at("first_implementation.event"), problems, true); bilingual(fi.note, at("first_implementation.note"), problems, true);
    }
    for (const id of [...r.source_ids, ...(fi?.evidence_source_ids ?? [])]) {
      if (!sources.has(id)) problems.push(at(`unknown source ${id}`));
      else if (sources.get(id).country !== r.country) problems.push(at(`source ${id} belongs to another country`));
    }
    if (!r.source_ids.length) problems.push(at("no source"));
    if (r.registry_change_id !== null && !registryIds.has(r.registry_change_id)) problems.push(at("unknown registry_change_id"));
  }
  const uids = new Set();
  for (const u of doc.unresolved) {
    if (uids.has(u.unresolved_id)) problems.push(`duplicate unresolved ${u.unresolved_id}`); uids.add(u.unresolved_id);
    if (u.country !== null && !meta.countries.includes(u.country)) problems.push(`${u.unresolved_id}: unknown country`);
    if (!dims.has(u.dimension)) problems.push(`${u.unresolved_id}: unknown dimension`);
    bilingual(u.question, `${u.unresolved_id}.question`, problems); bilingual(u.reason, `${u.unresolved_id}.reason`, problems); bilingual(u.next_step, `${u.unresolved_id}.next_step`, problems, true);
  }
  return problems;
}

// One shape for research records and admitted registry changes. Registry changes use only their recorded effective date
// as entry into force; when that is missing, the adoption or promulgation date orders the timeline but never puts the
// change in force.
export function unifiedRecords(doc, { countries, meta }) {
  const out = doc.records.map((r) => ({
    id: r.record_id, origin: "research", country: r.country, dimension: r.dimension, registry_dimension: null, title: r.title,
    adopted: r.adopted, promulgated: r.promulgated, entry_into_force: r.entry_into_force, attested_from: r.attested_from,
    in_force_to_exclusive: r.in_force_to_exclusive, status: r.status, first_implementation: r.first_implementation,
  }));
  for (const slug of meta.countries) for (const ch of countries[slug].changes) {
    out.push({
      id: `registry:${ch.change_id}`, origin: "registry", country: slug, dimension: REGISTRY_DIMENSION[ch.dimension] ?? null, registry_dimension: ch.dimension,
      title: ch.title, adopted: ch.adopted ?? null, promulgated: ch.promulgated ?? null, entry_into_force: ch.effective ?? null, attested_from: null,
      in_force_to_exclusive: ch.repealed_effective ?? null, status: ch.status, first_implementation: null,
    });
  }
  return out;
}

const sortKey = (r) => r.entry_into_force ?? r.attested_from ?? r.promulgated ?? r.adopted ?? "9999";
// The registry constitution covering a date. Stricter than the election-link helper: a current constitution whose
// in-force date was not read counts only from its adoption date, and a date before any recorded constitution yields null.
export function constitutionAt(c, date) {
  const con = c.constitution, start = con.in_force ?? con.adopted ?? null;
  if (start && start <= date) return { id: con.id, basis: con.in_force ? "in_force" : "adopted_in_force_date_unknown" };
  // A previous constitution with no recorded start (e.g. Hungary's 1949 Constitution as amended from 1989) covers dates
  // before its recorded end, labelled as such.
  const prev = (c.previous_constitutions ?? []).find((pc) => pc.in_force_to_exclusive > date && (!pc.in_force || pc.in_force <= date));
  return prev ? { id: prev.id, basis: prev.in_force ? "in_force" : "previous_constitution_start_not_recorded" } : null;
}

// applies_from: set only for records whose own text defers application to a later event (resolved from admitted
// elections); between entry into force and that event the record is in force but not yet applied.
export function stateOn(r, date) {
  if (r.in_force_to_exclusive && r.in_force_to_exclusive <= date) return "ended";
  if (r.entry_into_force && r.entry_into_force <= date && r.applies_from !== undefined && (r.applies_from === null || date < r.applies_from)) return "in_force_not_yet_applied";
  if (r.entry_into_force) return r.entry_into_force <= date ? "in_force" : "not_yet";
  if (r.attested_from) return r.attested_from <= date ? "attested_in_force" : "unknown_before_attestation";
  const legal = r.promulgated ?? r.adopted;
  return legal && legal <= date ? "adopted_entry_date_unknown" : "not_yet";
}

export function derive(doc, registry, links) {
  const { meta } = registry;
  const dims = Object.keys(doc.dimensions);
  const elections = [...links.elections].sort((a, b) => a.date.localeCompare(b.date) || a.election_id.localeCompare(b.election_id));
  const resolveImplementation = (r) => {
    if (r.first_implementation?.status !== "derived_from_admitted_elections") return r.first_implementation;
    const first = elections.find((e) => e.country === r.country && e.date >= r.entry_into_force);
    return { ...r.first_implementation, date: first?.date ?? null, election_id: first?.election_id ?? null, resolved: Boolean(first) };
  };
  const all = unifiedRecords(doc, registry).map((r) => (r.first_implementation?.status === "derived_from_admitted_elections" ? { ...r, applies_from: resolveImplementation(r).date } : r));
  const timelines = Object.fromEntries(meta.countries.map((slug) => [slug, all.filter((r) => r.country === slug).sort((a, b) => sortKey(a).localeCompare(sortKey(b)) || a.id.localeCompare(b.id)).map((r) => ({
    id: r.id, origin: r.origin, dimension: r.dimension, registry_dimension: r.registry_dimension, title: r.title,
    adopted: r.adopted, promulgated: r.promulgated, entry_into_force: r.entry_into_force, attested_from: r.attested_from,
    in_force_to_exclusive: r.in_force_to_exclusive, status: r.status, first_implementation: r.origin === "research" ? resolveImplementation(r) : null,
  }))]));
  // The stored election-specific rule of the latest admitted election on or before a date: an observed rule, not a statute.
  const lastElection = (slug, date) => {
    const e = elections.filter((x) => x.country === slug && x.date <= date).at(-1);
    return e ? { election_id: e.election_id, date: e.date, electoral_system_id: e.electoral_system_id } : null;
  };
  const comparison = COMPARISON_DATES.map((date) => ({
    date,
    countries: Object.fromEntries(meta.countries.map((slug) => [slug, { constitution_in_force: constitutionAt(registry.countries[slug], date), last_admitted_election: lastElection(slug, date), dimensions: Object.fromEntries(dims.map((d) => {
      const states = all.filter((r) => r.country === slug && r.dimension === d).map((r) => ({ id: r.id, state: stateOn(r, date), start: sortKey(r) }));
      const live = states.filter((s) => s.state === "in_force" || s.state === "attested_in_force").sort((a, b) => a.start.localeCompare(b.start));
      return [d, {
        latest_in_force: live.at(-1)?.id ?? null,
        in_force: states.filter((s) => s.state === "in_force").map((s) => s.id),
        attested_in_force: states.filter((s) => s.state === "attested_in_force").map((s) => s.id),
        adopted_entry_date_unknown: states.filter((s) => s.state === "adopted_entry_date_unknown").map((s) => s.id),
        unknown_before_attestation: states.filter((s) => s.state === "unknown_before_attestation").map((s) => s.id),
        in_force_not_yet_applied: states.filter((s) => s.state === "in_force_not_yet_applied").map((s) => s.id),
        coverage: live.length ? "dated_record" : states.some((s) => s.state !== "ended" && s.state !== "not_yet") ? "undated_or_unapplied_record_only" : "no_record",
      }];
    })) }])),
  }));
  const electionConnections = elections.map((e) => {
    const research = all.filter((r) => r.origin === "research" && r.country === e.country);
    const byState = (st) => research.filter((r) => stateOn(r, e.date) === st).map((r) => r.id);
    return {
      election_id: e.election_id, country: e.country, date: e.date, institutional_period_id: e.institutional_period_id,
      registry_changes_in_force: e.changes_in_force, research_in_force: byState("in_force"), research_attested_in_force: byState("attested_in_force"),
      research_adopted_entry_date_unknown: byState("adopted_entry_date_unknown"), research_in_force_not_yet_applied: byState("in_force_not_yet_applied"),
      first_application_of: research.filter((r) => resolveImplementation(r)?.election_id === e.election_id).map((r) => r.id),
    };
  });
  const coverage = Object.fromEntries(meta.countries.map((slug) => {
    const mine = all.filter((r) => r.country === slug);
    const dated = mine.map((r) => r.entry_into_force ?? r.attested_from).filter(Boolean).sort();
    return [slug, {
      research_records: mine.filter((r) => r.origin === "research").length, registry_changes: mine.filter((r) => r.origin === "registry").length,
      records_by_dimension: Object.fromEntries(dims.map((d) => [d, mine.filter((r) => r.dimension === d).length])),
      earliest_dated: dated[0] ?? null, undated: mine.filter((r) => !r.entry_into_force && !r.attested_from).map((r) => r.id),
      admitted_elections: elections.filter((e) => e.country === slug).length,
      unresolved: doc.unresolved.filter((u) => u.country === slug).map((u) => u.unresolved_id),
    }];
  }));
  return {
    schema_version: "institutional-development-derived-v1",
    generated_from: [RECORDS_PATH, "src/lib/institutions/countries/*.json", LINKS_PATH],
    status: doc.status,
    no_record_note: "'no_record' means no dated change in this dimension is recorded, not that no rule existed: constitution_in_force names the registry constitution in force on the date (its comparison fields describe its current text only), and last_admitted_election names the stored election-specific rule last applied.",
    rule: "A record is in force on a date only from its documented entry-into-force date (or, when that is unknown, from the earliest dated official text attesting it) until its documented end. A change known only by its adoption or promulgation date is reported as adopted with an unknown entry date and is never treated as in force. Current rules are never applied to earlier dates.",
    comparison_dates: COMPARISON_DATES, dimensions: doc.dimensions, timelines, comparison, election_connections: electionConnections, coverage,
  };
}

export function build() {
  const registry = loadRegistry();
  const doc = read(RECORDS_PATH);
  const problems = validateResearch(doc, registry, storeContext().knownHosts);
  // The admitted copy must equal the research record except for status and admission.
  const { status: _s, admission: _a, ...admitted } = doc;
  const { status: _rs, ...research } = read(RESEARCH_PATH);
  if (JSON.stringify(admitted) !== JSON.stringify(research)) problems.push(`${RECORDS_PATH} differs from ${RESEARCH_PATH} beyond status and admission`);
  return { problems, derived: problems.length ? null : derive(doc, registry, read(LINKS_PATH)) };
}

// Returns an exit code; check=true only compares.
export function runDevelopment(check) {
  const { problems, derived } = build();
  if (problems.length) { console.error(problems.join("\n")); return 1; }
  const text = JSON.stringify(derived, null, 1) + "\n";
  const target = path.join(root, DERIVED_PATH);
  if (check) {
    const current = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;
    if (current !== text) { console.error(`${DERIVED_PATH} is stale; run node scripts/institutions/build-institutions.mjs`); return 1; }
    console.log("institutional development: records valid, derived file current");
  } else {
    fs.writeFileSync(target, text);
    console.log(`wrote ${DERIVED_PATH}`);
  }
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(runDevelopment(process.argv.includes("--check")));
