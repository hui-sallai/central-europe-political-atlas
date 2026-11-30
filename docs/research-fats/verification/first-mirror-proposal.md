# Proposed first publication of the normalized inward FATS file

**Pending separate owner decisions.** The reviewed candidate contains 269,447 query-specific records, 7,483,954 bytes. The sole proposed public file is `public/research-data/fats_observations.json`, SHA-256 `3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a`. The same bytes must already have been admitted at `src/data/fats/fats_observations.json`, including their original embedded candidate-status text.

The [unapplied patch](first-mirror-publication.patch) is scoped to first publication of those bytes. It uses the existing source-closure validators and registries. Before writing, the proposed exporter hashes the actual source and itself, then calls the proposed post-admission validator on the actual archives, normalized data, manifest, all fifteen source pins and the chained ledger receipt. It copies the verified bytes without re-serializing. The first-mirror rule checks the exact public path and its independently registered digest against the source. A different candidate, extra public metadata, raw archives, HTML, UI files and a later source vintage would each require their own applicable decision.

### Registration after separate authorization

1. Complete the separate canonical transaction and record its final ledger digest as described in [the admission plan](canonical-admission-plan.json).
2. Obtain exact approval for the proposed exporter SHA-256 `8dd28980d68e52f0d41b29b30978364c4b227ade3db17a5ed68986f56ecd9def`. Only then attach its `export_script_pin` to the corresponding actual owner-approved refresh record. Its `path` must be `scripts/export-research-data.mjs`.
3. Obtain independent owner approval for the normalized mirror and the proposed closure change. Add one record to `docs/legal-security/export_mirror_sync_records.json` with `sync_id=eurostat-fats-first-normalized-mirror`, `verification=research-export:check`, the single path and digest above, and all five existing restrictive flags false. Record the actual decision and date. The unique mirror-path count would rise from 43 to 44.
4. Apply the reviewed patch only with those approvals. Check its source hashes before application. Run the official closure checkpoint, verify the canonical-to-public bytes and run `research-export:check` on the committed candidate. Module and test pins are in [the rehearsal receipt](first-mirror-rehearsal.json). No release authority is implied.

The post-patch hash of the closure module is `54a0db049ae7d5722fab1a18fba22af0db7b85ddeda1354cc82e522a51725032`; the updated mirror-count test is `2eb2e575981b09c1a2279819d7c8430f0928503157959e32527fa9375abd02c2`. The inert patch itself hashes to `ce8bbe1fb07819ebb19bbaa015480226b9913db0770e1b7b0e2f25fec3aa131c`.

### Rehearsal and package boundary

Run `node docs/research-fats/verification/rehearse-mirror-proposal.mjs` after building the ignored research candidate. The rehearsal applies both draft rule changes only to disposable module copies, uses synthetic approvals and receipt outcomes, runs the actual proposed export block with an in-memory destination, and exercises the proposed checkpoint. All 21 cases passed. These include missing, pending, duplicated and mismatched approvals, drift in the source, mirror or exporter, a failed canonical receipt, and attempts to permit neighboring public files. The actual first-ingestion and post-admission transactions remain outside this mirror-only fixture.

The existing ZIP builder uses a fixed root-level product list, separate from first-mirror publication. Inspection of the existing local v2.0 package found 550 entries and zero FATS entries. No addition to the ZIP inventory, separate metadata mirror or release deployment is proposed here. This proposal does not supply public source metadata or implement an on-demand UI loader. Those decisions and desktop/mobile performance measurements belong to the separately authorized integration stage.
