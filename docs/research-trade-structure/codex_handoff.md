# Codex handoff — product-level trade layer (integration into existing surfaces only)

For the Data Explorer, the ten country research profiles, the Trade Network Workbench, the FDI and production networks
workspace and the industrial-policy / external-exposure workspaces. No new dashboard or standalone workspace.

**Status (2026-12-01):** store admitted, public mirror published on the research branch, and presentation **approved in
principle** by the owner ("批准展示"), to be implemented by Codex from this handoff. The approval does not cover any file
in advance: every new or changed UI file (`src/app/**`, `src/components/**`, `src/lib/**`) must be listed with its exact
sha256 in a new `docs/legal-security/ui_governance_amendments.json` record and approved by the owner before merge, as for
the inward-FATS presentation (`codex-inward-fats-presentation-2026-11-30`). Run `pnpm political-source-closure:validate
--checkpoint` before reporting; the deploy workflow runs it. Do not change `scripts/export-research-data.mjs` (exact-hash
exporter pin `986f0477…`) or the hash-frozen TOTAL trade network.

## 0. Preconditions

1. **Admitted 2026-12-01** (run `eurostat-comext-products-20261201`): `src/data/trade/trade_product_observations.json`
   (sha256 `f53285707e7b6386027952285e840c9d1df4fafc68f3d9ddf65af1a350d096c6`) and `src/data/trade/trade_manifest.json`
   (sources, rights conditions, bilingual disclosure). Refresh unit `eurostat-comext-products`, store kind `trade_products`,
   annual. Public mirror approved 2026-12-01: `public/research-data/trade_product_observations.json` (byte-identical to
   the store) and `public/research-data/trade_product_attribution.json` (Eurostat citation, per-extract access dates). Any
   UI that shows these data must show that attribution (source notice, dataset code, access date). Runtime code never reads `docs/research-trade-structure/` or `.tmp-trade/`. The public refresh
   history shows this run by store totals only (no per-series list), like FATS.
2. Read it through a new read-only accessor in `src/lib/` (display-only; same pattern as the FATS accessor). The admitted
   TOTAL network (`src/data/network/**`, `networkEngine.ts`, which is hash-frozen) is not changed and not merged with
   this store: different source (Comtrade USD vs Comext EUR), different partner set, different years.
3. Columnar decode: `columns[i] in dictionaries ? dictionaries[columns[i]][row[i]] : row[i]`. Stable id:
   `query_id:reporter:partner:product:flow(1|2):indicator:period`. Query-level metadata (dataset, classification,
   retrieval time, dataset update, raw digest, rights decision) is in `queries`.
4. The public mirror is approved and exporter-pinned; do not change `scripts/export-research-data.mjs` without a new exact-hash exporter approval.

## 1. Series computed in the accessor (never stored)

| series_id | Numerator | Denominator (same query) | Unit |
|---|---|---|---|
| `trade_product_share` | reporter, partner WORLD, HS chapter / strategic code / CPA / BEC code, flow | partner WORLD, product TOTAL | % |
| `trade_partner_share_of_product` | reporter, partner k, product p | partner WORLD, product p | % |
| `trade_product_balance` | exports − imports, partner WORLD | — | EUR (FOB vs CIF note) |
| `trade_product_concentration` | interval `[Σs², Σs² + 2·s_max·r + r²]` over chapters | — | index |
| `trade_partner_concentration` | same interval over the 23 selected countries; point value only when `r ≤ 0.05` | — | index |
| `trade_rca_eu27_reference` | `(X_ip/X_i)/(ΣEU27 X_gp/ΣEU27 X_g)` | `hs2_eu27_reference` | index |
| `trade_specialisation_atlas10_reference` | same with the ten Atlas reporters | bilateral queries | index |
| `trade_unit_value` | VALUE_EUR / QUANTITY_KG (strategic codes, partner WORLD) | — | EUR/kg |

Reference implementation and test fixtures: `scripts/trade-structure-research/analyze-trade.mjs` and the CSVs under
`docs/research-trade-structure/results/`.

Eligibility per reporter-year-flow: `results/product_gates_hs2.csv` (identity ≤ 0.5 %, chapter 99 ≤ 5 %, Serbia ≥ 2010).
Cross-country year selectors offer only `results/common_periods.json` (`*_eligible`) for the chosen group.

## 2. Surfaces

