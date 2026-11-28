# FDI and investment-structure research layer — core research iteration (2026-11-28)

Branch `research/claude-fdi-core-2026-11-28`, baseline `main` = `6eb314b9919771d69701eed71aea881698253618`.
Scope: the ten Atlas countries (DE, AT, PL, CZ, SK, HU, SI, HR, RO, RS).

**Status of everything in this folder**

| Item | Status |
|---|---|
| Eurostat FDI data (9 queries, 5 tables) | **Admitted 2026-11-28** (owner: "Proceed every step you listed") as `src/data/fdi/` through the new refresh unit `eurostat-fdi`. The run is `eurostat-fdi-20261128`: offline, byte-identical to the staged responses, ledger entry 10, exact-hash record in `docs/legal-security/data_refresh_amendments.json`. It has no public export yet (Codex, with the UI). |
| Descriptive results (`results/`) | Implemented and reproducible (`--check` modes). These are research outputs. |
| 58 thematic event reviews | **Merged 2026-11-28** into `src/lib/research-themes/event_mappings.json` (amendment `fdi-core-research-2026-11-28`). 147 of 578 events are now reviewed. |
| `fdi_inflow` display relabel | **Not applied here.** The dictionary route regenerates `src/data/indicators/indicators.json`, which UI amendments may never cover. The display-layer change is frontend work, specified in `codex_handoff.md`. |
| Serbia national FDI (NBS) | **Blocked**: `www.nbs.rs` is manual-reading only, with an unresolved robots answer; not read. |
| Econometric work | None activated. Frozen VAR, LP, Panel LP and formal samples are untouched. |

## 1. Research questions this layer can now address

1. How inward and outward FDI **positions** (stocks) and **flows** developed in each country from 2013 (BPM6), with 2008–2012 shown separately under BPM5/BD3.
2. How much of each country's inward FDI is routed through **special-purpose entities** and how the picture changes when SPEs are excluded (Eurostat's own non-SPE ratios).
3. How the **immediate** partner structure (e.g. NL, LU) differs from the **ultimate investing economy** where countries report it (DE, AT, CZ, HU, RO).
4. How the **instrument** composition (equity, reinvested earnings, debt) differs across countries and years, including the weight of reinvested earnings in inward flows.
5. Which **activities** (NACE Rev. 2) hold inward FDI, and how that compares with manufacturing's share of GDP.
6. Which years allow a **common-period comparison** for all ten countries, and which do not (confidentiality).

These are descriptive questions. No result here identifies the effect of a policy, an event or FDI itself.

## 2. Official evidence acquired

All data come from the Eurostat dissemination API on `ec.europa.eu`, a registered automated host, with one request per query. The responses are archived in `raw/` and their SHA-256 values are in `raw/manifest.json`. The full inventory with DOIs and timestamps is in `source_inventory.json`.

| Table | DOI | Framework | Data update | Used for |
|---|---|---|---|---|
| bop_fdi6_pos | 10.2908/BOP_FDI6_POS | BPM6/BD4 | 2026-11-18 | positions: aggregates, partner (immediate and ultimate), activity |
| bop_fdi6_flow | 10.2908/BOP_FDI6_FLOW | BPM6/BD4 | 2026-11-18 | flows: aggregates incl. reinvested earnings, partner, activity |
| bop_fdi6_ind | 10.2908/BOP_FDI6_IND | BPM6/BD4 | 2026-11-18 | Eurostat ratios: % of GDP (total and excluding SPEs), rate of return |
| bop_fdi_pos_r2 | 10.2908/BOP_FDI_POS_R2 | BPM5/BD3 | 2015-07-16 | historical positions 2008–2012 |
| bop_fdi_flow_r2 | 10.2908/BOP_FDI_FLOW_R2 | BPM5/BD3 | 2015-07-16 | historical flows 2008–2012 |

I read the methodology page `bop_fdi6_esms.htm` (SHA-256 `74ad1116908b78b11bb2905f1339260504fc996afdcefc0666065164478f6b31`, 2026-11-28). It establishes the following facts, which this layer relies on:

