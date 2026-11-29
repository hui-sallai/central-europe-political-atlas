# Unresolved data and methodological gaps; future research proposals

## A. Data gaps (persistent; mirrored in `docs/research-themes/development_backlog.json`, items FDI-1 … FDI-8)

| ID | Gap | Evidence | What would close it |
|---|---|---|---|
| FDI-1 | No comparable FDI series before 2013; no Eurostat FDI at all before 2008 for these countries | ESMS bop_fdi6 §3.8; dataflow listing 2026-11-28 (only *_R2 tables, 2008–2012) | National central-bank BPM5 archives (CNB, NBP, MNB, NBS, OeNB, Bundesbank, BSI, HNB, BNR) as separate national layers; hosts not registered → owner host decision |
| FDI-2 | Confidential cells: AT (positions 2017–18, 2020–23; flows 2017–21), RS (positions 2016–21, 2024), SK 2019, CZ flows 2023–24, RO gross asset/liability positions | `results/coverage_matrix_ten_country.md` | None by Eurostat; national releases may publish aggregates (not verified) |
| FDI-3 | Serbia national series (NBS) unverified | NBS host manual-only, robots answer unresolved | Owner-approved manual reading of a named NBS file; definition mapping against Eurostat RS cells |
| FDI-4 | Ultimate investing economy only for DE, AT, CZ, HU, RO | `results/partner_structure_inward_positions.csv` | Voluntary national reporting; not fillable |
| FDI-5 | Activity breakdown sensitive to holding/head-office classification (DE M70 → K642 between 2013 and 2019; HU K 58–74%) | `results/activity_structure_inward_positions.csv` | Inward FATS (value added, employment of foreign-controlled enterprises) as a complementary measure |
| FDI-6 | Announced or project investment cannot be linked to BOP flows | thematic boundary 3; reviews with class C | Project-level audited expenditure by resident legal entity (see the 2026-11-18 case handoff) |
| FDI-7 | BPM7/BD5 implementation (planned from 2029) will create a further break | ESMS bop_fdi6 §3.1 | Record a new layer when Eurostat switches |
| FDI-8 | Canonical `fdi_inflow` holds an earlier vintage (16 revised cells) and 9 pending cells now published | `results/reconciliation_atlas_fdi_inflow.csv` | Owner decision on the 2026-11-11 vintage hold (unchanged here) |

## B. Methodological limitations of the descriptive results

- Positions are valued at market value where possible, but unlisted equity uses national methods (own funds at book value, recent transaction price, net asset value). Cross-country levels therefore mix valuation methods (ESMS).
- Ratios to GDP put a stock or a flow over a flow (GDP). Eurostat's ratios are used as published, and GDP revisions change them.
- Flows are net transactions. One large restructuring or SPE operation can dominate a year, as in Hungary 2023–2025.
- Reinvested earnings are imputed transactions: they rise with profits and fall with dividends. A high share is not evidence of new capital.
- Shares by partner or activity are computed only within one table, year and selection, and only when both numerator and denominator are published. Withheld components make the remaining shares incomplete, not wrong; they are shown as published.

## C. Research questions supported now (descriptive)

1. Inward and outward FDI positions and flows by country, 2013–2025 (with 2008–2012 as a separate layer).
2. SPE intensity and non-SPE FDI (Eurostat ratios).
3. Immediate versus ultimate investor structure (five countries).
4. Instrument structure, including reinvested earnings.
5. Activity structure of inward FDI compared with manufacturing's share of GDP.
6. Policy and event timelines read beside annual FDI, under classes A–E.

## D. Future econometric research questions (not activated; prerequisites listed)

| Question | Theoretical mechanism | Data requirements | Methodological prerequisites |
|---|---|---|---|
| Is inward FDI in manufacturing associated with subsequent export upgrading (C29, C26)? | DME thesis (Nölke & Vliegenthart 2009); global value chains (Pavlínek 2017) | Inward FDI by NACE (held, staged); exports by product and partner (not held); FATS value added (not held) | A panel with a common period; a break-robust design across 2013; preregistration; owner approval |
| Do investment-incentive regimes (state aid approvals) precede greenfield FDI? | Competition-state politics (Drahokoupil 2009); EU state-aid control (Medve-Bálint 2014) | State-aid decisions by project (not held); FDI by purpose (greenfield; BD5, not yet compiled) | Project-level matching; event-study design with a comparison group |
| Is phantom FDI (SPE share) related to corporate tax regimes? | Damgaard et al. (2019) | SPE positions (staged); tax-rate panel (not held) | Cross-country panel; sufficiently long common years (AT/RS confidentiality) |
| Did FDI income repatriation (dividends vs reinvested earnings) respond to the 2022 energy shock? | Profit-shifting and repatriation | bop_fdi6_inc (identified, not acquired) | Descriptive first; any estimate needs a preregistered specification |

None of these is a commitment. Each would need its own preregistration and owner decision. The frozen VAR, LP and Panel LP samples are unchanged.
