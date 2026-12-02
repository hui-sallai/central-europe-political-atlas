# Energy dependency and EU funding — core research (2026-12-02)

**Status:** both stores **admitted 2026-12-02** (owner: "批准纳入候选数据库", item A of
[`admission_proposal.json`](admission_proposal.json)) through the official refresh pipeline.

| Run | Admitted files | Ledger |
|---|---|---|
| `eurostat-energy-20261202` | `src/data/energy/energy_observations.json` (`71ef601f…`), `energy_manifest.json` (`1c4b60f1…`) | entry 14 |
| `eu-funding-20261202` | `src/data/eu-funding/eu_funding_observations.json` (`9f270f67…`), `eu_funding_manifest.json` (`61bbdac6…`) | entry 15 |

- **Checks:** `node scripts/energy-funding-research/refresh-admission-energy.mjs --check-admitted` and
  `node scripts/energy-funding-research/refresh-admission-funding.mjs --check-admitted`.
- **Public mirror (item B, approved 2026-12-03):** `public/research-data/energy_observations.json` and
  `eu_funding_observations.json` (byte-identical to the admitted stores) plus `energy_funding_attribution.json` (`5f1d0e04…`),
  pinned in sync record `energy-eu-funding-first-mirror`; exporter pin `862b34c6…`. Not added to the research ZIP.
- **Presentation (item C, approved in principle 2026-12-03):** Codex implements from `codex_handoff.md`; each UI file needs
  an exact-hash approval before merge.

Baseline: `df1b524` (accepted release). The branch closes the open energy-mix, gas-by-supplier, cohesion-payment,
RRF-disbursement and IPA items recorded in `docs/research-themes/development_backlog.json` (B) and in
`docs/v20-thematic-research-2026-11-17.md` (themes `energy_dependency_transition` and `eu_funding_development`).

## 1. Sources and reproducibility

| Layer | Source (host) | Tables / datasets | Raw archive |
|---|---|---|---|
| Energy | Eurostat (ec.europa.eu, registered) | `nrg_bal_c`, `nrg_bal_peh`, `nrg_ind_ren`, `nrg_ind_id`, `nrg_ti_gas`, `nrg_ind_ei` | `raw/eurostat/` (gzip + manifest) |
| RRF | Eurostat government finance statistics | `gov_rrf_fa`, `gov_rrf_use` | `raw/eurostat/` |
| Cohesion | Cohesion Open Data Platform (cohesiondata.ec.europa.eu, registered 2026-12-02, automated through `/resource/` only) | `tc55-7ysv`, `gayr-92qh`, `99js-gm52`, `pbbz-hmfu`, `3git-md5z`, `njgb-mwca` | `raw/cohesion/` (server-side SoQL aggregates; query URL stored) |
| Serbia IPA | Commission strategy paper C(2018) 5064 (enlargement.ec.europa.eu, registered 2026-12-02, manual reading) | Annex 1, indicative allocations | `ipa_serbia_records.json` (figures + document SHA-256; PDF not retained) |

Commands:
- `node scripts/energy-funding-research/acquire-eurostat.mjs --check`
- `node scripts/energy-funding-research/acquire-cohesion.mjs --offline`
- `node scripts/energy-funding-research/build-funding-store.mjs --check`
- `node scripts/energy-funding-research/analyze.mjs`

Each rebuilds from the archive byte for byte. Hashes are in `store_summary.json`, and the findings are in
`results/findings.json`.

| Candidate store | Cells | Series | Bytes | Years |
|---|---|---|---|---|
| `energy_observations.json` (`atlas-energy-eurostat-store-v1`) | 212,849 | 6,143 | 1,031,443 | 1990–2024 (renewables 2004–2025) |
| `eu_funding_observations.json` (`atlas-eu-funding-store-v1`) | 16,281 | 2,277 | 664,444 | 1989–2026 |

**Coverage.** Every energy table covers all ten Atlas countries, Serbia included, for 1990–2024. Exceptions:
energy intensity starts in 1995 (Germany 1991), renewables start in 2004 and run to 2025 (Serbia to 2024).
Eurostat flags 18 energy cells as provisional (`p`), and the store keeps those flags. The RRF tables cover the nine
Member States for 2020–2025. Cohesion coverage:
- historic annual payments: 1989–2022, by fund and programme period;
- 2014–2020: payments 2014–2026 and implementation 2014–2023;
- 2021–2027: payments 2022–2026 and implementation snapshots 2023-06 to 2026-08.

