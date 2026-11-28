#!/usr/bin/env node
// Validates the staged event reviews (docs/research-themes/staged/event_reviews_2026-11-28.json) with the EXISTING
// thematic builder, in memory: the staged records are appended to event_mappings.json through build(overrides), so every
// rule of the published layer (verified events, A–E, reason codes, limitation library, observations behind A–C rows,
// pending indicators = E, strongest-row classification) applies unchanged. Writes nothing to src/.
//   node scripts/research-themes/validate-staged-reviews.mjs           → validate, print counts
//   node scripts/research-themes/validate-staged-reviews.mjs --report  → also write docs/research-themes/staged/event_reviews_2026-11-28.csv
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build-research-themes.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const STAGED = 'docs/research-themes/staged/event_reviews_2026-11-28.json';
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const staged = read(STAGED);
const errors = [];
const mappings = read('src/lib/research-themes/event_mappings.json');
const events = read('public/research-data/events.json').records;

const THEMATIC = ['energy', 'industrial_policy', 'FDI', 'China', 'EU_funds'];
// After the owner-approved merge (2026-11-28) the staged records are in event_mappings.json; compare against the rest.
const stagedIds = new Set(staged.records.map((r) => r.event_id));
const strip = (r) => { const m = { ...r }; delete m.review; return m; };
for (const m of mappings.records.filter((x) => stagedIds.has(x.event_id))) {
  const s = staged.records.find((r) => r.event_id === m.event_id);
  if (JSON.stringify(Object.entries(strip(s)).sort()) !== JSON.stringify(Object.entries(m).sort())) errors.push(`${m.event_id}: merged record differs from the staged review`);
}
const base = mappings.records.filter((m) => !stagedIds.has(m.event_id));
const reviewed = new Set(base.map((m) => m.event_id));
const expected = events.filter((e) => e.data_status === 'verified' && THEMATIC.includes(e.event_type) && !reviewed.has(e.event_id)).map((e) => e.event_id).sort();
const got = staged.records.map((r) => r.event_id).sort();
if (JSON.stringify(expected) !== JSON.stringify(got)) errors.push(`staged set differs from the unreviewed thematic events: missing ${expected.filter((x) => !got.includes(x)).join(', ') || '—'}; extra ${got.filter((x) => !expected.includes(x)).join(', ') || '—'}`);
for (const r of staged.records) {
  for (const k of ['context', 'mechanism', 'horizon', 'alternatives']) if (!r.review?.[k]) errors.push(`${r.event_id}: review.${k} missing`);
  for (const phrase of ['led to', 'resulted in', 'boosted', 'drove up', 'thanks to', 'impact of the plant', 'caused by the']) if (JSON.stringify(r).includes(phrase)) errors.push(`${r.event_id}: causal phrase "${phrase}"`);
}
const merged = { ...mappings, records: [...base, ...staged.records.map(strip)] };
const result = build({ 'event_mappings.json': merged });
errors.push(...result.errors);

const byId = new Map(result.index.mappings.map((m) => [m.event_id, m]));
const rows = staged.records.map((r) => {
  const m = byId.get(r.event_id);
  const ev = events.find((e) => e.event_id === r.event_id);
  const ind = m?.indicators ?? [];
  return { event_id: r.event_id, date: ev.date, country: ev.country_slug, event_type: ev.event_type, source_name: ev.source_name, source_url: ev.source_url, classification: r.classification, reason_code: r.reason_code ?? '',
    evidence_status: r.evidence_status, indicator_rows: ind.map((x) => `${x.indicator_id}:${x.relationship}`).join(' '),
    coverage: ind.flatMap((x) => x.layers.map((l) => `${x.indicator_id}/${l.layer}:${l.coverage ? `${l.coverage.first}–${l.coverage.last}` : 'none'};after=${l.observations_after_event}`)).join(' '),
    mechanism: r.review.mechanism, horizon: r.review.horizon, alternatives: r.review.alternatives, summary_en: r.summary.en };
});
const count = (k) => rows.reduce((a, r) => ((a[r[k]] = (a[r[k]] ?? 0) + 1), a), {});
const out = { status: errors.length ? 'fail' : 'pass', staged: rows.length, by_classification: count('classification'), by_reason: count('reason_code'),
  after_merge: { mapped_events: result.index.stats.mapped_events, indicator_rows: result.index.stats.indicator_rows, remaining_unreviewed: events.length - result.index.stats.mapped_events }, errors };
if (process.argv.includes('--report') && !errors.length) {
  const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const cols = Object.keys(rows[0]);
  fs.writeFileSync(path.join(root, STAGED.replace(/\.json$/, '.csv')), [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n') + '\n');
}
console.log(JSON.stringify(out, null, 1));
if (errors.length) process.exit(1);
