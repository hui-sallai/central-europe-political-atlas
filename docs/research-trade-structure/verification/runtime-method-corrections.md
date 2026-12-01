# Product-trade integration verification

The independent reference reads the admitted Comext, FATS and FDI observations and their metadata. The runtime reads the approved public Comext mirror. The archived [research results](../results/) remain available for reproducing the original analysis. The comparisons below document how the research pages handle missing observations and inconsistent partitions.

## Input identity and scope

Offline regeneration from the 18 archived response bodies and three archived structures reproduced the staged store (1,813,182 records) and the bounded admission (681,686 records, 21,909,713 bytes). Both compressed and uncompressed archive digests matched their recorded values. The 17 admitted Comext queries span three statistical tables. The separate Serbian national reference is outside this admission. The [ledger receipt](admission-receipt.json) identifies the approved transaction and its two canonical files.

| File | Reproduced SHA-256 |
|---|---|
| Staged store | `6b3b99e6a078b6c0b2389162c29b647f33810274227444dfabae8b06da7b6030` |
| Raw manifest | `23c616194927535bb762ad1c2499daa7298103f03960df1026012007efd7d58f` |
| Admitted store and public mirror | `f53285707e7b6386027952285e840c9d1df4fafc68f3d9ddf65af1a350d096c6` |

The store has 681,686 unique query-qualified identities, representing 656,812 distinct table coordinates. The 24,874 extra appearances in overlapping extracts agree in value and source flag. Each calculation uses the appropriate single extract for each statistical role. All 644 recorded zeroes are preserved. An absent row has no observed value and can have several possible explanations.

## Quantitative corrections

| Measure | Integration rule and independently reproduced result |
|---|---|
| HS2 screening | Of 480 possible reporter–year–flow combinations, 474 have a published total. The archived 0.5% chapter-closure and 5% chapter-99 screens apply to published cells. Ten pre-2010 Serbian observations are descriptive, leaving 464 screen-eligible combinations. An absent chapter 99 retains an unknown share. |
| Product concentration | Divide each named chapter by its published WORLD total. Chapter 99 and unresolved coverage belong to the residual. In 128 combinations, published chapters including any reported 99 exceed TOTAL. Three of these already exceed TOTAL using named chapters alone. An exact partition is impossible there, even when the broad HS2 screen passes. The pages withhold the interval. |
| Partner concentration | Use the admitted, published individual partners and their matching product's WORLD denominator. Aggregate partner groups are excluded from the component sum. No admitted individual-partner sum exceeded WORLD. A regression fixture exercises that refusal. For either concentration measure, the lower bound is the sum of squared observed shares. The conservative upper bound adds `2 × largest observed share × residual + residual²` to allow unresolved mass to augment the largest category. The residual is computed from the exact published integer totals. At most 5% residual permits a labelled lower-bound approximation. |
| Structural change | Compare only named chapters observed at both endpoints. Report coverage against each endpoint's own TOTAL. Across 5,520 reporter, flow and year-pair selections, 881 have a calculable index within the same HS edition and trade regime. Nine other within-regime pairs have a common subset exceeding an endpoint TOTAL. The remaining exclusions include HS edition boundaries, the Serbian 2009/2010 regime change and unavailable totals. |
| Regional specialisation | For each year and named HS2 product, require both the product export cell and a positive all-products total for every reference member. For Atlas-10 each member must also pass its exporter-year screen. The fixed EU27 reference includes intra-EU exports. Among 23,040 selections per reference, the original research CSV has 22,733 EU27 and 15,356 Atlas-10 numeric results. The integration yields 20,644 EU27 and 15,320 Atlas-10 results. The 2,089 EU27 and 36 Atlas-10 additional exclusions reflect incomplete product coverage. Slovenia's chapter 93 export in 2022 illustrates the rule. The reporter's share of reference exports uses its own total only for members of that reference. |

National product shares use WORLD product value over same-query WORLD TOTAL. Partner shares use the matching product's WORLD value as denominator. Balances require both published flows and retain the export FOB/import CIF qualification. Strategic unit values divide EUR by matching positive net mass in kilograms. Historical bilateral import comparisons require compatible origin or consignment definitions. For Serbia the archived source does not establish an equivalent bilateral import-partner definition.

## Cross-source interpretations

Ten selected CPA product codes, ten reporters and 18 years yield 1,800 bridge selections. Each uses the requested year and keeps the CPA trade denominator, FATS enterprise-population denominator and directional FDI position distinct. For narrow CPA 272, 291 and 293, available broader enterprise-activity coverage is disclosed. The bridge preserves the accepted PR 15 checks against SBS, including Poland's source flags. A trade partner, a controller and an immediate investment counterpart can represent different economies. The aggregate observations do not identify firm-level ownership of traded goods.

| FATS foreign-control evidence | Employment | Value added |
|---|---:|---:|
| Strict | 1,131 | 1,088 |
| Qualified, parent industry only | 128 | 128 |
| Definition or population mismatch | 187 | 212 |
| Unavailable | 354 | 372 |

## Reproducible checks

Run the independent reference check and the runtime comparison from the repository root.

```sh
python3 -IB scripts/trade-structure-research/admitted_runtime_reference.py --check
node --test tests/tooling/trade-product-research.test.mjs
```

The [reference fingerprints](admitted-runtime-reference.json) include both available and refused outcomes. Counts include 115,406 national product shares, 485,127 partner shares, 57,592 candidate balances with a published export cell, 17,923 strategic EUR/kg selections, 480 product and 115,406 partner-concentration selections and the complete named-product domain for both regional indices. The test also checks every raw source identity and all published values, 500 original archived share rows with their exact numerator and denominator IDs, and the original source flags and denominator identities for FATS. Fingerprints compare derived floating-point results to approximately six decimal places. Published integer levels and source identities are checked exactly.
