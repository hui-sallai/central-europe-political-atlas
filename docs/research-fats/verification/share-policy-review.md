# Inward FATS share verification and comparability proposal

Research-stage review of commit `7223c1ec2168ddcb7b426d13706c8ee0bd922d8d`. This proposal leaves the original research outputs available for comparison. The original aggregate employment and value-added figures reproduce. The original cross-country eligibility rule admits some industry comparisons with an indirect check on their parent section. Those comparisons need a more limited interpretation.

## Enterprise activity and population checks

Each share uses the published foreign-controlled activity divided by the published worldwide total for the same reporting economy, year, exact NACE code and additive variable in one archived aggregate query. The variable code fixes the financial or count unit. The historical tables measure value added at factor cost and turnover or gross premiums written. The EBS tables label these measures value added and net turnover. Counts refer to enterprises or persons employed, as specified by the variable.

The two historical aggregate queries partition the NACE dimension. The verifier derives their membership from the archived response axes and requires a unique query for the requested code. EBS uses `activ_aggregate`. The official query ID supplies the table, framework, actual retrieval timestamp, raw hash and official response update. The complete calculation record preserves both input IDs, values and original flags. A share requires a positive denominator. Examples reproduced from the bounded data include Croatia H51 value added in 2021 (−0.30%), Slovakia D value added in 2022 (223.85%) and a published zero for Serbian Q87_Q88 value added in 2021.

Proposed cross-country categories apply separately to each reported year and variable.

| Evidence | Treatment |
|---|---|
| Published FATS pair, no applicable definition-difference flag, exact FATS and SBS denominators positive and within 2% for the same NACE and variable | Eligible for strict same-year comparison |
| Exact industry code absent from the archived SBS content constraint, supported parent NACE section with a compatible positive population check | Qualified descriptive comparison at the original industry code. The actual population check refers to the parent. |
| Definition-difference flag or population discrepancy | Show available published levels and computed within-country shares with their scope and flags |
| Exact SBS code exists but the cell is confidential, absent or outside the acquired data, or no appropriate population check exists | Show available FATS share with population unverified. Suppress strict and qualified comparison. |
| FATS component missing or confidential, or denominator zero or negative | No calculated share. Record component IDs, statuses and flags separately. |
| Pre-2008 NACE Rev. 1.1 | Historical research reference only, outside the bounded store |

The 2% screen uses unrounded published quantities. It is an Atlas screening convention. A shared year in a published cross-section does not certify longitudinal continuity. Link adjacent observations only within one framework and the same exact series. A source break on the later observation interrupts the incoming segment. Definition-difference flags retain the two published points as individual observations without assuming their populations are stable. A break flag alone does not disqualify comparison with other countries in the same year. A gap interrupts the series.

The full audit reproduces all **28,332** pre-existing enterprise-share rows, including **26,302** calculated percentages, with the original component IDs, levels and flags. No calculated pair used a fallback to another table. Of the originally eligible rows, **1,210** move to the parent-only category and **28** of the originally reported series/group strict-year lists change. None gain strict eligibility. The expanded audit covers **30,252** aggregate pairs including 1,813 pre-2008 reference rows and 1,920 additional EBS rows. The two candidate frameworks provide **20,386** strict and **1,884** qualified parent-only observations of shares.

For the Czechia–Hungary selection, C29_C30 employment in 2021–2024 is qualified only. Their headline EBS employment comparison is strict in all four years. For the Visegrád four, published headline shares exist in both frameworks but there is no strict common year. For the EU eight excluding Poland, common headline employment years are 2010–2020 and 2021–2024, in separate frameworks. Serbia has no 2008–2020 FATS observations. For Serbia C19 value added in 2021, the official FATS pair produces 99.50% but the exact SBS cell is confidential. The population remains unverified. C27 represents electrical equipment and C29_C30 combines motor vehicles and other transport equipment. Neither identifies a firm or a battery project.

## Polish scope and EGI

