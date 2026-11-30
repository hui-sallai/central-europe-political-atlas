# Inward FATS research integration

The local bilingual Atlas can answer how much employment, value added and turnover occurred in foreign-controlled enterprises, how this varied across industries, and which ultimate controlling economies the source identifies. Financial investment and enterprise activity have separate tables, source records and denominators.

## Reproduce the findings

Use these routes on the local candidate. Remove the `/en` prefix for the Chinese interface.

| Selection | Evidence on the page |
|---|---|
| `/en/countries/hungary/#foreign-enterprise-activity` | Open the enterprise activity section. For 2024, foreign-controlled enterprises accounted for 23.35% of business-economy employment, 41.53% of value added and 63.65% of manufacturing value added. The section also reports the original levels and units. |
| `/en/workspaces/fdi_production_networks/?country=hungary#foreign-enterprise-activity` | In 2024 the published inward position was 115.5% of GDP for all entities and 52.9% excluding special-purpose entities. Select 2023 and the United States. Its share of the inward position was 7.25% by immediate counterpart and 43.93% by ultimate investor. US-controlled enterprises accounted for 12.27% of employment in foreign-controlled enterprises. The figures describe separate relationships. |
| `/en/data/?tab=fats&fats_countries=czechia,hungary&fats_framework=ifats_ebs&fats_industry=C29_C30&fats_measure=employment&fats_scope=qualified&fats_year=2024` | The combined motor vehicles and other transport equipment group has four parent-section-qualified periods, 2021–2024. Its strict common-year list is empty. The same two countries have four strict years for business-economy employment. |
| `/en/workspaces/industrial_policy_strategic_investment/?countries=poland,serbia#foreign-enterprise-activity` | Open the industry section and select a reporter. Poland’s 2023 employment share is 20.35%, with definition and break flags. Serbia's enterprise observations begin in 2021. |
| `/en/data/?tab=fats&fats_countries=serbia&fats_framework=ifats_ebs&fats_industry=C19&fats_measure=value_added&fats_year=2021` | The published FATS components yield a 99.50% share. The corresponding SBS industry cell is confidential. The exact population remains unverified. |

## Baseline, identity and admission

