# Product-level merchandise trade — research layer (bounded store admitted 2026-12-01)

Owner brief 2026-12-01 ("International trade structure, product specialisation and industrial exposure"). Research branch
`research/claude-product-trade-structure`, based on main `8ded272` (PR #15 merged; FATS store and mirror `3cd4b256…`,
FDI store and mirror `976a4b0b…`, both re-verified against production). The original research commit staged the data. The owner subsequently admitted the bounded Comext store and its public mirror. The existing TOTAL-goods network retains its original source and vintage.

**Admission (owner approval 2026-12-01, "批准纳入候选数据库").** The bounded candidate was admitted through the official refresh
pipeline as run `eurostat-comext-products-20261201` (unit `eurostat-comext-products`, store kind `trade_products`): exactly
`src/data/trade/trade_product_observations.json` (681,686 rows, sha256 `f5328570…`) and `src/data/trade/trade_manifest.json`
(sha256 `5be47083…`), rebuilt offline from the hash-pinned archive in `raw/`, plus ledger entry 12 (ledger at admission
`8dc9e261…`, plan `964b26ab…`). The raw responses stay in `raw/`; the manifest points to them. Evidence: `verification/canonical-admission-plan.json`, `verification/admission-receipt.json`.

**Public mirror (owner approval 2026-12-01, "批准公开镜像").** The owner chose one byte-identical copy rather than a
per-reporter split, approved the minimal exporter change, and chose a separate attribution file because the store carries no
Eurostat citation. `scripts/export-research-data.mjs` (pinned `986f0477…` in the admission record) now writes exactly
`public/research-data/trade_product_observations.json` (= admitted store, `f5328570…`) and
`public/research-data/trade_product_attribution.json` (`f945b072…`: source notice in English and Chinese, terms URL,
dataset codes, and the access and dataset-update time of each of the 17 extracts; no archive paths). Both are pinned in
`export_mirror_sync_records.json` (`eurostat-comext-products-first-mirror`). The FATS exporter gate now accepts the latest
owner-approved exporter pin and still requires the FATS run's own exporter approval. The v2.0 ZIP excludes the Comext mirror.

**Local presentation integration.** The Data Explorer, ten country profiles, TOTAL trade-network workbench and related research workspaces read the admitted Comext mirror on demand. See the [independent methodological checks](verification/runtime-method-corrections.md). The research branch recorded presentation approval in principle on 2026-12-01 ("批准展示"). The integration's exact presentation hashes require a separate owner decision. The store's internal `status` field keeps its research-stage
value `candidate_not_admitted` because the bytes are frozen; the attribution file states the admission.

**Correction (2026-12-01).** The admission commit `e9bf4d4` changed the governed presentation file
`src/lib/refreshProvenance.ts` (trade run summarised by store totals) without a UI approval, so the deploy checkpoint
`political-source-closure:validate --checkpoint` failed on this branch. It was never deployed. The owner then approved
that exact file (`2dba04e2…`, UI amendment `trade-refresh-history-summary-2026-12-01`); the checkpoint passes. Without the
change the refresh history would grow from 0.67 MB to 8.2 MB.

## 1. What existed and what this layer adds

The Atlas had bilateral merchandise trade only for TOTAL goods. These were UN Comtrade data in current USD for 2015–2025, with 46,151 edges, and 12 of 220 reporter-year-flows failed the 95 % gate. It also had China trade shares for 2021–2024 and a few national-accounts trade indicators. It had no product, end-use or product-by-activity breakdown and no specialisation index. Before 2015 there was no trade data at all (`source_inventory.json`).

This layer adds Eurostat Comext data for all ten reporters from one source and one release (13 November 2026):

| Query family | Dataset | Content | Cells |
|---|---|---|---|
| `hs2_bilateral_<reporter>` (10) | DS-059341 | 97 HS chapters + TOTAL; partners WORLD, intra/extra-EU27 and 23 countries; exports and imports; EUR | 1,034,483 |
| `strategic_*` (4) | DS-059341 | 38 reviewed HS4/HS6 codes + TOTAL; EUR and net mass | 427,182 |
| `hs2_eu27_reference` | DS-059341 | 27 member-state reporters, exports to WORLD, all chapters (EU27 reference) | 63,230 |
| `cpa_structure` | DS-059366 | CPA 2.2 divisions, manufacturing groups and n.e.s. codes; partners WORLD, intra/extra-EU, DE, CN, US | 238,939 |
| `bec4_enduse` | DS-059328 | BEC Rev. 4 end-use categories (nine EU reporters) | 49,348 |
| `sors_external_trade_totals` | SORS 1701IND01 | Serbian national totals (USD, general trade system), reference only | 87 records |