**Data Explorer** — new group "商品贸易结构 (Comext)":
- Selectors: reporter(s); flow (出口 / 进口); classification (HS 章 / 战略商品 HS4–6 / CPA 2.2 / BEC 第4版); product;
  partner (世界 / 欧盟内部 / 欧盟外部 / one country); year.
- HS editions: mark 2007, 2012, 2017 and 2022 on the time axis with "HS 版本变化：章节内容可能调整，未做衔接".
  Codes that start with an edition (`870380` from 2017) begin there; earlier years are drawn as no-data, never 0.
- Serbia 2005–2009: own segment, hatched, tooltip "2010 年前塞尔维亚向 Eurostat 报送的贸易制度不同，不作跨国比较".
- Ineligible reporter-years: existing hatched style + reason.
- Not-elsewhere-specified codes (chapter 99, `XX`, `XXX`) listed as "未分类（含保密贸易）" and never redistributed.

**Country research profiles** — block "商品贸易结构":
- Top 10 HS chapters of exports and imports for the latest year with share and change since 2010 (pp).
- Strategic product table (vehicles, parts, Li-ion accumulators, ICs, medicaments, energy) with value, share of total and
  shares of DE / CN / US / KR / JP; unit value only where mass is published.
- EU27-reference RCA for the top chapters with `reporter_share_of_eu27_exports_pct` beside it.
- Serbia: "数据来自 Eurostat Comext（塞尔维亚代码 XS），2010 年起为特殊贸易制度"; Croatia, Romania: pre-accession years are
  reported by the national statistical offices under the same Comext dataset.

**Trade Network Workbench** — add a product filter panel beside the existing TOTAL network, not inside it:
- When a product is chosen, show the partner table from this layer (selected partners only) with the concentration
  interval; label "合作伙伴为所选 23 个国家；未选伙伴占比 r%，集中度以区间表示".
- Never redraw the admitted network from Comext data.

**FDI and production networks workspace** — extend "资本 vs 控制" with a third column "贸易":
- CPA 20/21/26/27/272/28/29/291/293/30 export and import shares beside FATS foreign-controlled employment and value-added
  shares (strict / parent-qualified / within-country) and inward FDI positions by activity, same year, separate scales.
- Label: "贸易为商品流量（Comext CPA）；FATS 为外资控制企业的活动；FDI 为金融头寸。三者统计总体不同，不计算比率，不将出口归属于外资企业。"
- Controlling economy vs trading partner table (`results/controller_vs_trade_partner.csv` logic).

**Industrial-policy / external-exposure workspaces**:
- BEC Rev. 4 end-use shares (published categories) with China and Germany shares of each category.
- Energy commodities (2701, 2709, 2710, 2711, 2716) import partner shares with the origin/consignment note.

## 3. Deep links
`/data?tab=trade&cls=<hs2|hs46|cpa|bec4>&product=<code>&flow=<x|m>&partner=<code>&geo=<slug,...>&year=<yyyy>`;
country anchor `#trade-structure`; workspace anchor `#capital-control-trade`. Tooltips carry the observation id and the
dataset link.

## 4. Disclosure (every surface)
"来源：Eurostat（Comext DS-059341、DS-059366、DS-059328，2026-11-13 发布版本，访问日期 2026-12-01）。出口按 FOB、进口按 CIF 统计价值；伙伴国：出口为最终目的地，欧盟外进口为原产国，欧盟内进口为发货成员国。份额、差额、集中度和专业化指数为本站计算，译名为本站翻译；Eurostat 对此不承担责任。"

## 5. Must not be built
World-RCA labels; rankings; dependence, risk or attractiveness scores; forecasts; causal statements; sums of aggregates
with members; normalising selected partners or products to 100 %; residual estimates of confidential trade; averages of
reporter and mirror values; splices across HS editions or Serbia 2009/2010; attribution of exports to foreign-controlled
enterprises or to any company or project; any claim that a product chapter equals an industry (chapter 85 ≠ batteries,
chapter 87 ≠ automotive manufacturing).

## 6. Tests (Codex)
- Accessor shares equal `results/product_shares_hs2.csv` for a 500-row sample; RCA equals `specialisation_rca_reference.csv`.
- No polyline joins Serbia 2009 and 2010; edition markers present.
- Year options in cross-country views equal `common_periods.json`.
- Partner concentration shows an interval when `point_value_eligible` is false.
- Absent cells render as no-data; nothing renders as 0 unless published.
- `pnpm ui-language:qa` passes for all new text.
