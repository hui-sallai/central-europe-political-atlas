# Comparability assessment

All statements are **[computed]** from the staged Eurostat cells unless marked otherwise. Evidence files are under `results/`.

## 1. Across frameworks (time)

| Boundary | Decision | Evidence |
|---|---|---|
| 2007 → 2008 | Not comparable: NACE Rev. 1.1 → Rev. 2, totals `C-K_X_J` vs `B-N_S95_X_K` | SBS historical metadata §15.2 **[official]** |
| 2020 → 2021 | Not comparable: Regulation 716/2007 → EBS 2019/2152; total `B-N_S95_X_K` (excl. K) → `B-S_X_O_S94` (incl. K, L, P–R, S96). Even for the same NACE code (e.g. `C`) the legal framework differs | `fats_sims` §3.8, §15.2.1 **[official]**; `results/framework_break_2020_2021.csv` |
| Within 2008–2020 | Comparable except cells flagged `b` (break) or `d` | flags in `results/foreign_control_shares.csv` |
| Within 2021–2024 | Comparable except flagged cells; Poland changes population in 2023 (flag `b` on the total) | `results/fats_sbs_population_check.csv` |

No series is joined across a boundary. The 2020 and 2021 values are shown side by side with both codes.

## 2. Across countries

**Poland.** The FATS all-enterprise total covers about 62–66 % of SBS persons employed in 2008–2022 (ratio 0.62–0.66) and 93–95 % of manufacturing value added; every Polish FATS cell carries flag `d`. From 2023 the total equals the SBS total (flag `b`), but the foreign-controlled cells still carry `d`. Polish shares are therefore published but never cross-country eligible. 2021–2022 and 2023–2024 Polish shares also are not comparable with each other (employment share 33.5 % in 2022 vs 20.4 % in 2023 follows from the change of denominator, not from a change in foreign-controlled employment, which is 2.43 m vs 2.34 m).

**Eurostat's own EGI share for Poland** (`egi_em1`) equals the restricted-population FATS share in 2008–2019 (difference 0.00 pp) but uses the full SBS population from 2020 (20.13 % vs 30.87 % from `fats_g1a_08`), without a flag. The 2019→2020 drop from 31.77 % to 20.13 % in `egi_em1` is a population change. All other 228 compared EGI cells equal the FATS-derived share within 0.5 pp.

**Germany, Austria, Czechia, Slovakia, Hungary, Slovenia, Romania 2008–2009.** Totals carry flag `d` in 2008–2009 → ineligible in those years. Croatia 2008 total confidential, 2009 not published.

**Austria manufacturing value added 2018–2020.** FATS total C is 94–95 % of SBS (ratio 0.94–0.95) → ineligible.

**Serbia.** Covered only by `fats_activ`/`fats_ctrl` (2021–2024) and SBS; not covered by `fats_g1a_08`, `fats_g1b_08`, `fats_g1a_03` or the EGI tables (content constraints, archived). In 2021 the Serbian totals carry flag `b`. Serbia is eligible 2021–2024 for the business-economy total and manufacturing; it is never compared over 2008–2020.

## 3. Common periods (business economy, persons employed)

| Group | 2008–2020 layer: published / eligible | 2021–2024 layer: published / eligible |
|---|---|---|
| All ten | none / none (Serbia not covered) | 2021–2024 / none (Poland `d`) |
| EU nine | 2010–2020 / none (Poland `d`) | 2021–2024 / none |
| EU eight excluding Poland | 2010–2020 / 2010–2020 | 2021–2024 / 2021–2024 |
| Visegrád four | 2008–2020 / none | 2021–2024 / none |
| CEE seven (PL CZ SK HU SI HR RO) | 2010–2020 / none | 2021–2024 / none |

Every series, NACE code and group is listed in `results/common_periods.json` with the blocking member and reason.

**Decision.** Cross-country comparisons including Poland are shown only with the `d` marker and the population ratio; strict comparisons use the EU-eight or country-specific histories. Visegrád comparisons are therefore *country histories shown side by side*, not a common-period panel.

## 4. Across industries

- Groupings differ: EBS publishes `C29_C30`, `C10-C12`, `C13-C15`, `C22_C23`, `C24_C25`, `C31_C32`; the 2008–2020 tables publish two-digit divisions. Groupings are never rebuilt by summing divisions, and divisions are never derived from groupings.
- Overlapping codes (C and C26, G-S_X_O_S94 and G) are kept as separate rows and never summed.
- `C27` (electrical equipment) includes batteries but also motors, wiring, lighting and domestic appliances; it is not evidence about battery manufacturing. `C29_C30` and `C29` are industry aggregates, not evidence about any company or project.
- `K` (finance) is inside the EBS total but outside the 2008–2020 total; in 2008–2020 K is published separately and has no SBS check (SBS historical tables do not cover K) → ineligible.

## 5. Across sources

| Pair | Decision |
|---|---|
| FATS share vs Eurostat EGI share | Same concept; FATS-derived share reproduces EGI within 0.5 pp in 228/230 cells (exceptions: Poland 2020) |
| FATS totals vs SBS totals | Used only as a population check; differences recorded in `results/fats_sbs_population_check.csv` |
| FATS vs FDI positions | Different concepts (control > 50 % vs ≥ 10 %; enterprise activity vs financial claims; UCI vs immediate counterpart). Side by side for the same year only; no ratio, no conversion, no causal reading |
| FATS controlling economy vs FDI ultimate investor | Both "ultimate", but FATS counts enterprises controlled (> 50 %) while FDI ULT allocates positions (≥ 10 %); shares are within each table only |
| FATS vs national-accounts GDP or GVA | Never used as numerator/denominator pairs |

## 6. Identity and consistency checks (reported, never corrected)

- EBS: WORLD = DOM + WRL_REST in all 13,930 additive triples (canonical table `fats_activ`). This identifies `WRL_REST` (labelled "Rest of the world") as the foreign-controlled total.
- 2008–2020: WORLD = CONTROL + WRL_X_REP in 35,706 triples; 6 exceptions, all Slovenia persons employed (2009, 2012, 2013, 2015, 2017, 2020; 2–4 persons), i.e. rounding in the published cells.
- 2003–2007: 1,602 pass, 4 exceptions (CZ 2004 J, RO 2005 C-K_X_J, D, G).
- `fats_ctrl` repeats `fats_activ` cells exactly (6,417/6,417). `fats_g1b_08` repeats `fats_g1a_08` cells except 13 cells that differ by 1–2 units (HR 2014 enterprises and persons employed; RO 2008; SI 2011 and 2015; SK 2009).
