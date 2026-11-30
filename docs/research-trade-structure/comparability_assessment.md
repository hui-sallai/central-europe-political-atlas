# Comparability assessment

Each statement below is reproduced by `analyze-trade.mjs` and re-derived by `validate_trade.py`.

## 1. Across countries in the same year

| Dimension | Assessment | Evidence |
|---|---|---|
| Source and definition | One dataset (DS-059341) and one release (2026-11-13) for all ten reporters; Community concept, special trade system | `raw/manifest.json` (`update_data`), `raw/evidence/comext_ext_go_detail_sims.txt` |
| Serbia | Special trade system transmitted from January 2010; 2005–2009 kept, not cross-country eligible. Import partner rule not stated in its national metadata (last updated 2013) | `raw/evidence/comext_ext_go_detail_esms_rs.txt` |
| Product identity | Σ chapters equals TOTAL within 0.024 % in all 474 reporter-year-flows | `results/product_gates_hs2.csv` |
| Unallocated trade | Chapter 99 at most 4.35 % (Poland imports 2022); below 5 % everywhere | same |
| Currency | EUR at current prices for every reporter; Serbian values are Eurostat's conversion | dataset structure |
| Partner rule | Exports: destination; extra-EU imports: origin; intra-EU imports: consignment. Import partner shares are therefore not shares by country of production | `results/china_share_cross_source.csv` |
| BEC Rev. 4 | Nine EU reporters only (Serbia is not a reporter in DS-059328) | `coverage_matrix.csv` |

**Common eligible years (HS2 product shares):** all ten and every group containing Serbia: 2010–2025 (16 years);
EU nine, Visegrád four, V4 + AT + DE, Central-East EU seven: 2002–2025 (24 years). The EU27 reference is complete in all
24 years (`results/common_periods.json`). Calendar overlap was not used as a criterion: each year is checked member by member.

## 2. Over time

* **HS editions** (2007, 2012, 2017, 2022): chapter series cross editions without correspondence weights. Subheading
  `850760` (lithium-ion accumulators) has values from 2012 and `870380` (battery-electric cars) from 2017 for all ten
  reporters (`results/strategic_code_vintage.csv`); earlier years are absent, and the residual `850780` changes content.
* **Structural change** is reported as a dissimilarity index between a base year (2005; Serbia 2010) and later years, with
  the editions crossed (`results/specialisation_change.csv`).
* **Revisions**: all years ≤ 2025 are final under Eurostat's revision policy at retrieval (2026-11-30 23:01–23:16 UTC);
  later corrections are possible and would change hashes.

## 3. Reporter versus mirror values

Within the Atlas set, importer-reported values divided by exporter-reported values for TOTAL goods in 2025 range from
0.77 to 1.32 among the nine EU reporters (median 0.97, 72 pairs). For Serbian exports the importer/exporter ratio ranges from
0.90 (Germany) to 1.70 (Hungary). Causes the sources document: CIF vs FOB valuation, timing, quasi-transit, Intrastat thresholds
and the consignment rule for intra-EU imports. Both values are kept; none is averaged or substituted
(`results/mirror_asymmetry.csv`).

## 4. Against the admitted UN Comtrade data

China's share of **exports** is close between the admitted Comtrade series and Comext in all 40 country-years 2021–2024
(largest gap 0.36 pp, Hungary 2021; median 0.03 pp). China's share of **imports** differs: Czechia 2024 17.09 % (Comtrade) vs 11.87 % (Comext), Poland 14.51 % vs
9.71 %, Slovakia 7.34 % vs 3.69 %, Austria 8.19 % vs 3.16 %, Germany 12.31 % vs 7.22 %. In Comext, Chinese-origin goods consigned
from another member state are recorded as intra-EU imports. Across the 40 country-years the Comtrade import share exceeds the Comext share by up to 6.16 pp (Czechia 2021) and falls
below it by up to 1.29 pp (Hungary 2023). The two series measure different partner concepts; the
admitted series is not modified and no adjustment is made (`results/china_share_cross_source.csv`).

## 5. Against Serbia's national publication

SORS publishes 1701IND01 in million USD on the general trade system. Levels are not compared (no exchange-rate source
acquired). The export/import coverage ratio is close but not identical: 2025 SORS 0.790 vs Comext 0.784; 2013 0.711 vs
0.780 (`results/serbia_national_vs_comext.csv`).

## 6. Against FDI and FATS

The CPA product groups are compared side by side with FATS NACE divisions and FDI activity codes only for the same reporter and
year. CPA trade covers goods, wherever produced and whoever trades them; FATS covers resident enterprises under foreign
control; FDI covers financial positions. The EBS FATS group `C29_C30` sits beside CPA 29 and CPA 30 shown separately, and FDI
has no `C27` code in the admitted store. FATS comparability classes are carried as accepted (strict, parent-qualified,
within-country only; Poland within-country only). Of 1,800 bridge rows, 1,131 employment shares are strict and 128 are
parent-qualified (`results/cpa_fats_fdi_bridge.csv`).
