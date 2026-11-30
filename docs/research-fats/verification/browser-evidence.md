# Inward FATS browser acceptance

## Functional results

On 2026-11-30, **24 of 24** focused Chromium tests passed on the local static export of the presentation candidate `0af0d2b748ff74cfbcdf0439a4f47b09bd13288f`. Both published languages were exercised in the 1440 × 900 desktop and 390 × 844 Pixel 5 emulation projects on macOS arm64. Each surface ran without retries, skips or screenshot updates. The browser accessed the real static mirror over loopback HTTP.

| Existing research surface | Tests passed | Independently checked results |
|---|---:|---|
| Data Explorer | 12 | Czech and Hungarian C29_C30 employment has four parent-qualified years, 2021–2024, and zero strict common years. The 2024 shares display 80.68% and 88.67%. Serbia C19 value added in 2021 displays 99.5%, with the exact SBS check confidential. Poland’s 2018 `bd` flags survive. Austria’s German-controlled employment share in 2024 is 324,406 / 687,629 = 47.18%. |
| Country profiles | 4 | Hungary’s 2024 business employment and value-added shares display 23.35% and 41.53%. Manufacturing value added displays 63.65%. Opening the source, changing framework and revisiting the panel preserve query identity and reuse the loaded store. |
| FDI and production networks | 4 | Hungary’s 2024 inward FDI positions display 115.5% of GDP including SPEs and 52.9% excluding SPEs. In 2023 the US shares are 7.25% by immediate FDI counterpart, 43.93% by ultimate FDI investor and 12.27% of foreign-controlled employment by ultimate controller. Each uses its own denominator. |
| Industrial research | 4 | Poland’s 2023 employment share displays 20.35% with separate source definition and break flags. Serbia’s request for 2020 retains the historical coverage boundary and empty value. |

To inspect those cases, open either language’s existing page using these selections. Add `/en` before each path for English.

- `/data/?tab=fats&fats_countries=czechia,hungary&fats_industry=C29_C30&fats_measure=employment&fats_scope=qualified&fats_year=2024`
- `/data/?tab=fats&fats_countries=serbia&fats_industry=C19&fats_measure=value_added&fats_year=2021`
- `/data/?tab=fats&fats_countries=austria&fats_controller=DE&fats_measure=employment&fats_year=2024`
- `/countries/hungary/`, under the foreign-controlled enterprise section
- `/workspaces/fdi_production_networks/?country=hungary`, choosing 2023 and the United States
- `/workspaces/industrial_policy_strategic_investment/?countries=poland,serbia`, choosing Poland 2023 or Serbia 2020

Both Data Explorer routes accepted keyboard chart navigation, restored URL selections after back, forward and refresh, kept individual histories when the common-year selector was empty and reported invalid countries and industries. The mobile viewport did not acquire horizontal page overflow.

## On-demand delivery

No FATS mirror request occurred on the initial economic Data Explorer view. Entering FATS fetched and verified exactly 7,483,954 bytes, SHA-256 `3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a`. Resource Timing recorded 7,484,254 transferred bytes including response overhead. Subsequent selections produced zero additional mirror requests in each browser context.

| Browser project | Locale | Click to ten available country controls | HTTP resource duration | Selecting two countries, industry and scope |
|---|---|---:|---:|---:|
| Desktop | English | 332 ms | 31 ms | 84 ms |
| Desktop | Chinese | 312 ms | 25 ms | 73 ms |
| Mobile | English | 290 ms | 9 ms | 79 ms |
| Mobile | Chinese | 306 ms | 20 ms | 111 ms |

Each row is one cold page-context measurement and a subsequent same-page interaction sequence. Playwright used two workers. Mobile uses a simulated viewport and browser device profile on the same machine. Network conditions on production and physical phones require separate measurement.

## Existing screenshot gates

