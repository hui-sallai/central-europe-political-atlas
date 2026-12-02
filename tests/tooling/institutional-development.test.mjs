// Comparative institutional development (2026-12-03, admitted the same day as item A): record validation, date
// semantics, no retroactive application, election–period connections, a current derived file and an admitted copy that
// matches the research record.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadRegistry, storeContext } from "../../scripts/institutions/build-institutions.mjs";
import { validateResearch, derive, stateOn, constitutionAt, RECORDS_PATH, RESEARCH_PATH, DERIVED_PATH, REGISTRY_DIMENSION } from "../../scripts/institutions/build-institutional-development.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const registry = loadRegistry();
const { knownHosts } = storeContext();
const doc = read(RECORDS_PATH);
const derived = read(DERIVED_PATH);
const record = (id) => doc.records.find((r) => r.record_id === id);

test("research records pass the validator and the derived file is current", () => {
  assert.deepEqual(validateResearch(doc, registry, knownHosts), []);
  const run = spawnSync(process.execPath, ["scripts/institutions/build-institutions.mjs", "--check"], { cwd: root, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(derived, JSON.parse(JSON.stringify(derive(doc, registry, read("src/lib/institutions/election_links.json")))));
});

test("validator rejects wrong date order, unregistered hosts, unverifiable claims and retroactive attestation", () => {
  const cases = [
    (d) => { d.records[0].promulgated = "1989-10-01"; },
    (d) => { d.sources[0].url = "https://arhiva.rik.parlament.gov.rs/x"; },
    (d) => { const r = d.records.find((x) => x.attested_from); r.status = "verified"; },
    (d) => { const r = d.records.find((x) => x.entry_into_force); r.attested_from = "1990-01-01"; },
    (d) => { d.records[0].first_implementation = { status: "verified", date: "1989-12-01", event: { en: "x", zh: "某" }, note: null }; },
    (d) => { d.records[0].in_force_to_exclusive = "1989-01-01"; },
    (d) => { d.records[0].dimension = "democracy_score"; },
    (d) => { d.status = "research_candidate_not_admitted"; },
  ];
  for (const mutate of cases) {
    const copy = structuredClone(doc); mutate(copy);
    assert.notDeepEqual(validateResearch(copy, registry, knownHosts), [], mutate.toString());
  }
});

test("dates keep adoption, entry into force and implementation apart", () => {
  const pres = record("pl-dev-president-assembly-1989");
  assert.equal(pres.adopted, "1989-04-07"); assert.equal(pres.promulgated, "1989-04-08"); assert.equal(pres.entry_into_force, "1989-04-08");
  assert.equal(pres.first_implementation.date, "1989-07-19");
  assert.equal(record("pl-dev-small-constitution-framework-1992").entry_into_force, "1992-12-08", "14 days after publication on 1992-11-23");
  const cap = record("hu-dev-seat-cap-2010");
  assert.equal(cap.entry_into_force, null); assert.equal(stateOn(cap, "2011-06-30"), "not_yet", "adopted without an entry date is never in force");
  const hu2011 = derived.timelines.hungary.find((t) => t.id === "hu-dev-electoral-act-2011");
  assert.equal(hu2011.entry_into_force, "2012-01-01");
  assert.equal(hu2011.first_implementation.election_id, "el-hu-ogy-2014-04-06");
  const mid = derived.comparison.find((c) => c.date === "2012-06-30").countries.hungary.dimensions.electoral_system;
  assert.deepEqual(mid.in_force_not_yet_applied, ["hu-dev-electoral-act-2011"]);
  assert.equal(mid.latest_in_force, null);
});

test("no rule is applied before its documented start or after its documented end", () => {
  const all = Object.values(derived.timelines).flat();
  const byId = new Map(all.map((t) => [t.id, t]));
  for (const c of derived.comparison) for (const country of Object.values(c.countries)) {
    for (const cell of Object.values(country.dimensions)) for (const id of [...cell.in_force, ...cell.attested_in_force]) {
      const t = byId.get(id);
      assert.ok((t.entry_into_force ?? t.attested_from) <= c.date, `${id} at ${c.date}`);
      assert.ok(!t.in_force_to_exclusive || c.date < t.in_force_to_exclusive, `${id} ended before ${c.date}`);
    }
    if (country.last_admitted_election) assert.ok(country.last_admitted_election.date <= c.date);
  }
  assert.equal(constitutionAt(registry.countries.serbia, "1996-12-31"), null, "the 2006 Serbian constitution is not applied to 1996");
  assert.equal(derived.comparison[0].countries.poland.constitution_in_force, null, "no registry constitution is recorded for Poland before 1997");
  assert.equal(derived.comparison.find((c) => c.date === "1996-12-31").countries.poland.dimensions.presidency.latest_in_force, "pl-dev-small-constitution-president-1992");
});

test("election connections cover every admitted election and list only records in force on polling day", () => {
  const links = read("src/lib/institutions/election_links.json");
  assert.equal(derived.election_connections.length, links.elections.length);
  const hu1998 = derived.election_connections.find((e) => e.election_id === "el-hu-ogy-1998-05-10");
  assert.ok(hu1998.research_attested_in_force.includes("hu-dev-constructive-no-confidence-1990"));
  assert.ok(!hu1998.research_in_force.includes("hu-dev-electoral-act-2011"));
  assert.deepEqual(derived.election_connections.find((e) => e.election_id === "el-hu-ogy-2014-04-06").first_application_of, ["hu-dev-electoral-act-2011"]);
});

test("coverage, scope and governance: ten countries, registry reused, unresolved evidence explicit", () => {
  assert.deepEqual(Object.keys(derived.coverage), registry.meta.countries);
  for (const slug of registry.meta.countries) assert.equal(derived.coverage[slug].registry_changes, registry.countries[slug].changes.length);
  for (const ch of Object.values(registry.countries).flatMap((c) => c.changes)) assert.ok(REGISTRY_DIMENSION[ch.dimension], ch.dimension);
  assert.ok(doc.unresolved.some((u) => u.country === "serbia" && u.dimension === "electoral_system"));
  assert.deepEqual([RECORDS_PATH, DERIVED_PATH], ["src/lib/institutions/development.json", "src/lib/institutions/development_derived.json"]);
  const { status, admission, ...admitted } = doc;
  const { status: researchStatus, ...research } = read(RESEARCH_PATH);
  assert.equal(status, "admitted"); assert.equal(researchStatus, "research_candidate_not_admitted");
  assert.match(admission.approval, /批准纳入制度发展记录/);
  assert.deepEqual(admitted, research, "the admitted copy equals the research record apart from status and admission");
  const text = JSON.stringify(doc.records).toLowerCase(); // the scope note itself names the exclusions
  for (const banned of ["democracy score", "polity", "v-dem", "caused", "because of the reform"]) assert.ok(!text.includes(banned), banned);
});
