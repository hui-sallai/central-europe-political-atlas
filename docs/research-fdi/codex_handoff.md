# Codex handoff — FDI research layer (integration into existing surfaces only)

This handoff is for the Data Explorer, the country research pages and the existing FDI thematic workspace (`fdi_production_networks`). It does not propose new report systems, document managers or standalone workspaces.

## 0. Preconditions

1. The owner approves `admission_proposal.json`. Until then, nothing here may read `docs/research-fdi/` from runtime code: it is staged research output, not platform data.
2. After approval, the admitted store is `src/data/fdi/fdi_observations.json`, written by the refresh unit `eurostat-fdi`. UI code reads it via a new read-only accessor in `src/lib/` (display-only, like `thematicResearch.ts`).

## 1. Canonical identifiers (from `results/series_catalogue.json`)

| series_id | Presentation | Unit | Notes for display |
|---|---|---|---|
| fdi_inward_position / fdi_outward_position | directional (NI / NO) | MIO_EUR | headline stock series |
| fdi_inward_flow / fdi_outward_flow | directional | MIO_EUR | negative values = net disinvestment, show the sign |
| fdi_inward_position_equity / _debt | directional | MIO_EUR | composition |
| fdi_inward_flow_equity_ex_re / _reinvested_earnings / _debt | directional | MIO_EUR | composition; reinvested earnings are imputed |
| fdi_dire_liabilities_flow | asset/liability (LIAB × DI) | MIO_EUR | **same definition as the admitted `fdi_inflow`** |
| fdi_dire_liabilities_position / fdi_dia_assets_position | asset/liability | MIO_EUR | gross stocks |
| fdi_dire_liabilities_position_spe | asset/liability, SPE only | MIO_EUR | SPE intensity |
| fdi_inward/outward_position_pct_gdp, fdi_inward/outward_flow_pct_gdp, fdi_inward_position_pct_gdp_nspe, fdi_inward_rate_of_return | Eurostat ratios | PC_GDP / PC | use as published; never recompute |
| fdi_*_bmd3 | BPM5/BD3, directional | MIO_EUR | 2008–2012 only; separate layer |

## 2. Observation schema (each record in the store)

`id, layer (bpm6_fdi | bpm6_fdi_indicator | bmd3_fdi_reference), framework, table, query_id, measure (position|flow|ratio), country_slug, geo, period (YYYY), frequency, presentation (directional|asset_liability), side (assets|liabilities|net_inward|net_outward|net), direction (inward|outward), instrument (total|equity|equity_excluding_reinvested_earnings|reinvested_earnings|debt_instruments|equity_and_reinvested_earnings|other_capital), entity (TOTAL|SPE|NSPE|null), counterpart (immediate|ultimate|null), nace_r2, partner, indicator, unit, value (number|null), obs_flag, status (official|provisional|confidential|not_for_publication|missing_cannot_exist|official_flagged), codes{stk_flow,fdi_item,post,indic_bp,counterp}, provenance{raw_file,raw_sha256,dataset_updated_at}`.

## 3. Required additions to existing surfaces

**Data Explorer**
- Add the core series above as an FDI group.
- A presentation selector (directional / asset-liability) and an entity selector (all entities / excluding SPEs, where Eurostat publishes it).
- Withheld cells use the existing hatched no-data style, with "保密 / confidential" or "不公开 / not for publication" in the tooltip. Never 0.
- The BPM5/BD3 2008–2012 values appear only as a separate, differently styled segment with a break marker at 2013 and the note: "2013 年前后采用不同方法（BPM5/BD3 与 BPM6/BD4），不能连成一条序列".
- A comparison across countries offers only the common periods from `results/summary.json` (`common_periods`); other years show per country.

**Country research pages**
- A "外国直接投资结构" block: inward and outward position (% of GDP, Eurostat); SPE share; equity/debt split; the latest partner structure (immediate, plus ultimate where published: DE, AT, CZ, HU, RO); the top activities.
- Each value carries its year and status.
- Hungary and Austria show the non-SPE ratio next to the total by default.

**FDI thematic workspace (`fdi_production_networks`)**
- Replace "FDI stocks, outward FDI, partner/industry FDI, FDI excluding SPEs: not held" with the admitted series once approved.
- Keep `fdi_inflow` rows as they are, and add the directional series as a separate layer.
- Event chronologies (after the staged reviews are merged) show class labels A–E as today. Announcements, permits, loans and acquisitions are never plotted as FDI values.

**Label correction (display only, no data change)**
- `fdi_inflow` "FDI 流入" → "直接投资负债净发生额（资产/负债原则）/ Direct investment liabilities, net incurrence (asset/liability principle)".

## 4. Unsupported functionality (must not be built)

- Rankings, composite FDI "attractiveness" scores, forecasts or causal statements.
- A single series spliced across 2012/2013.
- Summing project or announced amounts with BOP flows.
- Recomputing Eurostat ratios with another GDP.
- Filling withheld cells, for example as world minus partners.
- Showing NBS national figures (not admitted).
- Sector "effects" from activity shares.

## 5. Tests to add (Codex)

- The UI never renders bmd3 and bpm6 points in one polyline.
- A withheld cell renders as no-data.
- Common-period comparisons list only years in `common_periods`.
- The `fdi_inflow` label shows the asset/liability wording.
- `pnpm ui-language:qa` passes for all new text.