The existing visual specs ran with Playwright 1.63.0, Chromium 153.0.8010.12, Node 24.20.0, the committed baseline directory, snapshot updates disabled, repository 1% threshold, two workers and zero retries. Both viewports covered Chinese Data Explorer and Poland, English Data Explorer and Hungary, plus the workspace index and regional-development controls in both languages. The FDI and industrial workspace routes have functional coverage above. The existing workspace visual spec covers the index and regional development.

Fourteen of sixteen existing test cases passed. The mobile Chinese Data Explorer and the first English mobile Data Explorer screenshot failed. A separate run then checked English mobile dark, which the first failed assertion had prevented from executing. Across the two runs, **25 of 28 distinct screenshot comparisons passed**. Both supplementary mobile accessibility and canonical URL checks passed, including zero serious or critical axe findings under the repository's WCAG 2/2.1 A and AA tags.

| Mobile baseline | Differing pixels | SHA-256 of committed PNG | SHA-256 of candidate PNG | SHA-256 of difference image |
|---|---:|---|---|---|
| `data.png` | 10,208 | `234ea531e94c4ee5fed73c3a72b47f7c9ffc319e93d55c2c413716076c424dc5` | `5cf81eb56bcd2a7579e9d6a726bf6fb10169a4a92c55fbb9023f3310a37f3592` | `f2d57b87a51c74cde83f238f13775f94221b47dd30b78643fa60f1ef23201d4c` |
| `en-data-light.png` | 6,749 | `599bd0991c222d4798af5814f8eceb674e4bae9babe718bdff29d54eea69a9f6` | `f67cf95e31252ef729eafb59db9b5e62956a1abf90f1dce62125bc47c1879431` | `4b5b7244b742def8dd518af2430f0e31d4d66a8ccb4baad7cd77cb535dfc8991` |
| `en-data-dark.png` | 6,856 | `c91952535cb4cf6faa59af81fe5bdf7e15faeba17353de2617fac93731175968` | `4c162dabd090b9e8e0198da15199a1b21fb9c958d4293da661cc5ba5b9980a06` | `38aa256b9feeec51b2e441ef83f7b174416d9598aa11da04e58525ca3920668d` |

Inspection of the three expected, actual and diff triplets found the same intended layout change. The new FATS data-group entry wraps onto an extra row. The existing research-topic panel moves down by approximately 57 CSS pixels. The header, introductory text and earlier group labels retain their positions. No content overlaps were visible. The expected images matched the committed baselines byte for byte. Separate owner review of the three new mobile PNGs is required before changing those baselines.

## Reproduction

Use the branch’s static build and the repository configuration with a free port 4310. A server on that port serving a different checkout must be excluded. This run used an isolated port 4397 pointed at this checkout’s `out/`, with the normal viewport, theme, locale and screenshot settings. The initial connection to another checkout was discarded.

```sh
pnpm build:site
pnpm exec playwright test tests/ui/fats-explorer.spec.ts tests/ui/fats-context.spec.ts --workers=2 --retries=0
pnpm exec playwright test tests/ui/pages.spec.ts tests/ui/i18n-visual.spec.ts tests/ui/workspaces-visual.spec.ts --grep '(/data/|/countries/(poland|hungary)/|workspace visual:)' --workers=2 --retries=0
```

To inspect the English dark comparison independently, use the mobile project on `/en/data/`, wait for network idle and fonts, disable transitions and animations, emulate dark color scheme, confirm the root dark-theme attribute and compare the first viewport against `en-data-dark.png` under the same threshold. Preserve its existing PNG.

The local verification evidence directory contains `integration/explorer-results.json`, `integration/darwin-visual.json`, `integration/darwin-supplement.json` and self-contained `integration/darwin-mobile-fats-screenshot-review.html`. The review archive `integration/darwin-mobile-fats-screenshot-evidence.zip` contains the nine PNGs and their checksum list, with archive SHA-256 `ef2680dc3bdbbc458ce6f845b2034ec0e352cce0d5c0c17b905d9afb5127baaa`. Linux verification and any production decision are recorded separately.
