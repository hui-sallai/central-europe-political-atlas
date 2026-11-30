# Eurostat inward FATS first-ingestion review

The proposed transaction adds 15 files. Thirteen retain the original source responses used by the bounded store, one contains the immutable compact observations, and one provides the dataset and variable metadata. The existing refresh ledger receives one linked entry when the owner approves and the transaction runs. The exact additions, hashes, current ledger digest and proposed register fields are in [the admission plan](canonical-admission-plan.json).

## Contents and use

The candidate retains its original status field and all its original values and identifiers. It has 269,447 query-specific records, including 233,362 numerical records. Its SHA-256 digest is `3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a`. The admission decision is established by the approved register and the chained ledger receipt. The enriched [source manifest](proposed-fats-manifest.json) includes the original titles, codes, labels, DOI links, UTC retrieval timestamps, release dates, reporting populations, observation flags and per-query hashes. The dataset date and date of access have separate fields. Each query retains its own exact source vintage.

Owner review covers two differences from the prose of the original proposal. The immutable candidate includes 266 official EGI year-on-year percentage-change rows and 1,124 historical SBS rows without corresponding exact FATS WORLD cells. These rows have no role as foreign-control share observations. 880 of the unmatched rows are historical Serbian SBS records. Serbia's FATS history starts in 2021. No NACE Rev. 1.1 rows or source archives are in this first-ingestion write-set. The eight tables represented in the normalized store draw on thirteen responses. The original research archive retains the ninth table and fourteenth response. Retention of a raw source containing additional breakdowns does not admit those extra observations for display.

The candidate's original concept and share-policy text is evidence of its research-stage construction. Any later presentation uses the reviewed manifest and the independent pair and population evidence. Strict sector comparison requires exact-sector evidence. For controlling-economy detail, the two full-partner extracts use the unrounded threshold. The separately archived selected-industry analysis included twelve rows from three economy selections that crossed that threshold only after rounding. No values were changed to reconcile the lists.

## Offline rehearsal

The original research commands remain available on the original research commit. The default query set and research-stage builder output are preserved. Two optional query-set parameters let the admission validator replay the immutable compact store from the thirteen retained source responses.

From the integration checkout, the following commands verify the review files without writing canonical data.

```sh
node scripts/fats-research/build-fats-store.mjs --check
node scripts/fats-research/refresh-admission.mjs --plan | cmp - docs/research-fats/verification/canonical-admission-plan.json
node scripts/fats-research/refresh-admission.mjs --manifest | cmp - docs/research-fats/verification/proposed-fats-manifest.json
node --test tests/tooling/fats-refresh-admission.test.mjs
git apply --check docs/research-fats/verification/refresh-registration.patch
```

The [registration patch](refresh-registration.patch) is inert. It proposes one explicit offline mode, a query-qualified columnar store adapter, the scoped writer backstop and extra first-ingestion checks in the existing apply transaction. Routine annual and all-descriptive modes retain their existing source lists. A later refresher against live sources requires another decision. The writer accepts only the official planner's private stage. Direct and caller-selected output targets are rejected, as are symbolic links in the write path.

To reproduce the rehearsal, use an isolated local checkout of this integration candidate, make its existing locked dependencies available, apply the proposed registration patch **in that checkout only**, and run the normal planner:

```sh
node scripts/data-refresh/plan.mjs --mode eurostat-fats --run eurostat-fats-20261130 --offline
```

Exit 3 means the planner recorded the new series and stopped for owner review. The [rehearsal receipt](refresh-rehearsal.json) records the actual results and measured scope. Each fresh plan has its own timestamp and digest. The acquisition cannot write the real canonical tree. The real apply command also verifies the fixed fifteen-file scope, its reviewed bytes and the owner's exact-hash decision before it can write. A test against an isolated checkout with no FATS decision exercised this refusal. The original frozen-boundary check still applies to the research stage. Stage verification checks the exact output set and reproduces the normalized bytes using only retained source files.

## Future authorization and receipt

The [amendment template](refresh-amendment-template.json) supplies the exact pending register record. The [post-admission rule template](post-admission-rule.patch.in) supplies the narrowly scoped source-closure change. The token `@@ACTUAL_OWNER_DATE@@` is replaced with the actual decision date only after approval. For this run the rule admits a new path only if it appears in the sixteen-path run list and is under `src/data/fats/`. The ledger is an existing path. The [tooling pin list](refresh-tooling-pins.json) covers the verified writer, store adapter, preserved builders and these proposed changes.

1. The owner decides the first-ingestion files in `canonical-admission-plan.json`, the immutable reference-only surplus, the enriched metadata and the registration patch. A corrected candidate with different bytes needs its own review.
2. With that decision recorded, activate the reviewed dedicated refresh unit. Run a fresh offline plan, confirm that all fifteen output hashes still match, and review the new-series stops. Record the actual decision, date and plan SHA in the existing data-refresh register. The provisional pre-apply file list contains the fifteen verified hashes. It cannot contain the as-yet unwritten ledger digest.
3. The existing official apply procedure verifies the owner decision and exact stage, writes the approved files and appends its own ledger entry. The proposed guarded writer never writes the canonical directory directly. If the expected prior ledger changes, produce a fresh proposal for that ledger base. Handle an interrupted official apply through the existing repository recovery procedure, checking every affected path before retrying.
4. Pin the resulting ledger file at the point of that append. Register its digest and the fifteen approved file hashes under the existing source-closure baseline and exact verification sentence in the proposal. Add this run to `DATA_REFRESH_RUNS` with precisely those sixteen paths; authorize only the fifteen named additions as new paths. Bind the hash of the actual plan and review the corresponding ledger/preservation tests. Run `node scripts/fats-research/refresh-admission.mjs --check-admitted` and the source-closure checkpoint. Post-admission validation requires the authenticated receipt and its registered ledger digest; an absent store fails that mode.
5. Public mirror, exporter, presentation, screenshot and deployment decisions stay separate. No research archives, normalized mirror, metadata or ZIP inventory changes are published by this transaction.
