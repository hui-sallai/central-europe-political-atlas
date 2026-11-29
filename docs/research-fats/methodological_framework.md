# Methodological framework: foreign-controlled enterprises and industrial structure

Status labels used in all FATS documents: **[official]** verified official evidence; **[admitted]** existing admitted Atlas observations; **[staged]** new staged observations (not admitted); **[computed]** descriptive results computed here; **[limitation]** unresolved limitation; **[proposal]** proposed future implementation.

## 1. Concepts kept apart

| Concept | Definition used | Source | Atlas layer |
|---|---|---|---|
| Foreign direct investment (FDI) | Cross-border financial relationship in which an investor holds ≥ 10 % of the voting power; positions, flows and income, recorded at the immediate counterpart unless "ultimate investing economy" is stated | OECD BD4 (2008); IMF BPM6 (2009); Eurostat `bop_fdi6` **[official]** | admitted FDI store `src/data/fdi/` **[admitted]** |
| Foreign ownership | Any equity share held by non-residents, at any threshold. Not measured as such by either layer | — | not held |
| Foreign control | An institutional unit controls an enterprise when it holds, directly or indirectly, more than half of the voting power or shares (or otherwise determines its general policy) | Eurostat FATS metadata `fats_sims` §3.4 **[official]** | staged FATS layer **[staged]** |
| Foreign-controlled affiliate (enterprise) | Enterprise resident in the compiling country over which an ultimate controlling institutional unit (UCI) not resident in that country has control | EBS Regulation (EU) 2019/2152; `fats_sims` §3.4 **[official]** | `c_ctrl` = `WRL_REST` (EBS) / `WRL_X_REP` (2008–2020) |
| Ultimate controlling institutional unit (UCI) | The unit at the top of the affiliate's chain of control, not controlled by another unit; its residence gives the "country of control" | `fats_sims` §3.4 **[official]** | single-economy `c_ctrl` codes |
| Immediate investment counterpart | The first foreign counterpart of the FDI relationship (often a holding in NL, LU, CY) | BD4 | FDI `counterp=IMM` **[admitted]** |
| Ultimate investing economy (FDI) | Economy of the investor at the top of the ownership chain in FDI position statistics; only DE, AT, CZ, HU, RO report it | BD4; FDI layer | FDI `counterp=ULT` **[admitted]** |
| Actual enterprise activity | Enterprises, persons employed, turnover, value added at factor cost, output, personnel costs, investment of resident enterprises | SBS/FATS | **[staged]** |
| Announced investment projects | Company or government announcements of planned investment | thematic layer (class C) | never mixed with FATS or FDI values |

FATS describes the *activity of resident enterprises* by the residence of their ultimate controller. FDI describes *financial claims across borders*. A country can show large FDI positions with modest foreign-controlled activity (pass-through capital, SPEs) and vice versa (reinvested earnings, intra-group debt, valuation). Neither layer measures the other, and no conversion ratio between them is computed.

## 2. Research questions and what the evidence supports

| Q | Question | Supported descriptively? | Outputs |
|---|---|---|---|
| A | Share of enterprise employment in foreign-controlled enterprises | Yes: 9 EU countries 2008–2020, 10 countries 2021–2024 (Poland flagged) | `results/foreign_control_shares.csv`, `coverage_matrix_ten_country.md` |
| B | Share of value added and turnover | Yes, same coverage | same |
| C | Industries with high foreign control | Yes, for published NACE codes; detail limited by confidentiality | `results/industry_foreign_control_reference_years.csv` |
| D | Manufacturing, motor vehicles, electronics, electrical equipment, machinery, chemicals | Yes at NACE division level; groupings differ between frameworks (C29 and C30 vs C29_C30) | same |
| E | Foreign-controlled activity vs BOP FDI stocks | Side by side only, same reference year, no ratio | `results/fdi_fats_side_by_side.csv` |
| F | Controlling economies in each country's enterprise structure | Yes: full partner list for the business-economy total; 34 economies by industry | `results/controlling_economy_structure.csv` |
| G | Which comparisons are defensible | Decided per cell by the share rule below | `results/common_periods.json`, `comparability_assessment.md` |

## 3. Share rule (applied in `scripts/fats-research/analyze-fats.mjs`, re-derived in `validate_fats.py`)

A foreign-controlled share is computed only as foreign-controlled ÷ all enterprises where both come from the **same Eurostat table, query, country, reference year, NACE code and additive variable**. That guarantees the same statistical unit (enterprise), population, industry definition, geography, accounting framework and publication vintage. The all-enterprise denominator must be positive (value added can be negative).

A share is **eligible for cross-country comparison** only if, in addition:
1. neither cell carries Eurostat flag `d` ("definition differs"); and
2. the table's all-enterprise total equals the SBS total for the same code, variable and year within 2 %. For FATS groupings SBS does not publish (e.g. `C29_C30`, `C10-C12`), the parent NACE section is checked and labelled `matches_sbs_parent_section`. If SBS publishes the code but withholds it, the check fails.

