# Foreign-controlled enterprises, industrial structure and production networks (inward FATS)

Core research iteration, owner brief of 2026-11-30, backlog item FDI-5. Branch `research/claude-fats-industrial-structure`, from main `d76b647`.

**Status: staged, not admitted.** Nothing under `src/data/**` or `public/research-data/**` was written. The admitted FDI store and its mirror are unchanged (sha256 `976a4b0b…59f7c`). Admission needs an owner decision on `admission_proposal.json`.

Labels: **[official]** verified official evidence · **[admitted]** existing admitted Atlas observations · **[staged]** new staged observations · **[computed]** descriptive results · **[limitation]** · **[proposal]**.

## 1. Executive summary

- **[official]** Eurostat publishes inward FATS for all ten Atlas countries from reference year 2021 (`fats_activ`, `fats_ctrl`, EBS Regulation 2019/2152). For 2008–2020 the historical tables (`fats_g1a_08`, `fats_g1b_08`, Regulation 716/2007) cover the nine EU countries but not Serbia. 2003–2007 (NACE Rev. 1.1) is a sparse reference layer. The backlog identifiers `fats_g1a_08` and `fats_activ` are current; the successor relation is a legal and population break, not a revision.
- **[staged]** 14 archived responses produce 702,964 observations (611,625 with a value; 87,930 confidential). A bounded candidate store of 269,447 observations (7.5 MB) is proposed for admission.
- **[computed]** In 2024, foreign-controlled enterprises were 1.3–4.7 % of enterprises (Poland 0.3 %, flag `d`). They accounted for 12–28 % of persons employed, 18–50 % of value added and 22–53 % of net turnover in the business economy. Value-added shares exceed employment shares in every country.
- **[computed]** In manufacturing value added (2024), the foreign-controlled share is highest in Slovakia (70.8 %), Romania (67.7 %), Hungary (63.6 %) and Czechia (59.9 %), and lowest in Germany (26.9 %). Serbia is at 53.7 %. In motor vehicles and other transport equipment (C29_C30) it is 86–94 % in CZ, SK, HU, RO and RS.
- **[computed]** Germany is the largest controlling economy by foreign-controlled employment in every Atlas country except Germany itself (2024: AT 47 %, HU 30 %, CZ 30 %, SK 24 %, PL 20 %, RO 19 %, RS 17 %, HR 17 %, SI 15 %). The United States is the second single controlling economy in PL, CZ, SK, HU and RS and the first in Germany (18 %); Austria is second in SI and HR, France in RO, Switzerland in AT. China (excluding Hong Kong) reaches 8.2 % in Serbia and ≤ 2.1 % elsewhere; South Korea 3.8 % in Slovakia and 3.2 % in Hungary.
- **[computed]** FDI and FATS diverge where pass-through capital is large. Hungary's inward FDI position was 115–205 % of GDP in 2020–2024, but 53–58 % excluding SPEs. Foreign-controlled enterprises accounted for 40.6–46.5 % of business-economy value added in the same years (FATS 2020; EBS 2021–2024). Luxembourg holds 25.6 % of Hungary's inward position as immediate investor (2023) but controls enterprises with 0.6 % of foreign-controlled employment. The United States is the ultimate investor for 43.9 % of the position and controls 12.3 % of foreign-controlled employment.
- **[limitation]** Poland's FATS population is restricted (2008–2022, ≈ 62–66 % of SBS employment) and every Polish cell carries Eurostat flag `d`. No common *eligible* year therefore exists for any group containing Poland, including the Visegrád four. Eurostat's own published share (`egi_em1`) has an unflagged population change for Poland in 2020 (31.8 % → 20.1 %).

None of these findings is a ranking, a score or a causal statement. They describe where enterprise activity is under foreign control, not why, and not with what effect.

## 2. Verified official dataset inventory

Full metadata is in `dataset_metadata.json` (generated from the archived dataflows and content constraints) and `source_inventory.json`.

| Dataset | DOI | Layer | Years | Atlas countries missing | Last data update | Use |
|---|---|---|---|---|---|---|
| `fats_activ` | 10.2908/FATS_ACTIV | ifats_ebs | 2021–2024 | — | 2026-10-08 | core |
| `fats_ctrl` | 10.2908/FATS_CTRL | ifats_ebs | 2021–2024 | — | 2026-10-08 | controlling economies (total) |
| `fats_g1a_08` | 10.2908/FATS_G1A_08 | ifats_fats | 2008–2020 | RS | 2023-11-03 | core |
| `fats_g1b_08` | 10.2908/FATS_G1B_08 | ifats_fats | 2008–2020 | RS | 2023-11-03 | controlling economies (total) |
| `fats_g1a_03` | 10.2908/FATS_G1A_03 | ifats_pre2008 | 2003–2007 | HR, RS | 2011-10-19 | reference only |
| `egi_em1`, `egi_va1` | 10.2908/EGI_EM1, EGI_VA1 | egi_ratio | 2008–2023 | RS | 2026-05-28 | Eurostat shares |
| `sbs_ovw_act` | 10.2908/SBS_OVW_ACT | sbs_ebs | 2021–2024 | — | 2026-09-30 | population check |
| `sbs_na_sca_r2` | 10.2908/SBS_NA_SCA_R2 | sbs_hist | 2005–2020 | — | 2024-03-01 | population check |