- Series under the current methodology start with reference year 2013 and are "not directly comparable" with earlier data; data under the old BD3/BPM5 methodology end in 2012.
- Eurostat disseminates FDI under the **directional principle**. The **asset/liability principle** is the IMF standard presentation for BOP/IIP.
- Geographic allocation follows the **immediate** counterpart. Positions by **ultimate investing economy** are voluntary.
- SPE data are published separately. Confidential cells are suppressed, including secondary suppression.
- Revisions normally cover the last four reference years. Partner and activity detail is released at T+23 months.
- BD5 and BPM7 are "planned to be applied starting from 2029".
- Serbia reports to Eurostat as a candidate country.

## 3. Statistical concepts kept apart

| Concept | How it is recorded (never converted) |
|---|---|
| Flows vs positions | separate tables (`measure: flow / position`) |
| Inward vs outward | `fdi_item` DI__* (in the reporting economy) / DO__* (abroad) → `direction` |
| Assets vs liabilities, asset/liability vs directional | `stk_flow` ASS/LIAB → `presentation: asset_liability`; NI/NO → `directional` (net inward / net outward). The published identity NI = LIAB − ASS and NO = ASS − LIAB holds in **1,568 of 1,570** testable cells. The two exceptions are Serbia's 2015 outward flows, kept as published. |
| Equity, reinvested earnings, debt | positions: F5 equity (includes accumulated reinvestment), FL debt; flows: F5A equity other than reinvested earnings, F5B reinvestment of earnings, FL debt. The components sum to the totals wherever all are published. |
| Immediate vs ultimate | `counterpart` (positions only; ultimate reported by DE, AT, CZ, HU, RO) |
| SPEs | `entity` TOTAL / SPE; Eurostat ratios TOTAL / NSPE |
| Negative values | kept with their sign. A negative directional inward flow is net disinvestment or reverse investment exceeding new investment, as published. |
| Confidentiality and flags | `obs_flag` and `status` (confidential, not_for_publication, provisional, missing_cannot_exist); value `null` for withheld cells; nothing filled |

**Definitional finding.** The admitted Atlas indicator `fdi_inflow` is `stk_flow=LIAB, fdi_item=DI__D__F`. That is the liabilities of resident direct-investment enterprises under the asset/liability principle. It is not the directional net inward flow, and it is not total direct-investment liabilities, because reverse liabilities under DIA are excluded. Eurostat's "FDI flows in % of GDP" uses the directional net inward numerator; this was verified in 112 of 115 country-years against `nama_10_gdp`. The two measures differ substantially where reverse investment is large. Hungary 2023: liabilities −62,728 m EUR versus directional −35,094 m EUR. The canonical label "FDI 流入" should state which presentation it uses (see `codex_handoff.md`).

**Reconciliation.**
- The staged liability flows equal the admitted single-vintage layer in all 119 cells.
- Against `observations.json`: 21 cells are equal and 16 have been revised by Eurostat since admission. These revisions are the vintage hold the owner kept on 2026-11-11.
- For 9 canonical cells that are `null` (pending), Eurostat now publishes a value.
- Nothing was written to either store (`results/reconciliation_atlas_fdi_inflow.csv`).

## 4. Coverage and comparability (summary; full matrix in `results/coverage_matrix_ten_country.md`)

- **BPM6, 2013–2025:** inward and outward positions and flows exist for all ten countries.
  - Austria withholds positions in 2017–2018 and 2020–2023, and flows in 2017–2021.
  - Serbia withholds positions in 2016–2021 and 2024.
  - Slovakia withholds 2019 positions.
  - Czechia withholds flows in 2023 (inward) and 2023–2024 (outward).
  - Romania withholds its gross asset/liability positions in most years but publishes directional positions.
- **Common years for all ten countries:**
  - inward and outward positions: 2013–2015 and 2025;
  - inward flows: 2013–2016, 2022, 2024 and 2025.
  - For the nine EU countries, positions also cover 2016 and 2024.
  - Eurostat's position-to-GDP ratio is available for all ten only in 2025, because Serbia's ratio starts in 2023.