In total there are **1,813,182 staged cells** (1,599,591 values in EUR and 213,591 net masses in kg). None has a null value. The archive holds 18 gzip responses and 3 structures, 12 MB, all hash-pinned in `raw/manifest.json` (sha256 `23c61619…`). They were retrieved between 2026-11-30 23:01 and 23:16 UTC.

Serbia is a Comext reporter under the code `XS`. Its data run from 2005, and it has transmitted the special trade system since 2010. All ten countries are therefore covered on one statistical concept, with no Comtrade and no mirror substitution.

## 2. Principal descriptive findings (exports, partner WORLD, share of TOTAL)

* **Product structure, 2025.**
  - Machinery (84), vehicles (87) and electrical machinery (85) are the top three chapters in DE, AT, PL, CZ, SK, HU and RO.
  - Slovakia is the most concentrated reporter: chapter 87 is 34.8 % of its exports, and the product concentration interval is [0.164, 0.166].
  - In Slovenia, chapter 30 (pharmaceuticals) is 37.2 % of exports, up 31.4 pp since 2005. Product labels do not show where these goods were produced or whether they are distribution and transit trade.
  - Croatia's largest chapter is 27 (energy, 12.4 %).
  - Serbia's top chapters are 85 (15.0 %), 84 (7.7 %), 87 (6.6 %) and 26 (ores, 6.3 %). Chapter 72 (iron and steel) led in 2010.
* **Change since 2005.** Structural dissimilarity to 2025 is highest for Romania (0.42) and Slovenia (0.40) and lowest for Germany (0.11). Romania gained in 87 (+12.8 pp) and lost in 62, apparel (−10.9 pp). Slovakia gained in 87 (+16.6 pp). Hungary moved from 84/85 towards 87 (+6.6 pp) and 30 (+4.7 pp). (`results/specialisation_change.csv`)
* **EU27-reference specialisation, 2025, chapters ≥ 1 % of exports.** These are not world RCA.

  | Reporter | Highest RCA (chapter: index) |
  |---|---|
  | Slovakia | 93 arms and ammunition: 10.6; 87: 3.2 |
  | Hungary | 85: 2.45 |
  | Czechia | 95: 3.2; 87: 1.9; 85: 1.9 |
  | Slovenia | 30: 4.3 |
  | Serbia | 26: 25.4; 74 copper: 6.0 |
  | Romania | 10 cereals: 8.8 |
  | Germany | 87: 1.49 |

  Germany is 22.99 % of the EU27 reference, which pulls its index towards 1.
* **Batteries.** Lithium-ion accumulators (`850760`) exist as a subheading only from HS2012.
  - Exports in 2025: Hungary €5.35 bn (3.5 % of its exports), Germany €5.16 bn, Poland €4.04 bn, Czechia €2.31 bn.
  - Hungary peaked at €9.57 bn in 2023 and Poland at €11.01 bn in 2023.
  - Imports of `850760` by origin are concentrated on China: Hungary 69.6 %, Czechia 60.3 %, Poland 53.6 %, Germany 47.0 % (2025).
  - These are customs product codes. They identify neither cell production nor any plant.
* **Vehicles.** Battery-electric cars (`870380`, from HS2017) were 2.8 % of Czech and 2.2 % of Slovak exports in 2025. Germany received 24 % of Czech and Slovak `8703` car exports. Germany's share of 8708 parts exports from PL, CZ, HU, RO and SK was 38–47 %.
* **End use (BEC Rev. 4, imports 2025).** Parts and accessories of transport equipment (530) were 21.1 % of Slovak imports, against 9.9 % for Germany. Capital-goods parts (420) were 10.9 % in Hungary and 10.5 % in Czechia.
* **Partner concentration.** The 23 selected partner countries cover 62–92 % of WORLD for TOTAL goods in eligible years. Only 85 of 5,214 product-partner cells reach 95 % coverage, so partner concentration is published as an interval. The network's 95 % rule is used only where it bounds the point value to within 0.1·s_max + 0.0025 (`methodological_framework.md` §5).

## 3. FDI, FATS and trade side by side (no ratio, no attribution)

The 2023 examples in `results/cpa_fats_fdi_bridge.csv` set three separate statistics next to each other:

| Reporter | CPA 29 vehicles, share of exports | Foreign-controlled share of C29_C30 employment (FATS) | Inward FDI position, C29_C30 |
|---|---|---|---|
| Slovakia | 36.9 % | 89.6 % (parent-qualified) | €5.16 bn |
| Czechia | 21.4 % | 80.1 % | €12.36 bn |
| Hungary | 20.3 % | 83.2 % | €11.07 bn |

