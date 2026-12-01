# Methodological framework — product-level merchandise trade

Research-stage framework for the staged layer in this directory. The rules below are enforced by
`scripts/trade-structure-research/analyze-trade.mjs` and re-derived independently by `validate_trade.py`.

## 1. Concepts that stay separate

| Concept | What the statistic measures | Source in the Atlas | What it does not measure |
|---|---|---|---|
| Gross merchandise trade | Statistical value of goods crossing the reporter's statistical border (exports FOB-type, imports CIF-type) | Comext DS-059341 / DS-059366 / DS-059328 (staged); UN Comtrade TOTAL network (admitted) | Production, value added, ownership, profit |
| Domestic production | Output of resident producers | not in this layer (PRODCOM DS-059358 exists, not acquired) | — |
| Domestic / foreign value added in exports | Value-added origin of gross exports | not acquired (FIGARO `naio_10_fcp_*`, `naio_10_fgte`; OECD TiVA) — readiness only | — |
| Intermediate / final / capital goods | End-use classification of traded products | BEC Rev. 4 categories (published); SNA-class grouping reference only | Actual use by the buyer |
| Re-exports | Goods exported without substantial transformation | not separable in Comext annual tables; quasi-transit and customs-warehouse rules differ by trade system | — |
| Foreign enterprise control | Enterprises whose ultimate controlling unit is non-resident (> 50 %) | admitted FATS store | Exports of those enterprises |
| FDI financial positions | Cross-border direct investment claims (≥ 10 %), immediate or ultimate counterpart | admitted FDI store | Enterprise activity or trade |

Gross exports do not measure domestic production or domestic value added. A trade relationship does not establish causal
industrial dependence. Aggregate trade and aggregate FATS cannot identify the exports of foreign-controlled enterprises; no
trade value is attributed to them (Eurostat's trade-by-enterprise-characteristics tables, e.g. `ext_tec09`, are the only
official route and are not part of this layer).

## 2. Reporter, partner and valuation

* **Reporter**: the country compiling the statistics (Comext code; Serbia = `XS`, Greece = `GR`).
* **Partner** (Eurostat `ext_go_detail_sims`): last known destination for exports; country of origin for extra-EU imports;
  member state of consignment for intra-EU imports. Serbia's national metadata does not state its import partner rule.
  Consequence: an EU reporter's imports of goods produced in China but consigned from another member state are recorded
  with that member state as partner; China's import share is therefore a share by origin of extra-EU imports plus nothing
  of intra-EU consignments. It is not a share by country of production of all imports.
* **Country of ultimate enterprise control** (FATS) and **FDI counterpart** are different partner concepts.
* **Aggregates**: `WORLD`, `INT_EU27_2020`, `EXT_EU27_2020` are published aggregates. They are never added to member
  partners and member partners are never summed to replace them. `WORLD = INT_EU27_2020 + EXT_EU27_2020` holds exactly in
  the probe of all ten reporters (2002–2025).
* **Valuation**: statistical value; exports FOB-type, imports CIF-type; euro at current prices (Eurostat conversion).
  Product-level trade balances therefore contain the CIF/FOB difference.
* **Trade system**: EU statistics follow the special trade system (Community concept). Serbia transmits the special trade
  system to Eurostat from January 2010 and publishes nationally on the general trade system; Serbian Comext years
  2005–2009 are kept but are not cross-country comparable.

## 3. Classification and vintage

* HS chapter / heading / subheading values in DS-059341 use the CN valid in the reference year. Editions: HS2002 (2002–2006),
  HS2007 (2007–2011), HS2012 (2012–2016), HS2017 (2017–2021), HS2022 (2022–2025). Each observation carries its edition.
* Chapter-level time series cross edition changes. No official chapter-level correspondence weights are applied and no code is
  spliced. Subheadings that exist only from a given edition (e.g. `870380` from HS2017) start in that year; earlier years are
  absent, not zero. Residual subheadings (`850780`) change content when a new subheading is created.
* CPA 2.2 values are Eurostat's conversion of the CN. BEC Rev. 4 values use Eurostat's BEC-IND codes. CPA, BEC, HS and SITC
  are never mixed in one calculation.
* Official correspondences that are one-to-many or many-to-many are not used for allocation in this task; where a
  product-to-industry bridge is needed the official CPA dataset is used instead of an Atlas mapping.

## 4. Missing, confidential and zero