Serbia has no cohesion or RRF series; these are **not applicable**, not zero.

## 2. Findings (descriptive; shares are Atlas calculations unless Eurostat publishes the percentage)

**Import dependency** (published, % of gross available energy, 2024):

| | DE | AT | PL | CZ | SK | HU | SI | HR | RO | RS |
|---|---|---|---|---|---|---|---|---|---|---|
| Total | 66.8 | 53.3 | 45.7 | 39.3 | 53.5 | 48.9 | 46.4 | 59.9 | 30.4 | 40.8 |
| Gas | 91.6 | 77.3 | 78.7 | 84.2 | 91.6 | 65.7 | 99.5 | 69.2 | −0.5 | 88.2 |

Gas dependency can exceed 100% or fall below 0. It is net imports over gross available energy, so storage
injections, re-exports and the 2023–24 Romanian surplus move it. In 2022 it peaked at 149% in Austria and 137% in Slovakia.

**Supplier composition** (`nrg_ti_gas`, country of ultimate origin as reported, TJ GCV). In 2021 and 2024:
- **Russia's share:**
  - Germany: 66% → 0;
  - Romania: 78% → 0;
  - Czechia: 100% → 31%;
  - Hungary: 95% → 74%;
  - Slovakia: 69% → 76%;
  - Serbia: 100% → 96%.
- **Replacements:**
  - Czechia: Norway 68%;
  - Croatia: United States 60%, Algeria 17%;
  - Romania: Bulgaria 98%, as reported;
  - Hungary: Romania 19%.
- **Reporting limits:**
  - Austria reports 100% "not specified" in every year.
  - From 2023 Poland reports regional aggregates: other Europe 49%, other Near and Middle East 16% and not specified 22%.
  - Slovenia reports Austria, and Romania reports Bulgaria. These are border or trading countries, not production origins.
  - A zero Russia share in these cases means *not identified*, not *none*.

**Energy mix and production:**
- **Gross inland consumption, 2024:** solid fossil fuels remain large in Serbia (41%), Poland (33%) and Czechia (25%).
  Nuclear supplies 30% in Slovakia, 22% in Slovenia, 20% in Czechia and 17% in Hungary.
- **Domestic production as a share of consumption fell 2000→2024:**
  - Poland 88% → 54%;
  - Serbia 86% → 58%;
  - Czechia 75% → 57%.

**Electricity generation, 2010 → 2024:**
- **Germany:** wind 6% → 27%, solar 2% → 15%, nuclear 22% → 0.
- **Poland:** solid fossil 87% → 54%.
- **Hungary:** solar 0 → 24%.
- **Croatia:** wind 1% → 17%.
- **Serbia:** still 62% solid fossil.
- **Renewable share of electricity, 2025:** Austria 91%, Croatia 59%, Germany 58%, Czechia 19%.

**Industrial energy exposure, 2024:**
- **Gas share of industrial final energy use:** 37% in Slovenia, 35% in Germany, 33% in Austria and 31% in Czechia.
  In Romania it fell from 43% in 2010 to 30%.
- **Energy-intensive branches** (iron and steel, chemicals, non-metallic minerals, non-ferrous metals, paper) use 71%
  of Slovakia's industrial energy and 47% of Hungary's.
- **FIGARO link (gross exports at basic prices, not value added):** energy-intensive industries (C17, C19, C20, C23,
  C24) account for 17% of Austria's 2024 gross exports, 16% of Germany's, 9% of Czechia's and 9% of Hungary's.

**EU funding, kept by stage and period:**
- **2014–2020 cohesion funds** (ERDF, CF, ESF, YEI): cumulative EU payments by 2026 reach 98.9–100% of the net planned EU
  amount in every Atlas Member State.
- **2021–2027 cohesion funds** (ERDF, CF, ESF+, JTF), payments as a share of the current plan in 2026:
  - Czechia 42%, Romania 41%, Slovakia 36%, Poland 33%;
  - Hungary 21%, the lowest.
- **2021–2027 project selection** (EU notional, August 2026): Romania 112% (over-selection), Czechia 99%, Hungary 57%.
  Declared expenditure is 18–40%.
