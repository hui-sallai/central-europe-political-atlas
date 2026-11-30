# Inward FATS archive and candidate reconciliation

The archived responses reproduce the proposed 7,483,954-byte file at SHA-256 `3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a`. Its embedded status is `candidate_not_admitted`. The reviewed raw manifest has SHA-256 `b7947d2377fea44ee8e46415b3b6488998c8fd714c836a4366a6727112f0e8af`. The [machine-readable receipt](physical_membership.json) records each archived file hash, source-unit mappings, query sizes, controller code labels, flags and the exact conflicting table identities.

## Counting observations

| Source identity | Archived research acquisition | Bounded candidate |
|---|---:|---:|
| Queries / official tables | 14 / 9 | 13 / 8 |
| Distinct query-specific IDs | 702,964 | 269,447 |
| Distinct statistical table and full axis coordinates | 702,964 | 269,447 |
| Framework and axis coordinates with table identity omitted | 678,536 | 261,434 |
| Numeric records | 611,625 | 233,362 |
| Confidential records (all null) | 87,930 | 34,948 |

Query slices within each table are disjoint. The final coordinate count omits table identity solely to diagnose overlap. Each table keeps its own source status and values. EBS has 6,544 overlapping published or flagged coordinates. Its 6,417 numeric pairs agree exactly. The historical tables overlap at 17,884 coordinates. Of the 16,895 pairs with two numerical values, 15 differ, including the 13 exceeding the dossier's 0.5-unit tolerance. The other two concern Slovakia in 2009, France as controller, with published differences of 0.1 million euro in turnover and value added. The historical overlap includes 238 pairs with different source flags and 35 with different value availability. A value in one table cannot substitute for a withheld observation in another.

The candidate retains 48,794 genuine zeroes, 378 negative values, and 1,137 nulls with source flags other than confidentiality. The source flag strings, including `bd|C`, are preserved alongside the primary display status. The candidate contains no pre-2008 FATS observations.

## Scope decisions before admission

- EGI contains 284 directly published percentage levels and 266 percentage changes from the preceding year (133 each for value added and persons employed). The byte proposal includes both; its narrative covers only shares. Record the changes as retained, restricted records, or review a new candidate if the owner wants their removal. Change indicators cannot serve as shares.
- The candidate includes 1,124 historical SBS rows for which the matching canonical FATS table has no WORLD cell on the exact axes. Of these, 1,109 carry a value. Serbia accounts for 880 (2016–2020). These auxiliary rows cannot establish a FATS observation or complete a population check. The proposal needs an explicit decision on retaining them with that restriction.
- The two full partner extracts use the foreign-controlled total in the same table, reporting country, year, NACE and variable. The independent calculation requires a positive denominator. The selected non-priority group memberships agree for rounded and unrounded thresholds in these two extracts. Neither is the complete worldwide distribution. Countries/economies, EU and continental groups, unallocated amounts, shared control and offshore groups must be kept separate.
- Sector-specific extracts retain the acquired individual-economy cells for employment and value added. The older research CSV applies a rounded threshold when choosing which rows to describe. Three non-priority sector groups never reach 1% on unrounded data. Germany's J value added controlled from Belgium peaks at 0.99624%, Poland's C27 value added controlled from Hong Kong at 0.99864%, and Poland's J employment controlled from Norway at 0.99640%. The 12 resulting annual rows remain source observations, but a table explicitly restricted to priority economies or shares reaching 1% should return 17,070 of the 17,082 original structure rows. Every recorded numerator and denominator ID of that CSV exists in the candidate.
- The archived Eurostat code list distinguishes `CN_X_HK` (China except Hong Kong), `HK`, `KR` and `JP`. The legacy control helper's default would classify an unfamiliar code as an economy. One source code outside its aggregate list, `INT_EU`, is explicitly labelled “Intra-EU”; there are no populated or flagged cells for it in this archive. The reviewed classification lists all 261 codes and fails on an unknown code. It never treats overlapping aggregates as additive.
- `C27` covers electrical equipment and `C29_C30` combines two divisions. Their published values measure activity within their exact groupings; neither identifies a particular battery project or firm.

## Reproduction

From the project root, the original research commands use the archived responses and gitignored staging directory. The analysis comparison checks all 16 original generated research files. The physical audit checks all candidate memberships against an independent decode and compares the deterministic receipt.

```sh
node scripts/fats-research/acquire-eurostat-fats.mjs --offline
node scripts/fats-research/build-fats-store.mjs
node scripts/fats-research/analyze-fats.mjs --check
node scripts/fats-research/build-fats-store.mjs --check
python3 -I scripts/fats-research/validate_fats.py
python3 -IB scripts/fats-research/verify_fats_physical.py --check
python3 -IB scripts/fats-research/test_physical.py
```

Original research commit `7223c1ec2168ddcb7b426d13706c8ee0bd922d8d`. The original 15 validation checks pass. This reproduces the old comparability rules as recorded. Use the separate [share policy assessment](share-policy-review.md) for strict comparison eligibility.