Shares are never computed against GDP, national-accounts value added or another table. The NACE Rev. 1.1 layer (2003–2007) has no SBS check and is never eligible.

## 4. Statistical frameworks (never spliced)

| Layer | Legal basis | Years | Total code | Population | Tables |
|---|---|---|---|---|---|
| `ifats_ebs` | EBS Regulation (EU) 2019/2152 and Implementing Regulation (EU) 2020/1197, Table 14 | 2021–2024 | `B-S_X_O_S94` | market producers of NACE B–N, P–R, S95, S96 (incl. K and L) | `fats_activ`, `fats_ctrl` |
| `ifats_fats` | FATS Regulation (EC) No 716/2007 | 2008–2020 | `B-N_S95_X_K` | business economy B–N and S95, financial activities (K) outside the total | `fats_g1a_08`, `fats_g1b_08` |
| `ifats_pre2008` | pre-regulation collection, NACE Rev. 1.1 | 2003–2007 | `C-K_X_J` | sections C–K excluding J | `fats_g1a_03` |
| `egi_ratio` | Eurostat globalisation indicators | 2008–2023 | `B-N_S95_X_K` | foreign-controlled share of the SBS total | `egi_em1`, `egi_va1` |

Eurostat states that 2008–2020 and 2021–2023 are each comparable internally "if not indicated otherwise" (`fats_sims` §15.2.1). Additional breaks: NACE Rev. 2 from 2008 (SBS historical metadata §15.2), the statistical-unit enterprise implementation around 2018 (SBS metadata §15.2; flag `b` for DE, HU, PL 2018), and the EBS change in 2021.

## 5. Theoretical foundation (bibliographic facts verified; no finding below depends on these works beyond their stated argument)

- **Dependent market economies.** Nölke & Vliegenthart (2009), *World Politics* 61(4): 670–702: East Central European economies rely on transnational corporations for capital, technology and corporate control. FATS measures the "corporate control" leg directly; FDI measures the capital leg.
- **Foreign-led development and regime diversity.** Bohle & Greskovits (2012), *Capitalist Diversity on Europe's Periphery*, Cornell UP: Visegrád "embedded neoliberal", Baltic neoliberal and Slovenian neocorporatist regimes. This motivates reading Slovenia, Croatia, Romania and Serbia as separate cases, not as positions on one scale.
- **FDI-led growth models.** Ban & Adăscăliței (2020), "The FDI-led Growth Regimes of the East-Central and the South-East European Periphery", CBDS Working Paper 2020/2, Copenhagen Business School. Export-led growth driven by foreign-controlled manufacturing.
- **Global value chains.** Gereffi, Humphrey & Sturgeon (2005), "The governance of global value chains", *Review of International Political Economy* 12(1): 78–104, doi:10.1080/09692290500049805. Governance forms (hierarchy, captive, relational, modular, market) cannot be observed in FATS; only the control share of activity can.
- **Integrated peripheries and supplier linkages.** Pavlínek (2017), *Dependent Growth*, Springer, doi:10.1007/978-3-319-53955-3; Pavlínek (2018), *Economic Geography* 94(2): 141–165, doi:10.1080/00130095.2017.1393313. The automotive rows (C29, C29_C30) are motivated by this work; FATS does not show supplier linkages.
- **Multinational enterprise control.** Dunning & Lundan (2008), *Multinational Enterprises and the Global Economy*, 2nd ed., Edward Elgar. The distinction between ownership, control and the location of value creation.
- **Investment and industrial policy.** Drahokoupil (2009), *Globalization and the State in Central and Eastern Europe*, Routledge; Medve-Bálint (2014), *JCMS* 52(1): 35–51, doi:10.1111/jcms.12077. Incentive regimes are hypotheses for future event-linked research only.
- **Phantom FDI.** Damgaard, Elkjaer & Johannesen (2019), IMF WP 19/274. Explains why NL/LU loom large as immediate FDI counterparts but small as countries of control.
- **Measurement manuals.** Eurostat, *Foreign AffiliaTes Statistics (FATS) Recommendations Manual*, 2012 edition (archived) and the *European business statistics compilers' manual for foreign affiliate statistics*, 2024 edition (KS-GQ-23-018); OECD (2005), *Measuring Globalisation: OECD Handbook on Economic Globalisation Indicators*, doi:10.1787/9789264108103-en.

**Mechanisms vs findings.** The literature proposes mechanisms (capital dependence, transfer of control, captive value chains, incentive competition). The FATS results here are associations at country-industry-year level. They describe where foreign control of enterprise activity is high; they do not show why, and they do not estimate effects on productivity, wages or upgrading.