- **2008–2012 (BPM5/BD3):** directional positions and flows exist for the nine EU countries. Austria and Hungary carry the Eurostat flag "definition differs". Hungary's 2012 BD3 inward position (78.2 bn EUR) and its 2013 BPM6 position (178.5 bn EUR, of which SPE liabilities 113.4 bn) show the framework and SPE break (`results/framework_break_2012_2013.csv`). These are two layers, never a series.
- **Before 2008:** no Eurostat FDI table for these countries is disseminated in the API. The BPM5 NACE Rev. 1 tables are no longer listed. Earlier history would need national central-bank archives, which are not registered hosts.

## 5. Descriptive results (all reproducible; see `results/`)

The figures are Eurostat's or are computed within one table, year and selection.

- **Inward position, % of GDP, 2025 (Eurostat):** HU 89.4, HR 72.3, RS 69.8, CZ 66.6, SK 47.2, AT 40.5, PL 38.9, RO 35.2, SI 33.8, DE 27.5. These values are listed as data, not as a ranking. Excluding SPEs, Hungary is 53.1, and Austria 40.1 (in 2013 Austria was 66.7 total versus 42.5 excluding SPEs). In the other countries with a 2025 non-SPE ratio, the difference is ≤ 0.9 points; Romania's non-SPE ratio ends in 2020.
- **Outward position, % of GDP, 2025:** HU 59.7, AT 57.5, DE 46.7, CZ 23.0, SI 16.7, HR 11.5, RS 7.2, PL 4.2, SK 3.9, RO 2.5. Hungary's outward position is largely SPE-related: SPEs hold 131.2 bn of 176.0 bn EUR net outward in 2024 (75%).
- **SPE share of DIRE liabilities (positions):** Hungary 54% (2013) and 63% (2024); Austria 35% (2013). It is 0–1.2% in DE, PL, CZ, SK, SI, HR and RS.
- **Negative directional inward flows:**
  - Hungary: 2013, 2015, 2018 and 2023–2025;
  - Austria: 2013, 2015, 2016 and 2025;
  - Slovakia: 2013, 2014 and 2020;
  - Germany: 2014; Slovenia: 2013.
- **Reinvested earnings:** reinvested earnings are a large part of inward flows in 2024: Poland 13.6 of 14.8 bn EUR, Czechia 8.0 of 8.6 bn, Hungary 13.0 bn against a total of −59.7 bn.
- **Immediate versus ultimate investor, inward positions 2024:**
  - Czechia: NL 16.6% → 3.0%, LU 16.2% → 3.3%, DE 13.9% → 24.7%.
  - Hungary: LU 27.9% → 1.3%, NL 12.8% → 1.3%.
  - Germany: DE 0% → 9.5% (round-tripping), US 12.7% → 25.0%.
  - Austria: DE 31.4% ultimate (the immediate DE cell is confidential).
- **Activity of inward positions (resident enterprise):**
  - Manufacturing holds about 25–34% of inward positions in PL, CZ, SK, SI and RO (2024), compared with a 13–20% manufacturing share of GDP.
  - In Hungary manufacturing holds 21.4% and financial activities 58%. In Germany it is 6.1%, with financial 44%; head-office (M70) and holding-company (K642) allocation shifted between 2013 and 2019.
  - Activity shares therefore reflect holding structures and classification practice, not only where production happens.

## 6. Literature and methodological foundations (verified links)

**Standards**
- IMF, *Balance of Payments and International Investment Position Manual*, 6th ed. (BPM6), 2009: https://www.imf.org/external/pubs/ft/bop/2007/bopman6.htm. It is the framework of the 2013+ Eurostat series and defines the asset/liability presentation.
- IMF, BPM7, released 20 March 2025 (press release 25/072): https://www.imf.org/en/News/Articles/2025/03/20/pr25072-imf-and-statistical-community-release-new-global-standards-for-macroeconomic-stats. It is not yet applied; Eurostat plans BD5/BPM7 from 2029, which will create a further break.
- OECD, *Benchmark Definition of FDI*, 4th ed. (BD4), 2008: https://www.oecd.org/en/publications/oecd-benchmark-definition-of-foreign-direct-investment-2008_9789264045743-en.html. It covers the directional principle, SPE criteria and the ultimate investing economy.
- OECD, BD5, 2025: https://www.oecd.org/en/publications/oecd-benchmark-definition-of-foreign-direct-investment-fifth-edition_7f05c0a3-en. It adds pass-through funds, FDI by purpose (greenfield, extension) and ultimate host economy; this informs the future-research list.
- Eurostat, ESMS `bop_fdi6`: https://ec.europa.eu/eurostat/cache/metadata/en/bop_fdi6_esms.htm (read, digest above).

