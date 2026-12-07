# Central Europe Political Atlas

Central Europe Political Atlas is a bilingual political-economy research platform for ten Central and Eastern European countries. Researchers can compare elections under the institutions in force at the time, trace published economic observations to their sources, and examine descriptive associations across countries and policy dates. Coverage depends on the country, period, indicator and method.

[中文首页](https://hy-central-europe-analysis.org/) · [English homepage](https://hy-central-europe-analysis.org/en/)

Current release: **v2.0 VAR Dynamic-Response Publication-Gate Consolidation**

## Start with a research question

| Research question | Where to start |
| --- | --- |
| Which institutions applied at the time of an election? | [Compare Hungary and Poland as of 30 June 2012](https://hy-central-europe-analysis.org/en/politics/?institution_countries=hungary,poland&institution_date=2012-06-30#institution-history-comparison). The [comparative election study](https://hy-central-europe-analysis.org/en/politics/poland/?research_study=d4) links comparable electoral identities to historical economic context. |
| How do national and regional economies compare? | Choose a [country profile](https://hy-central-europe-analysis.org/en/countries/) to inspect sources and coverage. Use the [regional map](https://hy-central-europe-analysis.org/en/map/) for comparable geographies or [Data Explorer](https://hy-central-europe-analysis.org/en/data/) for published national series. |
| Where do foreign enterprise activity, investment and trade overlap? | Use [industrial policy](https://hy-central-europe-analysis.org/en/workspaces/industrial_policy_strategic_investment/) or [FDI and production networks](https://hy-central-europe-analysis.org/en/workspaces/fdi_production_networks/). FDI flows and positions, FATS enterprise activity, Comext merchandise trade and FIGARO value-added flows have different units and coverage. |
| How do energy dependency and public funding vary? | Explore [energy supply and industrial use](https://hy-central-europe-analysis.org/en/workspaces/energy_dependency_transition/) and [EU funding](https://hy-central-europe-analysis.org/en/workspaces/eu_funding_development/). Allocation, payments and expenditure represent different stages. |
| How do economic associations vary with timing? | [Compare contemporaneous and lagged predictors on the same country-years](https://hy-central-europe-analysis.org/en/methodology/#exploratory-annual-panel), or [compare published monthly series around a documented policy milestone](https://hy-central-europe-analysis.org/en/methodology/#policy-observation-windows). Each method explains its sample and interpretation limits. |

## Research scope

- 10 country profiles and a shared canonical observation schema.
- Nine EU countries have NUTS regional comparison coverage. Serbia’s map supports within-country descriptive comparison of SORS population across 25 NSTJ3 areas.
- 4 transparent, rule-based models with input traces, published weights, completeness and confidence; formal cross-country comparisons require the same model version, formula, weight and input year.
- An annual 2015–2025 econometric panel with cluster-robust Student-t (G−1) inference, small-cluster gates and offline Python reference validation.
- An activated bilateral goods trade network (UN Comtrade, complete partner edges, 0.95 coverage gate) with deterministic descriptive concentration metrics.
- A per-country monthly reduced-form VAR workbench with constant-only and seasonal-control formal baselines, profile-mapped stationarity gates, descriptive persistence and structural-break readiness diagnostics, and strict `estimable` versus `dynamic_response_ready` states. It implements ordering-dependent orthogonalized reduced-form responses, exposed only when the horizon-specific diagnostic gate passes. The v1.44 formal baselines currently have zero dynamic-response-ready countries; SVAR, seasonal-unit-root tests, structural-break estimators, residual LM and uncertainty intervals remain unavailable.
- A separate monthly macro-driver layer for policy rates, long-term government yields, bilateral and effective exchange rates, HICP Energy, Brent and European natural gas, with source checksums, timing conventions and machine-readable identification status.
- An audited ECB high-frequency monetary-policy layer built from EA-MPD and EA-EMPD. The frozen v1.62 Jarociński–Karadi construction continues to reproduce PC1, poor-man, deterministic median-rotation and monthly series at published precision.
- v1.71 preserves all 44 single-country joint MP/CBI baselines, corrects the lag metadata, adds validated 95% plug-in sup-t path bands, and publishes fixed-lag, predetermined-control, shock-support, influence, conditioning and comparability diagnostics. Single-country significance bands, country-pair formal difference tests, state dependence, SVAR and Bayesian VAR remain unavailable. v1.8 separately adds fixed-eight-country aggregate-shock Panel LP group-difference inference.
- v1.82 records that fixed-eight-country Panel LP whole-path inference was studied but not activated: the best observed joint coverage was about 90% (90% interval 88.6–91.4%) against nominal 95%. Panel LP pointwise inference and diagnostics remain active; no Panel simultaneous confidence band or global path significance test is published. The fitted-model overlay remains descriptive and has no interval or inferential p-value.
- v1.83 closes the current fixed-eight-country four-outcome historical-extension research program. HICP and yield histories are definition-cleared, while IPI and unemployment prevent a common pre-2015 Design A window. The 2015-01 to 2025-10 formal Panel baseline remains active, with machine-readable disclosures for Poland IPI, Hungary unemployment and Slovenia yield.
- v1.84 separates active reduced-form VAR estimation capability from formal dynamic-response publication readiness. Formal baseline v1 is estimable for Poland and Romania; v2 is estimable for Czechia, Germany and Hungary; neither baseline currently has a country passing the complete h=12 dynamic-response gate, so formal IRF publication remains unavailable.
- v1.85 closes the preregistered synthetic calibration of the h=12 residual diagnostic: the adjusted Portmanteau gate failed the joint platform size gate and neither BG nor Edgerton–Shukur passed the identical replacement gate. The existing gate is retained, no replacement is authorized, and formal dynamic responses remain unavailable. Coefficient estimation is unaffected.
- v1.851 decomposes the v1.85 Layer-B results by BIC lag selection (derived from the frozen simulation results, no new draws): with a true VAR(2), BIC almost always selects VAR(1), so Layer-B rejection frequencies are joint lag-selection/specification/diagnostic procedure rates rather than pure diagnostic test size. The v1.85 decision is unchanged.
- v1.86 is a research release: a preregistered selection-aware bootstrap calibration of the h=12 Portmanteau passed its synthetic gate, but it has not been evaluated on real-country data and is not used in production; formal dynamic responses remain unavailable.
- v1.87 is a descriptive research release characterizing when the production BIC rule recovers a true second lag as a function of lag-2 signal strength; BIC remains the production criterion and nothing in production changed.
- v1.88 is a research release: a preregistered country audit measured lag-2 evidence for the five formal estimable country VARs and evaluated the research bootstrap diagnostic on them; the results are research evidence only and do not change readiness or the production diagnostic.
- v1.89 is a research release: a preregistered country-matched calibration found the research bootstrap diagnostic materially conservative with weak power in the intermediate lag-2 region, so it does not support production adoption; nothing in production changed.
- v1.90 is a research release attributing the remaining residual dependence in the five formal country VARs: it is weak and diffuse, concentrated in 2020–2021, with modest HICP seasonal dynamics; no production change.
- v2.0 consolidates the VAR publication boundary: coefficient estimation is available, the residual publication gate is unresolved after the v1.85–v1.90 finite-sample research, formal dynamic responses remain unavailable, and the research program is frozen.
- 4 conditional scenarios with baseline, shock assumption, adjusted input and result traces.
- Coded political-economy events and verified China-related project records.
- Deterministic validation, golden cases and a release QA gate.

The platform does not publish election forecasts, probability forecasts, investment advice or objective risk truths. Causal dynamic-response language is limited to the preregistered identified-shock Local Projection profile; missing, pending and sample records are never promoted to official data.

## Public routes

- `/map/` - factual regional map workbench
- `/countries/` - country entry and coverage summary
- `/data/` - observations, projects, dictionaries and QA
- `/news/` - Political Economy Event Library
- `/politics/` - election results, historical institutions and political-economic research cases
- `/workspaces/` - research questions, sectoral evidence and links to comparisons
- `/models/` - comparison, econometric and event-window workbenches
- `/notebook/` - local evidence collection, research briefs and citations
- `/scenarios/` - conditional scenario analysis
- `/methodology/` - methods, limitations, validation and citation
- `/legal/` - independence, copyright, data licensing and correction requests
- `/privacy/` - data minimisation, hosting logs and contact-email handling

The production build is served from the custom-domain root. `NEXT_PUBLIC_BASE_PATH` remains available only for local or fallback project-path testing and must not be set in the custom-domain deployment workflow.

The site intentionally contains no client-side API credentials, advertising trackers or first-party analytics. Secrets belong in local or repository environment settings and must never be committed.

Explore the two local research models with `node scripts/atlas-models/run.mjs list`. The [model guide](docs/atlas-model-core.md) includes examples, data downloads and an independent numerical reference.

## Development and release checks

Follow [AGENTS.md](AGENTS.md). Install with `pnpm install --frozen-lockfile`. For UI changes, use `pnpm build:site` and run the relevant Playwright specs against that build. For example, `pnpm test:ui final-research-journeys.spec.ts` checks bilingual navigation and CSV downloads. Use `pnpm research-export:check` for a read-only comparison of committed research data with regenerated exports.

The [Pages workflow](.github/workflows/deploy-pages.yml) deploys only pushes to `main`. It runs representative browser checks and selects additional research or visual checks from changes since the last successful deployment. If that revision cannot be established, it runs both full suites. Manual `verify` runs all checks, `smoke` runs routine checks and `record` uploads Linux screenshot candidates for review. Manual runs never deploy.

## Research exports

Data Explorer and the monthly comparison export selected observations with their recorded sources and reference periods. The reviewed CATL and REPowerEU case files include evidence identifiers and a shared source index in CSV and JSON. Share a customised policy window or panel specification using its research link. A reader reopening the link will see the available data vintage.

Machine-readable files are published under `/research-data/`. See [the research-data schema guide](public/research-data/README.md) for stable IDs, status enums, formula versions, citation rules and analytical boundaries.

## Citation

Central Europe Political Atlas, version v2.0 VAR Dynamic-Response Publication-Gate Consolidation, accessed YYYY-MM-DD. https://hy-central-europe-analysis.org/

## Frozen LP diagnostic reproduction

v1.72 preserves the 44 v1.71 baseline models and adds finite-sample Monte Carlo diagnostics, concentration-based shock support, exhaustive eligible shock-month/event deletion audits, and independent full-path covariance checks. Bias correction remains `registry_only`: the official Fed ZIP contains accessible paper assets, not executable replication code. Simulations describe stylized fixed-p designs, not estimated coverage or bias of the real models.

Offline diagnostic regeneration: `pnpm lp:finite-sample` and `pnpm lp:shock-support`, followed by `pnpm lp:loo-validate` and `pnpm export:research-data`. Release validation checks frozen-input hashes and does not silently rerun the Monte Carlo grid. Month deletion removes a regression row; event deletion removes its frozen joint shock contribution from current and lagged regressors without re-estimating the rotation.

## Official VAR reference environment

The JavaScript estimator is checked against a pinned Python reference stack. Create an isolated environment and regenerate the fixture with:

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r scripts/validation/requirements-var-reference.txt
.venv\Scripts\python scripts/validation/generate-var-reference.py
pnpm.cmd analysis:validate
```

The generated fixture records Python, NumPy, SciPy and statsmodels versions, deterministic seeds, generation date and generator version. This environment is for reference validation only; the public site runs the TypeScript engine.

The project currently does not claim a DOI. Cite original source URLs when using individual observations, events or project records.

Legal, copyright, privacy, correction and takedown contact: sallaizhang@outlook.com