Institution: Eurostat; national data are compiled by the national statistical institutes. Statistical unit: the enterprise (Council Regulation (EEC) No 696/93). Control: UCI holding > 50 % of voting power. Release: 23 months after the reference year. Flags observed: `C` confidential, `d` definition differs, `b` break, `p` provisional, `u` low reliability, `e` estimated. No revision flag (`r`) occurs.

## 3. Coverage

- Ten-country matrix: `coverage_matrix_ten_country.md` (shares by country × year for the headline series and the controlling-economy coverage). The long matrix is `coverage_matrix.csv`: 22,320 rows, country × layer × variable × NACE × control group × year, with state (`published` 17,912, `provisional` 342, `confidential` 444, `unavailable` 3,622), flag, reason and comparability.
- Historical coverage: 2008–2020 for nine EU countries (Croatia 2008 confidential, 2009 absent), 2021–2024 for all ten, and 2003–2007 partially for seven countries.
- Industry coverage: 48 EBS codes and 46 historical codes; detail in `results/industry_foreign_control_reference_years.csv` (2024 and 2020).
- Controlling-economy coverage: `results/controlling_economy_coverage.csv`. The 12 priority economies are published for every country (other than the reporting country itself) in 2021–2024. In 2008–2020 they are published for the nine EU countries with scattered confidential years (CN_X_HK, KR, JP in SI, HR, SK).
- Observation counts with a value, by country: DE 67,185 · AT 70,212 · PL 63,003 · CZ 65,148 · SK 63,200 · HU 70,167 · SI 63,314 · HR 58,833 · RO 72,256 · RS 18,307.

## 4. Principal descriptive findings (all **[computed]**, reference years explicit)

**Employment and value added (business economy).** Two framework layers, not joined:

| Country | Employment 2020 (excl. K) | Employment 2024 (EBS) | Value added 2020 | Value added 2024 |
|---|---:|---:|---:|---:|
| Germany | 12.8 | 12.0 | 19.1 | 17.7 |
| Austria | 21.0 | 18.1 | 26.0 | 24.0 |
| Poland (flag d) | 30.9* | 20.7* | 37.2* | 30.8* |
| Czechia | 28.5 | 27.2 | 42.3 | 39.1 |
| Slovakia | 28.3 | 27.6 | 45.8 | 49.8 |
| Hungary | 24.8 | 23.4 | 46.5 | 41.5 |
| Slovenia | 23.4 | 22.3 | 27.8 | 27.4 |
| Croatia | 17.0 | 20.1 | 27.5 | 29.6 |
| Romania | 28.9 | 27.5 | 42.5 | 40.9 |
| Serbia | — | 21.3 | — | 35.8 |

\* not eligible for cross-country comparison. The 2020→2024 columns are different populations; differences are not changes.

**Hungary and the Visegrád countries.** In 2008–2020, Hungary's foreign-controlled share of value added peaked at 52.7 % (2014) and was 46.5 % in 2020. In manufacturing it was 60–70 %, and in motor vehicles (C29) 92–96 %. Slovenia's manufacturing share rose from 23 % (2008) to 38 % (2020) and Croatia's from 15 % to 31–38 %; these are country histories inside one framework. Slovakia's manufacturing share is the highest of the ten in both layers. In 2024, German-controlled enterprises account for 53 % of foreign-controlled employment in Hungarian C29_C30 and Japanese-controlled enterprises for 9 %.

**Industries (2024, persons employed).** Foreign-controlled shares are lowest in construction (4–8 %) and energy in AT, SI, HR and RS (1–5 %). They are highest in C29_C30 (79–89 % in PL, CZ, SK, HU, RO and RS), C27 electrical equipment (63–83 % in PL, CZ, SK, HU, RO, RS, SI) and C26 electronics (61–88 % in CZ, SK, HU, RO). `C27` is a broad category and says nothing specific about battery manufacturing.

**FDI vs FATS.** `results/fdi_fats_side_by_side.csv` shows, per country and year, FDI positions (% GDP, total and excluding SPEs, manufacturing MIO EUR) beside FATS shares. Where SPE positions are small (CZ, SK, PL, SI, HR, RO) the excluding-SPE ratio equals the total; Hungary and Austria are where the two FDI views separate. `results/counterpart_vs_controlling_economy.csv` puts immediate and ultimate FDI counterparts beside FATS controlling economies. NL and LU are large immediate investors but small controllers, and DE and US are larger as controllers than as immediate investors.

## 5. Statistical comparability decisions