The verified main and production baseline was `d76b64729fddbc6bd7a53e474ddd24f91a9d02fb`. The integration branch descends from the archived research commit `7223c1ec2168ddcb7b426d13706c8ee0bd922d8d`. The independent evidence was committed locally at `4b40461c6aefb3eb80f6b83c87ac7e408e410c2a`. The authorized canonical transaction and exact normalized mirror are recorded at `7dfbfa8231b29c09eb92d056821dec1d01504c15`. [Accepted FDI production run](https://github.com/hui-sallai/central-europe-political-atlas/actions/runs/46310510759)

Fourteen responses from nine tables reproduced 702,964 query-specific records, including 611,625 numerical and 87,930 confidential cells. The bounded set has 269,447 query-specific records, including 233,362 numerical, 34,948 confidential and 1,137 other flagged nulls. The bounded queries come from eight tables. Omitting table identity would collapse the bounded coordinates to 261,434. Each published value retains its table and query. [Record and identifier audit](physical-scope-review.md)

| Exact bytes | SHA-256 |
|---|---|
| Independently rebuilt staged store | `55aa27e8d1d2149636ec77692580fdd328db87e311f5ab96651fcdb527113e55` |
| Archived acquisition manifest | `b7947d2377fea44ee8e46415b3b6488998c8fd714c836a4366a6727112f0e8af` |
| Approved canonical store and public mirror, each 7,483,954 bytes | `3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a` |
| Admitted source and definitions manifest | `6eb65b0d41704fa8b7a482cab09e844a0c5d2c227583a798195415a6c63d30ae` |
| FDI store and mirror | `976a4b0b37b288500d056f088c23514d1ba2fc8037971d1a2135b47d0bb59f7c` |

The owner approved the immutable normalized bytes, the metadata, thirteen archived responses and the linked ledger entry. The original embedded candidate marker was retained to preserve the bytes. The approved register and chained transaction confer admission. A separate owner decision covers the normalized mirror, exporter and verification rule. The 266 EGI change observations and 1,124 unmatched historical SBS cells are restricted to reference use. The older 2003–2007 framework remains outside canonical coverage. [Exact admission paths and hashes](canonical-admission-plan.json) · [Executed admission and mirror receipt](admission-and-mirror-receipt.json)

## Comparability, source rights and remaining gaps

Of 28,332 pre-existing enterprise-share combinations, all 26,302 calculated percentages reproduce. The revised rules move 1,210 observations to parent-section-only evidence and change 28 strict common-year lists. Across the two bounded frameworks, 20,386 share observations qualify for strict comparison and 1,884 have qualified parent-section evidence. A suppressed exact-sector cell supplies no strict or parent-qualified result. The 2% threshold is an Atlas population screen. The original research output is preserved alongside the independent correction. [Pair and common-period audit](share-policy-review.md) · [Machine-readable results](share-pair-audit.json)

Poland's business employment population was about 62–66% of the corresponding SBS total in 2008–2022. In 2020 the FATS-derived and EGI employment shares were 30.87% and 20.13%. The source populations diverge. In 2023 the FATS total carries a break flag and the foreign-controlled numerator carries a definition flag, which persists in 2024. The four Visegrád countries have no strict common period for the headline employment comparison under the admitted rules. Each country's descriptive history remains available. [Annual Polish evidence](poland-populations.csv)

The controller tables use the published foreign-controlled total from the same table and vintage. The bounded store reproduces all 17,082 controller pairs in the original selected report, including 15,070 calculated percentages. Twelve industry rows in the archive reach the 1% selection threshold only after rounding. The threshold uses unrounded shares. Different source tables retain 15 exact numerical differences, including the 13 above the original review tolerance. The classifications distinguish individual economies and overlapping aggregates. An industry or control relationship cannot identify the contribution of a particular company, plant or investment project. [Controller scope](physical-scope-review.md) · [Published table differences](published-table-differences.csv)

The bilingual source notes preserve attribution, definition, table, DOI, retrieval time, source vintage, confidentiality and the limits of the Atlas translations and calculations. The normalized mirror contains no publisher HTML. The discarded publisher response was absent as a complete file from all 48 checked published refs. Exact fragment searches for unknown discarded values were unavailable. No general rights expansion or source reacquisition was needed. [Rights and security review](rights-and-definitions.md) · [Eurostat source conditions](https://ec.europa.eu/eurostat/help/copyright-notice)

## Verification

The shared selector was reconciled against all 28,439 core pair configurations in the bounded frameworks and 111,391 individual controlling-economy pairs. This includes source identity, flags, missing cells, shares and eligibility. An independent reconstruction checked 112 same-year FDI/FATS selections and 1,427 counterpart comparisons. The runtime test also checks both FDI denominators against all 1,427 archived comparisons. The mirror and the other committed exports regenerated with zero file differences across 1,037 files. [Runtime reference](runtime-calculation-reference.json) · [FDI/FATS reconciliation](fdi-fats-comparisons.json)

Both locales and both browser sizes passed the 24 focused Data Explorer, profile and workspace checks over a real local HTTP server. The country-profile test opens the disclosure by keyboard, checks the sourced values and follows the preserved selection parameters. The on-demand test hashes the actual response and verifies that subsequent selection changes reuse it. Local mobile results use browser emulation on the host.

The owner approved all eleven presentation files and the count guard under proposal digest `69af1df226bcc67118fcda0d7922b1f8f91394f0c3884120b421d56d6401e148`. Commit `bea449e1791437640097cc06de089894f94621ea` records 279 unique presentation paths and 44 public mirrors. All 48 source-closure checks passed. The full tooling run had 656 passes, four conditional skips and zero failures. The existing refresh-history browser test was updated to verify the eighth authorized run and retain the prior seven. Both language routes and both viewports passed all 12 tests in that file on macOS. The research package still contains 550 entries, with zero FATS entries. [Presentation receipt](presentation-receipt.json) · [Focused browser results and performance](browser-evidence.md)

The non-deploying Linux verification produced 93 static routes and passed package validation, release QA, legal checks, tracked/static security scans and typechecking. The initial build exhausted the verifier’s memory. Adding swap to the verifier allowed the ordinary build to complete. The browser environment had no default network route. With the original screenshot baselines and the original seven-run assertion, the complete 1,144-test run reported 1,104 passes, 34 skips and six failures, each still failing its one configured retry. Four of the six failures were the outdated refresh expectation. All 12 tests in the corrected refresh specification passed on Linux without retries. The other two failures were mobile screenshot tests. Separate verification also reached English dark mode after the English light assertion had stopped the original test. The English and Chinese accessibility and canonical checks passed.

The six proposed screenshot changes cover three mobile Data Explorer views on each of macOS and Linux. The third data-group link wraps on a 390-pixel screen, shifting the next panel down. The previous 144 baselines retained their hashes throughout the initial run. The exact image hashes and before/after/diff evidence identify the requested scope. [Screenshot proposal](mobile-screenshot-proposal.json) · [Changed-file inventory relative to the research branch](changed-files.txt)
