# Gaps, global value-chain readiness and econometric readiness

## 1. Data and methodological gaps (backlog TRADE-1 … TRADE-9)

| ID | Gap | Why it matters | Possible route (not authorized here) |
|---|---|---|---|
| TRADE-1 | No world-reference RCA | Balassa indices with an EU27 or Atlas-10 reference are not world specialisation | World exports by HS chapter from UN Comtrade after owner registration of the terms host, a reviewed reading of the operative terms and an explicit publication scope |
| TRADE-2 | Partner selection covers 62–92 % of WORLD (TOTAL goods, eligible years) | Partner concentration is an interval; point values only for products where the selection covers ≥ 95 % | Acquire all partners for TOTAL and a few chapters (≈ 250 partners × 10 reporters); bounded scope decision |
| TRADE-3 | Confidential trade inside not-elsewhere-specified codes | Chapter and heading shares can understate actual trade; Comext carries no cell flags | None by computation; country notes from national offices |
| TRADE-4 | Serbia 2005–2009 on a different trade system; Serbian import partner rule not stated in national metadata (last updated 2013) | Serbia excluded from cross-country years before 2010; China/EU import shares for Serbia not definitionally aligned | Owner-approved manual reading of SORS methodological notes |
| TRADE-5 | HS edition changes (2007, 2012, 2017, 2022) | Chapter series cross editions without correspondence weights; subheadings begin with their edition | Eurostat CN correspondence tables (ec.europa.eu RAMON / CN correspondence files) to quantify reassignments per edition; never weight-allocated without official evidence |
| TRADE-6 | Origin vs consignment for intra-EU imports | Asian-origin goods consigned via DE/NL appear as intra-EU imports; China import shares understate origin | Extra-EU imports by origin (`EXT_EU27_2020` partner) and the separate Eurostat "country of origin" intra-EU pilot data, if published |
| TRADE-7 | No firm-level link between trade and foreign control | Exports of foreign-controlled enterprises cannot be inferred from aggregates | Eurostat trade by enterprise characteristics (`ext_tec`, by ownership where published) — scope decision |
| TRADE-8 | No value-added trade | Gross exports double-count imported inputs | FIGARO (section 2) |
| TRADE-9 | Monthly data and CN8 not acquired | Short-run shocks and narrow products (e.g. battery cells vs packs) not visible | Bounded CN8 extract for named strategic codes after scope approval |

## 2. Global value-chain readiness

| Evidence | Availability verified in this task | Coverage of the ten | What it would add | Status |
|---|---|---|---|---|
| Eurostat FIGARO inter-country SUT/IOT (`naio_10_fcp_s1…s4`, `_u1…u4`, `_ip1…ip4`, `_ii1…ii4`) | catalogue entries 2010–2024, updated July 2026 | nine EU countries as individual economies; Serbia is a FIGARO economy (code RS in `naio_10_fgtex`) | domestic and foreign value added in exports, backward/forward participation | not acquired; each use/IO table is ≈ 33–44 million cells — needs scope approval |
| FIGARO applications `naio_10_fgte` (exports by industry), `naio_10_fgtex` (trading partner exposure) | structures read (units MIO_EUR / THS_EUR, PC_GRSEXP, PC_GDP; 2010–2024) | `fgtex` geo includes RS and all nine EU Atlas countries | published value-added exposure without running an IO model | candidate for the next bounded acquisition |
| National SUT/IOT (`naio_10_cp15`, `_cp16`, `_cp1610`, `_cp1700`, `_cp1750`) | catalogue 1990–2024 | EU members (Serbia not in Eurostat national IO tables) | domestic intermediate structure | not acquired |
| OECD TiVA / ICIO | not checked (no request; host licence review due) | — | alternative VA indicators | not acquired |
| End-use classification | BEC Rev. 4 acquired; Rev. 5 (2017+) available | ten | intermediate vs final vs capital goods (gross) | acquired / available |

Conditions before any GVC claim: (1) value-added measures come only from FIGARO or TiVA, never from gross trade or FDI;
(2) the FIGARO year range (2010–2024) bounds any comparison; (3) the IO model is Eurostat's published table, not an Atlas
estimation; (4) an ordinary bilateral trade network is never labelled a value-chain network.

## 3. Econometric readiness (P1; no estimator activated)

For each question: mechanism, variables available in the Atlas after this layer, and what is missing.