See `comparability_assessment.md` and `methodological_framework.md` §3. In brief:
1. Shares are computed only within one table, year, NACE code and additive variable, with a positive denominator.
2. Cross-country eligibility requires no `d` flag and a population match with SBS within 2 % (parent section for groupings SBS does not publish).
3. There is no splice across 2007/2008 or 2020/2021.
4. There is no GDP or national-accounts denominator.
5. FDI and FATS are side by side only.

Common eligible years: EU eight excluding Poland: 2010–2020 and 2021–2024. Groups with Poland: none.

## 6. Source rights and acquisition evidence

`rights_assessments.json`, `raw/evidence/evidence_manifest.json`. The host is `ec.europa.eu`: registered, automation allowed, robots.txt checked 2026-11-30. Requests were sequential, one per resource; the exact counts are recorded. The Eurostat copyright notice was read and archived as a text capture (sha256 `0596793f…`; the HTML response itself is not archived because it embeds per-request client data): reuse is authorised with acknowledgement and disclosure of modification. The third-country commercial exception does not apply, because Serbia is a candidate country. No third-party notice was found on the datasets. The global rights registry was not changed, and no publisher was contacted.

## 7. Staged research store and admission proposal

- `scripts/fats-research/acquire-eurostat-fats.mjs`: acquisition (`--offline` rebuild; `--check` verifies hashes). Raw responses, dataflows and content constraints with SHA-256 are in `raw/manifest.json`. The full staged store goes to the gitignored `.tmp-fats/fats_staged_observations.json` (272 MB, rebuilt on demand).
- `scripts/fats-research/analyze-fats.mjs`: all `results/*`, the coverage matrix and `dataset_metadata.json` (`--check` verifies reproducibility).
- `scripts/fats-research/build-fats-store.mjs`: the candidate store `.tmp-fats/candidate/fats_observations.json`, columnar, 269,447 records, sha256 `3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a`, 7,483,954 bytes (`--check` compares with the proposal).
- `scripts/fats-research/validate_fats.py`: independent validator (Python standard library).
- `admission_proposal.json`: unit `eurostat-fats`, scope, exclusions, exact raw hashes and acceptance conditions. Status `proposed_not_approved`.

## 8. Codex handoff

`codex_handoff.md`: series identifiers, selectors, cross-country and industry comparisons, controlling-economy tables, missing-data presentation, disclosures and deep links for the existing surfaces only.

## 9. Limitations and blocked cases

`gaps_and_future_research.md` §A–B (FATS-1 … FATS-8): the Poland population, Serbia before 2021, the 2020/2021 break, confidentiality in detailed cells, R&D not acquired, Korea only in total-economy tables, and gaps in the NACE Rev. 1.1 layer. National statistical offices were not investigated (host decisions needed).

## 10. Econometric research readiness

`gaps_and_future_research.md` §D. Five questions are assessed for dependent and explanatory variables, controls, coverage, endogeneity, measurement and identification. None is ready for estimation. No estimator was activated, and no VAR, LP or Panel LP input or output changed.

## 11. Validation (commands and results, 2026-11-30)

| Command | Result |
|---|---|
| `node scripts/fats-research/acquire-eurostat-fats.mjs --check` | pass: 702,964 records from 14 archived responses, hashes verified |
| `node scripts/fats-research/analyze-fats.mjs --check` | pass: result files reproducible |
| `node scripts/fats-research/build-fats-store.mjs --check` | pass: 269,447 records, sha256 matches proposal |
| `python3 -I scripts/fats-research/validate_fats.py` | pass: 15/15 checks (no client IP or session token in the raw archive; hashes; independent decoding of all 702,964 records; counts; units; framework separation; confidentiality; shares; FATS/SBS denominator and flag-d eligibility; common periods; candidate store; proposal hashes; FDI store invariance; frozen boundaries) |
| repository gate | see section 12 |

While it was being written, the validator found three discrepancies, all in the validator itself:
1. A unit rule treated `VAL_OUT_MEUR` as a V-code.
2. It did not apply the documented positive-denominator rule, and a two-decimal rounding tie needed a tolerance.
3. It fell back to the parent section where SBS withholds a cell; the documented rule allows the fallback only where SBS doesn't publish the code at all.

The validator was corrected to the documented rules. The analysis was not changed to make it pass.

A post-commit security review found that the archived HTML of the Eurostat copyright notice embedded per-request client data (the requesting IP address and a portal session token). Before any push, it was replaced by a text capture of the page content; the original response hash is kept in the evidence manifest. A validator check now fails on any IP address or session token in the raw archive.

The 2008–2020 identity check was also first double-counted, because the WORLD cells are repeated in `fats_g1b_08`. It was corrected to the canonical tables: 6 exceptions, not 12.

## 12. Repository validation

Recorded in the final report of this iteration (`pnpm lint`, `pnpm typecheck`, `pnpm build:site`, `pnpm release:validate`, `pnpm tooling:test`, `pnpm data-coverage:validate`).
