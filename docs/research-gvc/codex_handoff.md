# Codex handoff — FIGARO value-added layer (integration into existing surfaces only)

**Status (2026-12-02):** the store is admitted (run `eurostat-figaro-gvc-20261202`):
- `src/data/gvc/gvc_figaro_observations.json`;
- `src/data/gvc/gvc_manifest.json`, which holds the sources, rights conditions, bilingual disclosure and semantics.

The public mirror is approved and published (2026-12-02):
- `public/research-data/gvc_figaro_observations.json`: byte-identical to the store.
- `public/research-data/gvc_figaro_attribution.json`: Eurostat citation, table codes and per-query access times.

Any UI that shows these data must show that attribution. The presentation (item C) is **approved in principle** for
Codex to implement from this handoff. Runtime code never reads `docs/research-gvc/` or `.tmp-gvc/`. Do not change
`scripts/export-research-data.mjs` (exact-hash exporter pin `541aa382…`).

Every new or changed UI file needs its exact sha256 in a `ui_governance_amendments.json` record before merge. Run
`pnpm political-source-closure:validate --checkpoint` before reporting. Do not edit the exporter or the frozen stores.

## 1. Accessor (new, read-only, `src/lib/`)

- **Decode:** `rows[i] = [table, geo, indicator, nace_r2, counterpart, unit, values]`.
  - The first six entries are indexes into `dictionaries[column]`.
  - `values[j]` belongs to `periods[j]`; `null` means the cell is not published.
- **Stable id:** `table:geo:indicator:nace_r2:counterpart:unit:period`.
- **Units differ:** `fgte` is MIO_EUR and the value-added tables are THS_EUR. Convert before any ratio.
- **Labels and definitions:** take them from `labels` and `tables[*].definition` (Eurostat English). Chinese translations are Atlas translations.

## 2. Series (ratios computed in the accessor, never stored)

| series_id | Definition | Source cells | Label |
|---|---|---|---|
| `gvc_backward`, `gvc_forward`, `gvc_participation` | published % of gross exports | `fggvcm` PTP_B / PTP_F / PTP | published |
| `gvc_dva_share` | DVA ÷ gross exports, by exporting industry and importer | `fgdm` THS_EUR ÷ (`fgte` MIO_EUR × 1000); total industry uses published `fgdm` PC_GRSEXP | Atlas ratio (except total) |
| `gvc_fva_origin_share` | FVA from origin *o* ÷ gross exports, by exporting industry | `fgfoem` (c_imp TOTAL) ÷ `fgte` TOTAL importer | Atlas ratio |
| `gvc_final_use_destination_share` | DVA absorbed by final use in *d* ÷ DVA in all foreign final use | `fgdf` | Atlas ratio |
| `gvc_gross_destination_share` | gross exports to *d* ÷ total gross exports | `fgte` | Atlas ratio, labelled **gross** |
| `gvc_partner_exposure_gdp` | published % of GDP | `fgtex` PC_GDP (TOTAL industry) | published |
| `gvc_dva_final_use_gdp` | published % of GDP | `fgdf` PC_GDP, destination TOTAL | published |

## 3. Placement

- **Data Explorer:**
  - a "Value added (FIGARO)" source group beside Comext, with gross and value-added series in separate groups;
  - the table, unit and Atlas-ratio badge on every series;
  - no chart that sums FIGARO and Comext values or shows them on one axis.
- **Country research profiles:**
  - backward and forward participation, 2010–2024;
  - the FVA origin bar (DE, other EU, CN, US, JP, KR, RU, rest);
  - gross vs value-added destination for DE, the rest of the EU, US and CN;
  - Serbia shows only exposure to the EU27, with the coverage note from README §2.
- **Trade and production-network research:**
  - value-added origin links (`fgfoem`) as a separate layer, titled "value-added origin", not "trade";
  - the existing Comext network stays gross.
- **Industrial-policy workspaces (automotive, electronics, batteries):**
  - C29, C26 and C27 DVA share and FVA by origin, beside the FATS foreign-control shares and FDI positions for the same NACE code (crosswalk in README §5);
  - separate panels, with no correlation or regression.

## 4. Required notices

- **Source notice:** `required_notice_en` / `required_notice_zh` from `admission_proposal.json`, shown wherever the data appear.
- **Concept notes (README §4), shown wherever they apply:**
  - value added is not gross trade;
  - `fgte` covers goods and services at basic prices, unlike Comext;
  - DVA + FVA leaves an unpublished residual;
  - industry rows are by exporting industry (`fgdm`, `fgfoem`, `fgte`) or by industry of origin (`fgdf`, `fgtex`).
- **Latest year:** 2024 is marked as a first estimate.
