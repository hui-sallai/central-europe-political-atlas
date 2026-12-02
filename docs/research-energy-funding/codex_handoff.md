# Codex handoff: energy dependency and EU funding (integration into existing surfaces only)

**Status (2026-12-03):** both stores are admitted (runs `eurostat-energy-20261202`, `eu-funding-20261202`) and mirrored:
- `public/research-data/energy_observations.json` and `eu_funding_observations.json`: byte-identical to the stores.
- `public/research-data/energy_funding_attribution.json`: publishers, terms, notices, stage rules and per-extract access dates.

The presentation (item C) is **approved in principle** (owner: "批准展示") for Codex to implement from this handoff. Any UI
that shows these data must show that attribution. Do not change `scripts/export-research-data.mjs` (exact-hash exporter
pin `862b34c6…`).

**Data.** Runtime code reads only the admitted stores:
- `src/data/energy/energy_observations.json`
- `src/data/eu-funding/eu_funding_observations.json`

and their manifests. It never reads `docs/research-energy-funding/` or `.tmp-energy/`.

**Before merge:**
- Every new or changed UI file needs its exact sha256 in a `ui_governance_amendments.json` record.
- Run `pnpm political-source-closure:validate --checkpoint`.
- Do not edit the exporter or frozen stores.

## 1. Accessors (new, read-only, `src/lib/`)

**Energy** (`atlas-energy-eurostat-store-v1`):
- `rows[i] = [table, geo, measure, product, partner, unit, values]`. The first six entries index into
  `dictionaries[column]`.
- `values[j]` belongs to `periods[j]`. `null` means the cell is not published.
- `flags["i:j"]` holds the Eurostat flag (`p` = provisional). Show it.

**Funding** (`atlas-eu-funding-store-v1`):
- `rows[i] = [source, geo, programme_period, fund, stage, measure, basis, unit, values]`.
- `periods` mixes years (`2024`), reporting cycles (`2026-08`) and the period total `2014-2020`.
- **Comparison rule:** compare or sum series only when `stage`, `basis`, `programme_period`, `unit` and `source` are
  all equal. Throw on any other aggregation. Funds may be summed within that key.

## 2. Series (ratios computed in the accessor, never stored)

| series_id | Definition | Cells | Label |
|---|---|---|---|
| `energy_import_dependency_total` / `_gas` | published % | `nrg_ind_id` TOTAL / G3000 | published |
| `energy_gic_mix` | fuel ÷ TOTAL, gross inland consumption | `nrg_bal_c` GIC, KTOE | Atlas ratio |
| `energy_self_sufficiency` | PPRD ÷ GIC | `nrg_bal_c`, KTOE | Atlas ratio |
| `electricity_mix` | fuel ÷ TOTAL gross electricity production | `nrg_bal_peh` GEP, GWh | Atlas ratio |
| `renewable_share_overall` / `_electricity` / `_heating` / `_transport` | published % | `nrg_ind_ren` | published |
| `gas_supplier_share` | partner ÷ TOTAL | `nrg_ti_gas` G3000, TJ_GCV | Atlas ratio |
| `industry_gas_share`, `industry_electricity_share` | fuel ÷ TOTAL in `FC_IND_E` | `nrg_bal_c` | Atlas ratio |
| `industry_energy_by_branch` | branch ÷ `FC_IND_E` | `nrg_bal_c` FC_IND_*_E | Atlas ratio |
| `energy_intensity` | published | `nrg_ind_ei` | published |
| `cohesion_payment_rate` | `total_net_payments` ÷ `actual_plan_eu_amt_latest_adop` (2021–27) or ÷ `net_planned_eu_amount` (2014–20), same year | `pbbz-hmfu` / `gayr-92qh` | Atlas ratio |
| `cohesion_selection_rate`, `cohesion_declared_rate` | `decided_eu_notional` or `spent_eu_notional` ÷ `eu_amount`, same cycle | `3git-md5z` | Atlas ratio |
| `cohesion_annual_payments` | annual EU payments by fund and period | `tc55-7ysv` | published (regionalised sum) |
| `rrf_received_pc_allocation` | published % of allocation, cumulative stock | `gov_rrf_fa` NET:F2R_F4R:STK PC_ALLOC | published |
| `rrf_received_mio_eur`, `rrf_use_by_type` | published | `gov_rrf_fa`, `gov_rrf_use` | published |
| `ipa2_serbia_indicative` | indicative allocation | `commission:ipa2-isp-serbia` | published |

**Gas supplier rendering:**
- Render `NSP` (not specified) and every `*_OTH` aggregate as grey "origin not identified" segments.
- If Russia's share is 0 while unidentified origins exceed 10%, label it "not identifiable", never "0%".
- Austria (always not specified) and Poland from 2023 (regional aggregates) need the note in README §2.

## 3. Placement

- **Data Explorer:**
  - Two source groups: "Energy (Eurostat)" and "EU funding (Commission / Eurostat)".
  - Funding series are grouped by stage: allocation, project selection, declared expenditure, payment, RRF receipt,
    RRF use, IPA.
  - Every series shows its stage and basis badges: annual vs cumulative, and EU vs total eligible cost.
  - No chart may put two stages or two programme periods on one stacked axis.
- **Country research profiles:**
  - an energy card: dependency, gross inland consumption mix, electricity mix, renewables, gas suppliers 2010–2024;
  - a funding card: 2014–20 and 2021–27 payment rates side by side, never summed; RRF grants and loans received (% of
    allocation); the historic annual payments line 1989–2022.
  - **Serbia:** the energy card is in full. The funding card shows only IPA II 2014–2020 by year, the four Interreg
    VI-A programmes (labelled "programme allocation shared with the partner Member State"), and "Cohesion / RRF: not
    applicable".
- **`energy_dependency_transition` workspace:**
  - The defined-but-missing indicators become available: generation mix, renewables share, energy intensity, gas by
    supplier.
  - Show these beside the admitted price series and the FIGARO and FATS panels for C20, C23 and C24, using the crosswalk
    in README §4.
  - Use separate panels, with no correlation or regression.
- **`eu_funding_development` workspace:**
  - Cohesion allocations, payments and RRF disbursement series fill the matrix cells now listed as missing.
  - Keep the 27 document-level records as the event layer.
  - The `eu-rrf-funding-stages` case gains the Eurostat RRF receipt series for its seven countries.
- **Coverage matrix:** update `src/lib/research-themes/thematic_index.json` through its existing builder (data side,
  after admission) so that the energy and funding items move from missing to admitted.

## 4. Required notices

- **Source notice:** `required_notice_en` / `required_notice_zh` from `admission_proposal.json`, shown wherever the data
  appear.
- **Boundary notes (README §3), shown where they apply:**
  - stages are never added;
  - historic annual payments and cumulative payments are different bases;
  - 2014–20 decided and spent figures are total eligible cost, not EU-only;
  - gas dependency can exceed 100% or fall below 0;
  - gas origin is as reported;
  - Interreg amounts are not Serbia's share.
- **Provisional cells:** mark cells flagged `p`. Mark the latest funding cycle (2026) as "as of acquisition".