Comext disseminates no observation flags. Confidential trade is moved by the reporter to not-elsewhere-specified codes
(HS `XX` codes and chapter 99, CPA `X` codes, BEC `XXX`), so product cells can understate trade that exists. These codes are
kept as published and never redistributed. An absent cell means no recorded or no disseminated trade; it is never shown as
zero and never reconstructed from totals. Comext does publish some explicit zeros (4,940 cells in the staged acquisition,
4,297 of them net mass); these are kept as published. All acquired reference years (≤ 2025) are final under Eurostat's revision policy
(data final by October of the following year); later revisions remain possible and are recorded by the dataset update
timestamp (13 November 2026 for all three datasets).

## 5. Denominators and gates

* **Product share of exports/imports**: product value ÷ published TOTAL of the same query, reporter, partner WORLD, flow,
  year and indicator. TOTAL > 0.
* **Partner share of a product**: partner value ÷ published WORLD value of the same product, query, reporter, flow, year.
  Selected partners are never normalised to 100 %.
* **HS2 gate (per reporter-year-flow)** for cross-country use (observed maxima: chapter-sum gap 0.024 %, Slovakia imports
  2002; chapter 99 4.35 %, Poland imports 2022 — the gate excludes only Serbia 2005–2009):
  1. product identity: |Σ chapters (01–97, 99) − TOTAL| ≤ 0.5 % of TOTAL (checks that the chapter list is complete);
  2. unallocated trade: chapter 99 ≤ 5 % of TOTAL (limits the understatement of chapter shares);
  3. comparable trade system (Serbia ≥ 2010).
  Failing rows remain available as within-country descriptive values with the reason.
* **Common periods** are years in which every member of a group passes the gate for the flow; calendar overlap is not enough.

### Why the network's 95 % threshold is not transferred unchanged
The admitted TOTAL network uses eligible partner coverage ≥ 95 % because its metrics are computed over *all* partners. The
product layer acquires a partner *selection* (23 countries plus aggregates); selected countries cover 62–92 % of WORLD for
TOTAL goods in gate-eligible reporter-years (58 % for Serbia 2009). Only 85 of 5,214 reporter-year-flow-product
combinations reach 95 %. For a selection, the partner HHI is only bounded:

`HHI_lower = Σ s_i²` (unselected trade spread infinitely thin) and `HHI_upper = Σ s_i² + 2·s_max·r + r²` (all unselected
trade `r` added to the largest partner), capped at 1.

With `r ≤ 0.05` the interval is at most `0.1·s_max + 0.0025` wide, which is the statistical justification for using a 95 %
coverage condition for a *point* value. Above that residual the results publish only the interval. Product concentration
over HS chapters uses the same construction, with `r` = chapter 99 plus any negative identity residual.

## 6. Descriptive measures

| Measure | Formula | Inputs |
|---|---|---|
| Product share | `X_ip / X_i,TOTAL` | same query |
| Partner share | `X_ipk / X_ip,WORLD` | same query |
| Product trade balance | `X_ip − M_ip` (EUR) | same query; FOB vs CIF |
| Product concentration | interval above over chapters 01–97 | same query |
| Structural change | `½ Σ_p |s_p,t − s_p,t0|` (dissimilarity index) | chapter shares; editions recorded |
| RCA, EU27 reference | `(X_ip / X_i) / (Σ_EU27 X_gp / Σ_EU27 X_g)` | `hs2_eu27_reference`: 27 member-state reporters, all present |
| Specialisation, Atlas-10 reference | same with the ten Atlas reporters (all gate-eligible) | bilateral queries, partner WORLD |
| RSCA | `(RCA − 1)/(RCA + 1)` | transformation |

The EU27 reference includes intra-EU exports and, for member states, the reporter itself (Germany accounted for 22.99 % of EU27
exports in 2025, which pulls its index towards 1; `reporter_share_of_eu27_exports_pct` is published with every row). Neither
reference is the world economy; a world-reference RCA needs world exports by product, which no registered and rights-cleared
source provides in this task (see `rights_assessments.json`). Composite dependence scores, rankings and attractiveness
indices are not constructed.

## 7. FDI and FATS integration

Integration tables place observations side by side for the same reporter and reference year: CPA product trade (Comext),
foreign-controlled employment and value-added shares (admitted FATS store, with the accepted strict / parent-qualified /
within-country classification) and inward FDI positions by activity (admitted FDI store, immediate counterpart, all
entities). The EBS FATS layer combines C29 and C30; CPA 29 and 30 are shown as separate rows next to it. No ratio between
FDI, FATS and trade is computed and no export is assigned to foreign-controlled enterprises. Controlling economies (FATS),
FDI counterparts and trade partners are shown as four separate relationships.

## 8. What is not done

No estimator, regression, VAR, LP or panel model; no forecast; no causal language; no residual estimate of confidential
cells; no averaging of reporter and mirror values; no sums of aggregates with members; no splice across HS editions or
across the Serbian trade-system change; no world-RCA label on a regional reference.
