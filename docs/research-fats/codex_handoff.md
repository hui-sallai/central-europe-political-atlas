# Codex handoff — inward FATS layer (integration into existing surfaces only)

For the Data Explorer, the ten country research pages, the FDI and production networks workspace (`fdi_production_networks`) and existing industrial-structure views. No new dashboard, report system or standalone workspace. Do not implement before the owner admits the store.

## 0. Preconditions

1. **Not admitted.** The candidate store is `.tmp-fats/candidate/fats_observations.json` (sha256 in `admission_proposal.json`). After approval it becomes `src/data/fats/fats_observations.json` through the refresh unit `eurostat-fats`. Runtime code must never read `docs/research-fats/` or `.tmp-fats/`.
2. Read the store through a new read-only accessor in `src/lib/` (display-only, like `thematicResearch.ts`). A public export `public/research-data/fats_observations.json` needs its own exact-hash record (pattern of the FDI mirror approval).
3. The store is columnar: `columns`, `dictionaries`, `rows`. Decode a row as `columns[i] in dictionaries ? dictionaries[columns[i]][row[i]] : row[i]`. Stable id: `query_id:geo:period:nace:indicator_code:(c_ctrl or NA)`.

## 1. Series identifiers (computed in the accessor, never stored as new data)

| series_id | Layer | Numerator | Denominator | Variable codes | Unit |
|---|---|---|---|---|---|
| `fats_foreign_share_enterprises` | ebs / fats | `c_ctrl` WRL_REST / WRL_X_REP | WORLD (same query, cell set) | ENT_NR / V11110 | % |
| `fats_foreign_share_employment` | ebs / fats | as above | as above | EMP_NR / V16110 | % |
| `fats_foreign_share_value_added` | ebs / fats | as above | as above | AV_MEUR / V12150 | % |
| `fats_foreign_share_turnover` | ebs / fats | as above | as above | NETTUR_MEUR / V12110 | % |
| `fats_foreign_controlled_<variable>` | ebs / fats | WRL_REST / WRL_X_REP level | — | same | NR or MIO_EUR |
| `fats_controlling_economy_share_<variable>` | ebs / fats | single economy | WRL_REST / WRL_X_REP | EMP / VA | % of foreign-controlled |
| `egi_foreign_share_employment` / `_value_added` | egi | as published | — | EMP_PC / AV_PC | % (Eurostat) |

Implement the share rule exactly as `scripts/fats-research/analyze-fats.mjs` (`foreign_control_shares.csv` is the reference output for tests): positive denominator; eligibility = no `d` flag on either cell **and** population check `matches_sbs` or `matches_sbs_parent_section` (2 % tolerance against `sbs_ebs_totals` / `sbs_hist_totals`).

## 2. Surfaces

**Data Explorer**
- New group "外资控制企业 (FATS)". Selectors: variable (企业数 / 从业人员 / 增加值 / 营业额), NACE (business-economy total, C, and the published divisions or groupings), layer (2008–2020 / 2021+), country.
- Never draw one polyline across 2020→2021. Show two segments with a break marker and the note: "2021 年起依据欧盟商业统计条例（EBS），总体范围包含金融、房地产等部门，与 2008–2020 年不可连成一条序列".
- Ineligible shares are drawn with the existing hatched/flagged style and a tooltip giving the reason (`d`: "定义不同（Eurostat 标记 d）"; population: "该表企业总数与 SBS 总数相差超过 2%").
- Confidential cells: hatched no-data, tooltip "保密 / confidential". Never 0.
- Cross-country views offer only the years in `results/common_periods.json` (`eligible_common`) for the selected group; other years are shown per country.

**Country research pages** — block "外资控制企业的经济活动":
- Latest year: foreign-controlled shares of enterprises, employment, value added, turnover (business economy and manufacturing), each with year, layer and flags.
- Top controlling economies by employment from `fats_ctrl` (latest year), with the share of the foreign-controlled total; withheld economies listed as "保密".
- Poland: always show the note "2008–2022 年 FATS 总体仅覆盖部分企业（约为 SBS 从业人员的 62–66%），所有单元标记为 d；2023 年起总体与 SBS 一致".
- Serbia: "仅有 2021 年起的数据（Eurostat fats_activ）".

**FDI and production networks workspace**
- Add a "资本 vs 控制" panel: for the same reference year, FDI inward position (% GDP, total and excl. SPE, from the admitted FDI store) next to foreign-controlled employment and value-added shares. Two separate scales; no ratio; label "FDI 为跨境金融头寸（≥10% 表决权、直接对手方）；FATS 为最终控制者（>50%）下的企业活动".
- Counterpart vs controller table from `results/counterpart_vs_controlling_economy.csv` logic: immediate FDI, ultimate FDI (DE, AT, CZ, HU, RO only) and FATS employment share per economy.
- Industry rows C26, C27, C28, C29/C29_C30, C20 with the caveat "C27 为电气设备大类，不等同于电池制造；行业汇总不代表某一企业或项目".

**Refresh history panel**: map store kind `fats` to "annual" in `src/lib/refreshProvenance.ts` (frozen; needs its own exact-hash UI amendment).

## 3. Deep links
`/data?group=fats&var=<emp|va|ent|turn>&nace=<code>&layer=<ebs|fats>&geo=<slug,...>`; country pages anchor `#foreign-controlled-enterprises`; workspace anchor `#capital-vs-control`. Each value's tooltip carries the observation id and the dataset DOI link.

## 4. Source and methodology disclosure (every surface)
"来源：Eurostat（fats_activ, fats_ctrl, fats_g1a_08, fats_g1b_08, egi_em1, egi_va1, sbs_ovw_act, sbs_na_sca_r2；DOI 10.2908/…，访问日期 2026-11-30）。份额由本站按同一数据表内的外资控制企业 / 全部企业计算；Eurostat 对此不承担责任。"

## 5. Must not be built
Rankings, dependency or attractiveness scores, forecasts, causal statements; shares against GDP or national accounts; splices across 2007/2008 or 2020/2021; residual estimates of confidential cells; sums of overlapping NACE codes; FDI ÷ FATS ratios; any claim about one company or project from industry aggregates.

## 6. Tests (Codex)
- No polyline spans 2020 and 2021; no polyline spans 2007 and 2008.
- A confidential cell renders as no-data; a `d`-flagged share renders flagged.
- Cross-country year options equal `eligible_common`.
- Accessor shares equal `foreign_control_shares.csv` for a sample of 200 rows.
- `pnpm ui-language:qa` passes for all new text.