The [annual population record](poland-populations.csv) includes the three observed counts, flags and IDs. The Polish FATS/SBS business employment ratio in 2008–2022 ranges from 0.6222 to 0.6595. In 2018 both FATS components carry `bd` and SBS carries `b`. In 2022 the ratio is 7,229,750 / 11,511,312 = 0.6281. The foreign numerator is 2,425,082. In 2023 the two totals both equal 11,524,332, and the numerator is 2,344,655. The 2023 total carries `b` and the foreign numerator carries `d`. In 2024 the total has no flag while the foreign numerator still carries `d`. Employment shares of 33.54%, 20.35% and 20.71% are available for these three years. Their levels have different population evidence.

The separate EGI employment series for Poland drops from 31.77% in 2019 to an unflagged 20.13% in 2020. The 2020 historical FATS pair, 2,012,226 / 6,519,085, gives 30.87%. Dividing that same numerator by the SBS total of 9,996,913 reproduces 20.13% at publication precision. The corresponding EGI and historical FATS value-added shares are 30.89% and 37.24%. The numerical reconciliation does not document the publisher's reason for changing the reference population. EGI has its own source IDs, original NACE population and flags. Its percentage changes are distinct variables. An unflagged EGI value cannot supply missing FATS population evidence. Post-2020 EGI and the EBS headline FATS aggregate have different NACE scopes.

## Controlling economies, source vintages and FDI

All **17,082** source pairs in the existing selected controlling-economy report resolve within the candidate. Of these, **15,070** yield shares of the published foreign-controlled total. Of the pairs, 1,664 use `ctrl_detail` within the EBS detail table and 4,854 use `g1b08_detail` within the historical detail table. The remaining 10,564 use `activ_controlling` over `activ_aggregate`. The latter two queries select disjoint control codes from `fats_activ`. Each observation pair has identical reporting country, period, exact industry, variable, original unit and publisher release (2026-10-08 11:00 +02:00). The numerator response was retrieved at 2026-11-29T22:31:44.139Z, the denominator response at 2026-11-29T22:31:43.494Z. Each has its own raw hash.

A broader per-cell reference covers **111,391** selected individual-economy numerator cells across the bounded activity and detail queries, with **83,057** calculable percentages. Every present denominator also belongs to the candidate. It is a query-specific pair inventory; a detail table can repeat a total supplied by another table. Different controller populations and NACE categories must not be added together. The reference uses explicitly reviewed single-economy codes. `INT_EU` is an aggregate. China excluding Hong Kong, Hong Kong, the Republic of Korea and Japan have separate codes. The original published selection of 17,082 rows uses rounded percentages for its 1% screen. Twelve rows (three EBS industry/economy/variable series across four years) are present as raw observations but belong to series whose unrounded maximum is below 1%. The two business-economy partner tables have no membership difference. A future display using an unrounded 1% threshold must apply it before rounding the displayed value. No withheld cell is estimated.

For historical overlaps there are 16,895 pairs of numeric values between the detail and activity tables. The original 13 differences above its tolerance reproduce. A strict numerical comparison also finds two differences of 0.1 million euro in 2009 Slovakia for the French controller, in turnover and value added. All **15** are in the [paired difference table](published-table-differences.csv), with both IDs, flags, values and publisher vintages. The EBS overlap has 6,417 pairs of numerical values and zero discrepancies. No value was replaced with its counterpart, averaged or inferred.

The check also reproduces the existing 1,427 same-year partner rows using separate immediate FDI, ultimate FDI and FATS employment denominators. The GDP ratios use the published FDI indicators. The companion table has the specific IDs for each pair. The FDI archive and FATS store describe financial positions and enterprise activity respectively. The audit produces no ratio between them.

## Reproducibility and review

The [compact receipt](share-pair-audit.json) lists counts, selected common periods and SHA-256 digests of the complete audit tables. The research-stage candidate and the original source archive are required.

```sh
node scripts/fats-research/build-fats-store.mjs
python3 -I scripts/fats-research/audit-share-pairs.py
python3 -I scripts/fats-research/test-share-pairs.py
```

The audit independently decodes the archived JSON-stat arrays and reconciles IDs, values and raw flags to the bounded bytes. It writes its complete audit tables only under the ignored `.tmp-fats/share-audit/` directory. Each core row includes the component IDs and raw source flags, exact population evidence where present and the calculated eligibility. A geographical subset is computed by intersecting those per-country states for a single year, framework, exact NACE and variable. The reference results under `docs/research-fats/results/` remain the original author's analysis. Acceptance of this revised comparison policy and any future presentation is an owner decision.