For Hungary, CPA 27 is 16.1 % of exports, of which CPA 272 batteries and accumulators is 6.3 %. The foreign-controlled share of C27 employment is 84.1 % (strict).

The controlling-economy table puts four relationships side by side: FATS control, immediate FDI, ultimate FDI and trade.
- Hungary 2023:
  - US-controlled enterprises: 12.3 % of foreign-controlled employment.
  - United States: 43.9 % of the inward position by ultimate investor, and 3.6 % of exports.
  - Germany: 29.8 % of foreign-controlled employment, 25.9 % of exports and 5.8 % of the immediate FDI position.
- China accounts for 7.9 % of Hungarian imports but 2.0 % of foreign-controlled employment (`results/controller_vs_trade_partner.csv`).

These figures describe different populations. Matching labels do not mean matching statistical units. No export is assigned to foreign-controlled enterprises.

## 4. Comparability and denominators

See `methodological_framework.md` and `comparability_assessment.md`.

Every share uses the published TOTAL or WORLD of the same archived query. Selected partners and products are never normalised to 100 %.

The gate requires three conditions:
- chapter sum within 0.5 % of TOTAL (observed maximum 0.024 %);
- chapter 99 at or below 5 % (observed maximum 4.35 %);
- the special trade system for Serbia, which applies from 2010.

Common eligible years are 2010–2025 for all ten countries and 2002–2025 for the EU nine, the Visegrád four and the other EU-only groups.

The intra-EU consignment rule matters. China's import share in the admitted Comtrade series exceeds the Comext share by up to 6.2 pp (Czechia 2021), while export shares agree within 0.36 pp. Mirror ratios inside the Atlas set range from 0.77 to 1.32. Values are never averaged.

## 5. Rights and acquisition

See `rights_assessments.json`.

Eurostat reuse is cleared with conditions. The attribution text, the modification and translation notice and the non-responsibility disclaimer are drafted in Chinese and English. Serbia, as an official candidate country, is inside the reuse policy.

All requests went to registered hosts (`ec.europa.eu` for Comext data, structures, metadata and the catalogue; `opendata.stat.gov.rs` for one SORS file). They used an honest user agent and pauses between requests. An interrupted first run was discarded and fetched again, so the archive comes from one coherent run. One heavy query first returned an HTML gateway page; it was retried after a pause and the failed attempt was not archived.

UN Comtrade product data was **not** acquired. The host of its current terms is unregistered and the licence review is due, so world-reference RCA remains blocked (TRADE-1). Metadata pages are archived only as text captures; the validator scans every archived byte for IP addresses and session tokens.

## 6. Store, admission proposal and handoff

- **Full staged store** (gitignored): `.tmp-trade/trade_staged_observations.json`, 1,813,182 rows, sha256 `6b3b99e6…`.
- **Admitted store** (`admission_proposal.json`, status `owner_approved_admitted`): `src/data/trade/trade_product_observations.json`, 681,686 rows, 21.9 MB, sha256 `f5328570…` — the exact candidate bytes; refresh unit `eurostat-comext-products`, store kind `trade_products`, run `eurostat-comext-products-20261201`. Verify with `node scripts/trade-structure-research/refresh-admission.mjs --check-admitted`.
- **Public mirror:** approved 2026-12-01 as one byte-identical copy plus an attribution file (see the top of this file). Verify with `python3 -I scripts/trade-structure-research/validate_trade.py` (`mirror_scope`).
- **Codex integration:** `codex_handoff.md` covers Data Explorer, country profiles, Trade Network Workbench (beside, not inside, the admitted network), the FDI and production networks workspace, and the industrial-policy and exposure workspaces.

## 7. Readiness and gaps

`gaps_and_future_research.md` covers:
- backlog items TRADE-1 to TRADE-9;
- global value-chain readiness: FIGARO 2010–2024 includes Serbia, and `naio_10_fgtex` is the next bounded candidate;
- econometric readiness for eight political-economy questions;
- twelve verified references.

## 8. Reproduce and validate

```sh
node scripts/trade-structure-research/acquire-comext-trade.mjs --offline   # rebuild staged store from raw/
node scripts/trade-structure-research/acquire-comext-trade.mjs --check
node scripts/trade-structure-research/analyze-trade.mjs --check
node scripts/trade-structure-research/build-trade-store.mjs && node scripts/trade-structure-research/build-trade-store.mjs --check
python3 -I scripts/trade-structure-research/validate_trade.py               # 22 independent checks
```

The validation log is in section 9.