- **RRF funds received by general government, end-2025** (Eurostat `PC_ALLOC`, % of allocation):
  - grants: Austria 84%, Croatia 82%, Czechia 71%, Germany 65%, Romania 47%, Poland 38%, Hungary 2%;
  - loans: Slovenia 99%, Czechia 68%, Poland 59%, Romania 55%, Hungary 20%.
- **Serbia:** IPA II indicative allocation of EUR 1,539.1 million for 2014–2020, about 180–256 million a year. Four
  2021–2027 Interreg VI-A programmes with Bulgaria, Croatia, Hungary and Romania carry IPA amounts. These are programme
  allocations shared with the Member State, not Serbia's share.

## 3. Statistical boundaries

- **Funding stages are never summed or netted:**
  - allocation (planned EU amount);
  - project selection (eligible cost of selected operations: total, or EU notional);
  - declared expenditure;
  - EU payment (net pre-financing plus interim; cumulative or annual);
  - RRF receipt by government (ESA transactions and stocks);
  - RRF use.
  Each series carries `stage` and `basis`.
- **Historic payments are a different basis from the 2014–2020 cumulative payments.** Annual payments
  (`tc55-7ysv`, regionalised from programme payments) do not equal the cumulative series. For Czechia's 2014–2020
  programmes, the annual payments to 2022 sum to €19.9 bn. The cumulative payments at end-2022 are €21.7 bn including
  EAFRD, or €19.2 bn excluding it. The two are never compared or spliced.
- **Coverage of the historic series:** it includes EAFRD, EMFF and FEAD, and its last year is 2022. It contains no
  pre-accession funds (PHARE, ISPA, SAPARD), so Member States show 0 before accession.
- **The 2014–2020 implementation table** (`99js-gm52`) reports decided and spent amounts as total eligible cost, EU plus
  national. Its planned amount is EU only. These are different measures, and no ratio is formed between them.
- **RRF in Eurostat** records funds received by general government under ESA 2010. These are not Commission payment
  decisions. They are a complement to the 27 admitted funding-stage records in `eu_funding_records.csv`, not a replacement.
- **Energy units:** balances are in KTOE, electricity in GWh, gas imports in TJ GCV. A ratio is formed only within one
  table and one unit.

## 4. Connections to admitted layers

- **Prices:** energy prices `nrg_pc_204` and `nrg_pc_205` and monthly HICP energy are already admitted. The handoff
  shows supplier composition and dependency beside them, without any regression.
- **FATS / FDI / FIGARO crosswalk:**

| Energy branch | NACE |
|---|---|
| `FC_IND_IS_E` (iron and steel) | C24 |
| `FC_IND_CPC_E` (chemical and petrochemical) | C20–C21 |
| `FC_IND_NMM_E` (non-metallic minerals) | C23 |
| `FC_IND_PPP_E` (paper, pulp and printing) | C17–C18 |
| `FC_IND_FBT_E` (food, beverages and tobacco) | C10–C12 |
| `FC_IND_MAC_E` (machinery) | C25–C28 |
| `FC_IND_TE_E` (transport equipment) | C29–C30 |

  Branch boundaries follow the energy balance definitions. They are close to, but not identical with, the NACE sections.
- **Event cases:** `cz-repowereu-energy-transition` and `eu-rrf-funding-stages` gain the RRF receipt series and
  2021–2027 cohesion stages for their countries.

## 5. Gaps (added to the backlog as ENERGY-1…3 and FUND-1…4)

- **ENERGY-1:** the origin of gas imports is unidentifiable for Austria (all "not specified") and for Poland from 2023
  (regional aggregates). Border-country reporting applies to Slovenia, Romania and Croatia.
- **ENERGY-2:** there are no oil or coal imports by origin, and no monthly gas data.
- **ENERGY-3:** Serbia has no 2025 renewable share.
- **FUND-1:** historic annual payments end in 2022, and there is no annual payment flow for 2021–2027, only cumulative
  snapshots.
- **FUND-2:** there are no pre-accession funds before Member State accession.
- **FUND-3:** there are no Commission RRF payment decisions as a series. The scoreboard serves data through an
  interactive engine, which is not used.
- **FUND-4:** IPA III (2021–2027) has no country envelope. Serbia's annual action programmes and IPA payments are not
  acquired.

The one-row request to the cohesion API made during the host check, before registration, is recorded in the admission proposal.