| Question | Mechanism (literature) | Dependent variable available | Explanatory variables available | Required controls | Main limitations / endogeneity | Common periods | Additional data needed |
|---|---|---|---|---|---|---|---|
| Export specialisation and foreign enterprise control | FDI-led integration into transnational production (Nölke & Vliegenthart 2009; Bohle & Greskovits 2012) | EU27-reference RCA by HS chapter; CPA export shares | FATS foreign-controlled employment / VA shares by NACE (strict years); FDI positions by activity | country and year effects, size, wages, EU accession timing | control and specialisation co-determined by the same investment decisions; FATS NACE ≠ CPA products; Poland FATS population restricted | FATS 2008–2020 and 2021–2024 separately; trade 2002–2025 | firm-level trade by ownership (`ext_tec`) |
| Foreign-led industrial development / upgrading | upgrading inside chains (Pavlínek 2017; Hausmann, Hwang & Rodrik 2007) | unit values of strategic codes; share of chapters 84/85/87/90 | FATS VA per employee in foreign-controlled firms (FATS layer) | price indices, product mix | unit values mix quality and composition; HS edition changes | strategic codes from their edition | PRODCOM production; R&D of foreign affiliates (FATS-6) |
| Manufacturing trade concentration | concentration as structural feature, not risk | product HHI intervals; partner HHI intervals | — | size, distance | intervals, not points, for partner selections | 2002–2025 (EU nine), 2010–2025 (all ten) | all-partner data (TRADE-2) |
| German-centred Central European production network | supply-chain cluster (IMF 2013, Country Report 13/263; Baldwin & Lopez-Gonzalez 2015) | bilateral shares with DE by chapter (84, 85, 87) and BEC 420/530 parts | FATS DE-controlled employment share; FDI DE immediate/ultimate | gravity controls | parts trade ≠ value-added chain; consignment rule | 2002–2025 | FIGARO participation measures |
| Asian investment and product trade | new entrants in batteries and electronics | CN/KR/JP shares of imports of 8507, 850760, 8541, 8542; BEC 420 | FATS CN_X_HK/KR/JP controlled employment (total economy only, FATS-7) | — | origin vs consignment; industry breakdown of Asian control unavailable | 2017+ for 850760 detail per edition | CN8; project-level evidence kept separate |
| Industrial upgrading | quality ladders (Hausmann et al. 2007) | export unit values; chapter shares | — | — | descriptive only | — | PRODCOM; value added (FIGARO) |
| Intermediate-input exposure | vertical specialisation (Hummels, Ishii & Yi 2001; Johnson & Noguera 2012; Koopman, Wang & Wei 2014) | BEC intermediate categories (gross) | — | — | gross trade double counts; needs IO | — | FIGARO |
| Trade diversification and external shocks | shock transmission through concentrated partners | partner intervals; dissimilarity index | Atlas event registry (frozen) | business cycle, prices | shocks endogenous to trade structure; aggregation | annual | monthly Comext |

Identification requirements common to all: a preregistered design approved by the owner; separate treatment of the FATS
framework break (2020/2021), HS editions and the Serbian trade-system change; no causal reading of co-movement; inference
methods chosen before seeing results. No regression, VAR, LP or panel LP is run in this task.

## 4. Verified references

- Balassa, B. (1965). Trade liberalisation and "revealed" comparative advantage. *The Manchester School*, 33(2), 99–123.
- Hummels, D., Ishii, J., & Yi, K.-M. (2001). The nature and growth of vertical specialization in world trade. *Journal of International Economics*, 54(1), 75–96. doi:10.1016/S0022-1996(00)00093-3
- Johnson, R. C., & Noguera, G. (2012). Accounting for intermediates: Production sharing and trade in value added. *Journal of International Economics*, 86(2), 224–236. doi:10.1016/j.jinteco.2011.10.003
- Koopman, R., Wang, Z., & Wei, S.-J. (2014). Tracing value-added and double counting in gross exports. *American Economic Review*, 104(2), 459–494. doi:10.1257/aer.104.2.459
- Timmer, M. P., Erumban, A. A., Los, B., Stehrer, R., & de Vries, G. J. (2014). Slicing up global value chains. *Journal of Economic Perspectives*, 28(2), 99–118. doi:10.1257/jep.28.2.99
- Baldwin, R., & Lopez-Gonzalez, J. (2015). Supply-chain trade: A portrait of global patterns and several testable hypotheses. *The World Economy*, 38(11), 1682–1721. doi:10.1111/twec.12189
- Hausmann, R., Hwang, J., & Rodrik, D. (2007). What you export matters. *Journal of Economic Growth*, 12(1), 1–25. doi:10.1007/s10887-006-9009-4
- Nölke, A., & Vliegenthart, A. (2009). Enlarging the varieties of capitalism: The emergence of dependent market economies in East Central Europe. *World Politics*, 61(4), 670–702.
- Bohle, D., & Greskovits, B. (2012). *Capitalist Diversity on Europe's Periphery*. Ithaca: Cornell University Press.
- Pavlínek, P. (2017). *Dependent Growth: Foreign Investment and the Development of the Automotive Industry in East-Central Europe*. Cham: Springer. doi:10.1007/978-3-319-53955-3
- International Monetary Fund (2013). *German-Central European Supply Chain — Cluster Report*. IMF Country Report No. 13/263.
- Remond-Tiedrez, I., & Rueda-Cantuche, J. M. (eds.) (2019). *EU inter-country supply, use and input-output tables — Full international and global accounts for research in input-output analysis (FIGARO)*. Eurostat Statistical Working Paper KS-TC-19-002. doi:10.2785/008780

Bibliographic details were checked against publisher or RePEc/catalogue records on 2026-12-01; the full texts were not
re-read for this task, so the table cites them only for the mechanisms named in their abstracts.