**Comparative political economy and FDI in CEE**
- Nölke & Vliegenthart (2009), "Enlarging the Varieties of Capitalism: The Emergence of Dependent Market Economies in East Central Europe", *World Politics* 61(4): 670–702, https://muse.jhu.edu/article/316716. The FDI-dependence thesis motivates the inward-position, equity and manufacturing-share comparisons and the CZ/HU/PL/SK focus.
- Bohle & Greskovits (2012), *Capitalist Diversity on Europe's Periphery*, Cornell UP, https://muse.jhu.edu/book/68294. Its typology of embedded neoliberal (Visegrád), neoliberal and neocorporatist (Slovenia) economies explains why Slovenia and the South-East (HR, RO, RS) are compared separately rather than ranked.
- Drahokoupil (2009), *Globalization and the State in Central and Eastern Europe: The Politics of FDI*, Routledge, https://www.routledge.com/Globalization-and-the-State-in-Central-and-Eastern-Europe-The-Politics/Drahokoupil/p/book/9780415466035. The "competition state" and investment-incentive politics frame how policy events are linked to FDI only as hypotheses (class C).
- Medve-Bálint (2014), "The Role of the EU in Shaping FDI Flows to East Central Europe", *JCMS* 52(1): 35–51, doi:10.1111/jcms.12077. It covers EU state-aid approval of incentive schemes and motivates the partner (EU vs extra-EU) structure.
- Pavlínek (2017), *Dependent Growth: Foreign Investment and the Development of the Automotive Industry in East-Central Europe*, Springer, doi:10.1007/978-3-319-53955-3. It motivates the NACE C29/C29_C30 activity rows and their comparison with the motor-vehicle export share.
- Javorcik (2004), "Does FDI Increase the Productivity of Domestic Firms?", *AER* 94(3): 605–627, https://econpapers.repec.org/RePEc:aea:aecrev:v:94:y:2004:i:3:p:605-627. Spillover questions need firm-level data that the Atlas does not hold, which is listed as unsupported.
- Damgaard, Elkjaer & Johannesen (2019), "What Is Real and What Is Not in the Global FDI Network?", IMF WP 19/274, https://www.imf.org/en/Publications/WP/Issues/2019/12/11/what-is-real-and-what-is-not-in-the-global-FDI-network. On phantom FDI through SPEs (NL, LU), it is the reason SPE and ultimate-investor views are shown beside totals, and why Hungary and Austria totals are not read as productive investment.

Only the bibliographic facts above were checked (title, venue, year, abstract-level argument). No claim in this layer depends on a finding of these works beyond their stated framing.

## 7. Limitations and unresolved gaps

See `gaps_and_future_research.md`. The main items are:
- No common BPM6 series before 2013, and no FDI before 2008.
- Confidentiality in AT, RS, RO, SK and CZ.
- Serbia's national NBS series is unverified.
- Ultimate-investor data exist for five countries only.
- Activity shares are sensitive to holding-company classification.
- No project-level link from announced investment to BOP flows.
- BPM7/BD5 will introduce another break around 2029.

## 8. Next core research task (recommendation)

Admission and the review merge are done. Next, review the 431 remaining macro, fiscal and regional events in the same way. The highest-value data addition after admission is Eurostat **inward FATS** (`fats_g1a_08` 2008–2020 and `fats_activ` from 2021: foreign-controlled enterprises, employment and value added by NACE; not yet checked for coverage or rights). It measures the real activity of foreign affiliates and would answer questions FDI positions cannot.

## Reproduce

```bash
node scripts/fdi-research/acquire-eurostat-fdi.mjs --check
```
```bash
node scripts/fdi-research/analyze-fdi.mjs --check
```
```bash
node scripts/research-themes/validate-staged-reviews.mjs
```
```bash
node scripts/fdi-research/build-fdi-store.mjs --check
```
