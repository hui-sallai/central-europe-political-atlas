# Comparative institutional development — Codex handoff (2026-12-03)

Status: **admitted** on 2026-12-03 (item A, "批准纳入制度发展记录"); **presentation approved in principle** on 2026-12-03
(item C, "批准展示"). The admitted files are `src/lib/institutions/development.json` (records) and
`src/lib/institutions/development_derived.json` (derived). The research record in this folder stays the source the
admitted copy must match. Codex implements section 3 inside the existing institutions surfaces, reading these files from
the bundle; no new dashboard and no public mirror (item B, "批准发布路径", approved 2026-12-03: the files ship with
the bundle only). Every new or changed UI file needs an exact-hash
`ui_governance_amendments` record approved by the owner before merge; merge and deployment need separate owner
instructions.

## 1. What exists

| File | Role |
|---|---|
| `institutional_development_records.json` (this folder) | Research record: 24 hand-authored records (HU 10, PL 14), 16 sources and 11 unresolved items |
| `src/lib/institutions/development.json` | Admitted copy (identical apart from `status` and `admission`) |
| `src/lib/institutions/development_derived.json` | Generated: `timelines`, `comparison`, `election_connections` and `coverage` |
| `scripts/institutions/build-institutional-development.mjs` | Validator and builder; `build-institutions.mjs [--check]` runs it after the election links |
| `tests/tooling/institutional-development.test.mjs` | Focused tests |

The builder reuses the admitted registry (`src/lib/institutions/countries/*.json`, 34 changes) and `election_links.json`
(68 elections) read-only. Registry changes appear in the timelines as `registry:<change_id>`.

## 2. Date semantics (show them; never collapse them)

- `adopted` → `promulgated` → `entry_into_force` → `first_implementation`. These are separate fields with separate labels.
- `attested_from`: used only when the entry-into-force date is unknown. Show it as "in the official text by <date>",
  never as "since <date>".
- `first_implementation.status`:
  - `verified`: a dated event in an official text;
  - `statutory_start_date`: the law names a start date, but no practice has been observed;
  - `derived_from_admitted_elections`: for example, Hungary's Act CCIII of 2011 is first applied at `el-hu-ogy-2014-04-06`, per its § 23(1);
  - `not_established` or `not_applicable`.
- Comparison cell states:
  - `in_force`;
  - `attested_in_force`;
  - `in_force_not_yet_applied`: Act CCIII on 2012-06-30;
  - `adopted_entry_date_unknown`;
  - `unknown_before_attestation`.
- `coverage: "no_record"` means **no dated change recorded**. It does not mean no rule existed. Show
  `constitution_in_force` and `last_admitted_election` beside it, and label them as the governing constitution and the
  stored rule last applied.

## 3. Interfaces to build

1. **Country timeline.** Use `timelines[slug]`, ordered by start date. Group rows by `dimension` and label them with
   `dimensions[dim].en/zh`.
   - Each row shows the four dates (empty ones read "not read"), the status badge, the provisions and the source links.
     Research rows take their sources from the records file; registry rows reuse the existing registry source rendering.
   - Draw the `in_force_to_exclusive` bars only for dated intervals.
2. **As-at-date comparison.** Use `comparison[]`, with 9 fixed dates. The layout is a country × dimension grid.
   - Each cell shows `latest_in_force` and a badge for `attested_in_force` / `in_force_not_yet_applied` /
     `adopted_entry_date_unknown`.
   - Allow a free date only if the UI calls the same `stateOn` logic. Port it verbatim; do not re-derive it.
3. **Election–period panel.** On each election page, use `election_connections[election_id]`. It lists
   `registry_changes_in_force` (existing), `research_in_force`, `research_attested_in_force` and `first_application_of`.
   Keep the existing `institutional_period_id` link.
4. **Unresolved evidence.** List `unresolved[]` per country beside the timeline, bilingual, with no softening.

## 4. Rules for the UI

- Never apply a current rule to an earlier date. Read values only from the derived file; do not recompute from the
  current registry fields.
- No scores, rankings, colour scales of "democratic quality", or causal wording.
- Polish 1990 date conflict (ELI lists entry into force 1990-10-01 against publication 1990-10-02): show the
  record's `entry_into_force_basis` text.
- Hungarian 1990 provisions are attested from 1990-08-24. They may have applied earlier; say so.

## 5. Coverage summary

| Country | Research records | Registry changes | Earliest dated | Unresolved |
|---|---|---|---|---|
| Hungary | 10 | 5 | 1989-10-30 | 3 |
| Poland | 14 | 1 | 1986-01-01 | 4 |
| Serbia | 0 | 2 | 2022-02-09 | 3 |
| Czechia, Slovakia, Germany, Romania, Slovenia, Austria, Croatia | 0 | 3, 3, 8, 3, 3, 1, 5 | from registry | listed in the 2026-11-16 handoff §L |

Most comparison cells read `no_record`: between 47 and 57 of the 70 cells at each date. The registry records changes,
not every rule, so the grid must make that visible rather than hide it.

## 6. Genuine limitations

- **Hungary:**
  - njt offers no text state of the Constitution before 2010, and it does not display the substantive provisions of Acts XVI and XL of 1990. The 1990 investiture, constructive no-confidence and indirect presidential election rules are therefore attested only from the 24 August 1990 consolidated text.
  - The 1990 and 1994 elections are not admitted.
  - Act CCIII figures come from the current text state.
- **Poland:**
  - the Council of State resolution fixing the 1989 seat designations was not read;
  - the amending acts to the 1993 and 2001 laws and the Senate electoral laws were not read;
  - elections before 2011 are not admitted;
  - Art. 239 of the 1997 Constitution was not read.
- **Serbia:**
  - no pre-2022 electoral law or the 1990 Constitution was reachable on a registered host without accepting terms or opening an unregistered archive host;
  - the latest amending act is listed but unread.
- **Other seven countries:** no new reading in this iteration (one pass, as the brief prioritises). The gaps in §L of `docs/institutional-data-handoff-2026-11-16.md` still stand.
- **Process:** five automated fetch() status checks were sent to njt.jog.gov.hu. They are disclosed in the proposal.
