# Source rights, statistical definitions and evidence handling

This review covers the archived Eurostat extracts for ten reporting economies and the proposed descriptive use in the Atlas. The public upstream attribution and the economic interpretation of the reporting unit both matter. A Serbian enterprise controlled from Japan, for example, is activity reported for Serbia. It supplies neither a Japanese enterprise observation nor a bilateral investment flow.

## Source conditions

The nine dataflows identify Eurostat as their statistical source. Their official DOIs match the archived SDMX annotations, and all fourteen JSON-stat responses identify ESTAT as the agency. Eight of the tables contribute to the bounded normalized store. For each displayed value the proposed manifest preserves the dataset title, DOI or customised data-code link, query, actual retrieval instant and the date of the source release. The archive's local access date is 30 November 2026 in Shanghai. Most individual API retrieval timestamps fall on 29 November UTC.

Eurostat permits attributed reuse of these statistics subject to its published exceptions. The Atlas must identify its selection, translation and calculations and disclose Eurostat's non-responsibility. The editorial-content licence has its own scope. Third-party works, protected marks, statistical confidentiality and the restrictions applicable to other reporting countries require separate consideration. The reviewed use is non-commercial. This decision gives no general clearance to other publishers or datasets. The future bilingual disclosure is included in the [proposed source manifest](proposed-fats-manifest.json). [Eurostat reuse conditions](https://ec.europa.eu/eurostat/help/copyright-notice)

The three archived metadata pages are technical evidence. No publisher HTML, scripts, cookies or headers belong in a runtime response. The approved evidence capture for the copyright page is plain text. The offline checker verifies the five retained evidence files and scans reachable Git file contents for the exact SHA-256 of the discarded original page. It also checks the candidate research content for populated portal-token and client-address fields. A digest search authenticates the whole file. The deleted values are unavailable for a byte-by-byte search for arbitrary fragments. The historical robots response and the complete catalogue response were also not retained; only the hash for each and the selected catalogue entries can be checked against the archived record. [Evidence manifest](../raw/evidence/evidence_manifest.json)

## Definitions for later display

| Measure | Research interpretation |
|---|---|
| Enterprise count | A decision-making economic unit may combine several legal units. The EBS count concerns enterprises active during the reference period. |
| Persons employed | The EBS headcount includes employees and working owners, with qualifying family workers and outworkers. Use the framework's published headcount unit. |
| Value added | EBS reports a measure based on net operating income adjusted for depreciation, amortisation and employee benefits. The historical series explicitly reports value added at factor cost. A negative published value remains meaningful. |
| Turnover | EBS net turnover covers income from ordinary sales after sales deductions and relevant taxes. Keep the historical turnover or gross premiums written definition and identify the source table. |
| Foreign or domestic control | Eurostat identifies the institutional unit with power to determine the enterprise's general policy. Majority voting or share control can operate directly or through a chain. Residence of the ultimate controller determines the domestic or foreign classification. |
| FDI position | An investment relationship generally begins at 10% of voting power. Report inward financial positions as published, distinguishing the immediate counterpart and ultimate investor. FATS instead measures the activities of resident enterprises under ultimate control. |

A shared year permits juxtaposition of these separately labelled measures. The source and denominator of each percentage must travel with it. C27 covers electrical equipment and C29_C30 combines two transport divisions. Counts and values for these industries cannot identify a particular company, battery plant or investment project. [Eurostat inward FATS definitions, §§3.4–3.6](https://ec.europa.eu/eurostat/cache/metadata/en/fats_sims.htm) · [Eurostat business statistics metadata](https://ec.europa.eu/eurostat/cache/metadata/en/sbs_esms.htm) · [Historical SBS metadata](https://ec.europa.eu/eurostat/cache/metadata/en/sbs_h_esms.htm)
