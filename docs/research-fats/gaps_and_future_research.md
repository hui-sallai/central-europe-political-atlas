# Gaps, limitations and future research (inward FATS)

Persistent items are mirrored in `docs/research-themes/development_backlog.json` as FATS-1 … FATS-8. FDI-5 (activity shares sensitive to holding classification) is addressed by this layer for the staged scope and stays open until admission.

## A. Data gaps and blocked cases

| ID | Gap | Evidence | What would close it |
|---|---|---|---|
| FATS-1 | Poland: FATS population restricted in 2008–2022 (≈ 62–66 % of SBS persons employed), every cell flagged `d`; full population from 2023 but foreign-controlled cells still flagged `d` | `results/fats_sbs_population_check.csv` | GUS national metadata on the FATS threshold (not read; host decision needed). Not fillable by computation |
| FATS-2 | Serbia absent from all 2008–2020 FATS tables and from EGI; only 2021–2024 | archived content constraints | RZS/SORS national FATS releases (not investigated; manual owner-approved read) |
| FATS-3 | No common eligible year for any group containing Poland; Visegrád comparisons are country histories | `results/common_periods.json` | none from Eurostat (see FATS-1) |
| FATS-4 | Framework break 2020/2021 (Reg. 716/2007 → EBS; total incl. K, L, P–R, S96 from 2021) | `results/framework_break_2020_2021.csv` | none; Eurostat publishes no back-cast. A bridge would need national double reporting |
| FATS-5 | Confidential cells in detailed industries and controlling economies (e.g. SI C29_C30 2022, HR C29_C30 2023–24, Serbia C26 by economy, many small economies) | `coverage_matrix.csv`, `results/controlling_economy_coverage.csv` | not fillable; never derived as residuals |
| FATS-6 | R&D of foreign-controlled enterprises not acquired (biennial, B–F) | `source_inventory.json` | acquire `fats_activ_rd`, `fats_g1a_rd` after a scope decision |
| FATS-7 | Korea and some other economies appear only in the total-economy partner tables (`fats_ctrl`, `fats_g1b_08`), not by industry | dataflow constraints | none from Eurostat |
| FATS-8 | NACE Rev. 1.1 layer 2003–2007 has gaps (DE, AT, PL from 2006–2007 only; HR and RS absent) and no SBS check | `coverage_matrix_ten_country.md` | historical SBS NACE Rev. 1.1 tables (identified, not acquired) |

## B. Methodological limitations of the descriptive results

- Control is binary (> 50 %). Minority foreign stakes, joint ventures below 50 % and equally shared control (`ESC_UCI`) are not in single-economy figures.
- The country of control is the residence of the UCI. Where the UCI is itself a holding in a third country, attribution follows Eurostat's national compilation (business registers, FDI registers, EuroGroups Register).
- Value added at factor cost and turnover are accounting measures of the enterprise; transfer pricing inside multinational groups can move value added between countries.
- Enterprises are classified by principal activity; a multi-activity enterprise is counted wholly in one NACE code.
- Value added can be negative in small industries (e.g. CZ K 2022, PL C19 2010); shares are then not computed.
- Shares of controlling economies are shares of the foreign-controlled total in the same cell set; withheld economies make the published shares incomplete, not wrong.

## C. Research questions supported now (descriptive)

1. Foreign-controlled shares of enterprises, employment, value added and turnover, by country and year, within each framework.
2. Manufacturing and industry profiles of foreign control (two-digit 2008–2020; EBS groupings 2021–2024).
3. Controlling-economy structure of foreign-controlled employment and value added (business-economy total, full partner list; 34 economies by industry).
4. FDI positions (total, excluding SPEs, manufacturing) beside foreign-controlled activity, same reference year.
5. Immediate and ultimate FDI counterparts beside controlling economies (ULT only for DE, AT, CZ, HU, RO).

## D. Econometric research readiness (P1; nothing activated)

No estimator was run and no VAR, LP, Panel LP or model input or output was touched. Each row needs its own preregistered design and owner approval.

| Question | Dependent variable | Explanatory variable | Required controls | Coverage / common periods | Endogeneity | Measurement limits | Identification requirement | Readiness |
|---|---|---|---|---|---|---|---|---|
| Foreign control and productivity | Apparent labour productivity by country × NACE × control status (`LABPRY_TEUR`, `V91110`; staged) | Foreign-controlled vs domestic-controlled cell | Industry, size structure, capital intensity (`GRSINV_TNCA`), year | 2008–2020 EU-8 (no PL eligibility), 2021–2024 EU-8 + RS; two frameworks never pooled without a break term | Selection: MNEs acquire or locate in more productive firms and industries | Productivity is value added per person, sensitive to transfer pricing and part-time work | Firm-level panel with ownership changes (not available in the Atlas), or event designs around acquisitions | Low — descriptive gaps only |
| Foreign control and employment | Persons employed in foreign-controlled enterprises by industry | Lagged FDI inflows or positions (admitted FDI layer) | Industry demand, labour costs, EU funds | 2013–2020 (BPM6 × FATS Reg.), 2021–2024 (BPM6 × EBS) | Reverse causality; acquisitions shift existing employment from domestic to foreign control | FDI by NACE is affected by holding classification (FDI-5) | Separate greenfield from acquisition (BD5, not yet compiled) | Low |
| Manufacturing structure and export specialisation | Export shares by product (not held) | Foreign-controlled share of C29/C26/C27 value added | Market size, distance, wages | FATS 2008–2024 by framework; trade data not admitted | Simultaneity of specialisation and FDI | NACE vs product classification concordance | Product-level trade data and a concordance; preregistration | Not ready (trade data missing) |
| FDI and industrial upgrading | R&D intensity, value-added share of output (`AV/VAL_OUT`) of foreign-controlled enterprises | FDI positions by NACE | Industry fixed effects, education | R&D variables not acquired (FATS-6) | Upgrading attracts FDI | Value-added share depends on intra-group pricing | Long panels within one framework; break-robust design across 2020/2021 | Not ready |
| Foreign-controlled activity and economic dependence | Foreign-controlled value-added share | Policy events (incentives, state aid) from the thematic layer | Business cycle, EU accession, exchange rate | 9 countries × 13 years (2008–2020) | Policy responds to investment | Event dating, class C links are hypotheses | Event study with a comparison group and preregistered windows | Not ready |

## E. Proposed next steps

1. Owner decision on the admission proposal (`admission_proposal.json`).
2. If admitted: Codex integration per `codex_handoff.md`.
3. Optional acquisitions: R&D variables (FATS-6), size-class SBS for the Poland check (FATS-1, Eurostat only), outward FATS for Austria and Germany as controllers.