## 9. Validation log (2026-12-01, macOS, Node 24, Python 3 standard library)

| Command | Result |
|---|---|
| `acquire-comext-trade.mjs --check` | pass — 1,813,182 rows, staged store sha256 `6b3b99e6a078b6c0b2389162c29b647f33810274227444dfabae8b06da7b6030` |
| `analyze-trade.mjs --check` | pass — 24 generated files identical |
| `build-trade-store.mjs --check` | pass — 681,686 rows, sha256 `f53285707e7b6386027952285e840c9d1df4fafc68f3d9ddf65af1a350d096c6` |
| `python3 -I validate_trade.py` | 22/22 pass: archive scanned for IP addresses and session tokens; archive hashes; independent JSON-stat decoding; duplicate cells; units and frequency; non-negative values; staged store; scope; HS2 gates (474); product shares (45,901); concentration intervals; RCA with both references (22,733); EU27 reference = bilateral queries; bilateral shares (20,889); partner intervals (5,214); strategic products (17,449); common periods; FDI/FATS store invariance; FATS/FDI bridge against the admitted stores (1,800); candidate selection and hash; proposal raw hashes; frozen boundaries |
| Validator mutation test | one share altered by +0.01 → `product_shares_recomputed` fails (1 mismatch); file restored |
| `pnpm lint` / `pnpm typecheck` | 0 errors (3 pre-existing warnings) / pass |
| export + research package + `pnpm build:site` + `pnpm release:validate` | 0 blocking failures; regenerated exports had no differences and were restored |
| `pnpm legal-security:validate` (full, after build) | 0 failures; all script hosts registered |
| `pnpm tooling:test` | 660 tests: 656 pass, 0 fail, 4 skipped |
| `pnpm data-coverage:validate`, `historical-annual:validate`, `ui-language:qa` | pass |
| `node scripts/security/check-public-secrets.mjs` | pass |

**Admission validation (2026-12-01, after owner approval):**

| Command | Result |
|---|---|
| `data-refresh/plan.mjs --mode eurostat-comext-products --offline --run eurostat-comext-products-20261201` | formal model impact none; no unregistered side effect; coverage re-audit not needed; all 12 stage validators pass; only stops: 29,924 `new_series` (first ingestion) |
| `data-refresh/apply.mjs --accept-stop "<owner instruction 2026-12-01>"` | 2 files added; ledger entry 12; 11/12 post-apply validators pass, the trade check failing only on the not-yet-registered ledger pin, then registered |
| `refresh-admission.mjs --check-admitted` / `--check-present` | pass — both files rebuilt offline, approval, ledger receipt |
| `python3 -I validate_trade.py` | 23/23 pass (new `admission_scope`); mutation (one byte appended to the manifest) → `admission_scope` fails; file restored |
| `node --test tests/tooling/*.test.mjs` | 665 tests: 661 pass, 0 fail, 4 skipped (5 new trade admission tests) |
| `pnpm lint` / `pnpm typecheck` | 0 errors (3 pre-existing warnings) / pass |
| export + research package + `pnpm build:site` + `release:validate` + `legal-security:validate --full` | 0 blocking failures; exports unchanged; 0 legal failures; no per-series trade identifiers in `out/` |
| `tests/ui/data-refresh-provenance.spec.ts` (served from this build) | 6/6 pass |

**Mirror validation (2026-12-01, after owner approval):**

| Command | Result |
|---|---|
| `node scripts/export-research-data.mjs` | writes exactly the two approved files; every other export unchanged |
| exporter with one byte appended | refuses to export (exporter-pin gate); restored to `986f0477…` |
| `python3 -I validate_trade.py` | 24/24 pass (new `mirror_scope`) |
| `node --test tests/tooling/*.test.mjs` | 668 tests: 664 pass, 0 fail, 4 skipped (3 new trade-mirror tests; mutations of either file, the store, the manifest or the record fail closed) |
| `pnpm lint` / `pnpm typecheck` | 0 errors (3 pre-existing warnings) / pass |
| `political-source-closure:validate --checkpoint` | pass (after the refreshProvenance.ts approval) |
| `research-export:check` | pass, 1,041 files, 0 differing |
| research package + `pnpm build:site` + `release:validate` + `legal-security:validate --full` | 0 blocking failures; 0 legal failures; both files in `out/research-data/` at their pinned hashes; not in the ZIP; no page or bundle references them |
| `security:scan` | pass |

Limitations: the validator re-derives results from the same archived responses; it cannot detect an error in Eurostat's
publication. Retrieval times are those recorded at acquisition. The SORS comparison is ratio-based because the national table
is in USD.
