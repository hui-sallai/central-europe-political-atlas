import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import hicp from "@/data/historical-extension-audit/historical_hicp_extension_audit.json";
import ipi from "@/data/historical-extension-audit/historical_ipi_extension_audit.json";
import unemployment from "@/data/historical-extension-audit/historical_unemployment_extension_audit.json";
import yieldAudit from "@/data/historical-extension-audit/historical_yield_extension_audit.json";
import baselineDefinition from "@/data/historical-extension-audit/baseline_definition_integrity_audit.json";
import { getResearchPackageFilename, PLATFORM_VERSION } from "@/lib/releaseMetadata";

export const metadata: Metadata = pageMetadata({ locale: "en", title: "Historical monthly data extension audit", description: "Historical availability, definitional comparability and information-gain audit for eight countries and four indicators; historical Panel LP is not enabled.", path: "/en/historical-extension/" });

const outcomes = [
  { label: "HICP price index", records: hicp.records },
  { label: "Industrial production index", records: ipi.records },
  { label: "Unemployment rate", records: unemployment.records },
  { label: "Long-term government bond yield", records: yieldAudit.records },
];
const countries = ["AT", "DE", "SK", "SI", "CZ", "HU", "PL", "RO"];

export default function HistoricalExtensionPageEn() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return <main className="page-shell">
    <header className="max-w-5xl pb-6">
      <h1 className="text-3xl sm:text-4xl font-semibold">Historical monthly data extension: research conclusion</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">Conclusion date: 2026-09-27</p>
      <p className="mt-5 max-w-4xl text-base leading-8 text-[var(--muted)]">This is a closed research audit. It is not a new Panel LP estimate, and it does not approve the use of a historical sample. The current formal {PLATFORM_VERSION.split(" ")[0]} release keeps the fixed eight-country sample from 2015-01 to 2025-10, together with its coefficients, standard errors, intervals and the closed status of joint inference.</p>
      <p className="mt-3 text-sm font-semibold">Current four-indicator historical extension: closed; the fixed eight-country, four-indicator design is blocked.</p>
      <p className="mt-2 text-sm leading-7 text-[var(--muted)]">Formal sample definition check: {baselineDefinition.state === "nonblocking_warning" ? "a non-blocking methodological warning" : baselineDefinition.state}. Poland&apos;s industrial production index moved from LEU to KAU statistical units in 2021; the current sample is kept, but the two units are not claimed to be fully identical.</p>
    </header>

    <section className="max-w-5xl border-b border-[var(--line)] py-10">
      <h2 className="text-3xl font-semibold">Available data are not the same as compatible definitions</h2>
      <p className="mt-4 text-sm leading-7 text-[var(--muted)]">Eurostat&apos;s latest revised series have monthly values before 2015. HICP and long-term yields are resolved for all eight countries; industrial production is resolved for six; unemployment is resolved for Austria, Germany, Slovenia, Czechia, Hungary and Romania. Earlier extensions of industrial production for Poland and Romania, and of unemployment for Slovakia and Poland, are explicitly blocked and are not filled by interpolation or by neighbouring countries&apos; data.</p>
      <div className="mt-6 overflow-x-auto" tabIndex={0} role="region" aria-label="Data table (scrolls horizontally)"><table className="min-w-full text-left text-sm"><thead><tr className="border-b border-[var(--line)]"><th className="py-3 pr-5">Indicator</th><th className="py-3 pr-5">Country</th><th className="py-3 pr-5">Earliest value</th><th className="py-3 pr-5">Resolved start</th></tr></thead><tbody>{outcomes.flatMap((outcome) => countries.map((country) => {
        const record = outcome.records.find((item) => item.country === country);
        return <tr key={`${outcome.label}-${country}`} className="border-b border-[var(--line)]"><td className="py-2 pr-5">{outcome.label}</td><td className="py-2 pr-5">{country}</td><td className="py-2 pr-5">{record?.earliest_available ?? "—"}</td><td className="py-2 pr-5">{record?.earliest_definition_compatible ?? "Blocked: no resolvable start"}</td></tr>;
      }))}</tbody></table></div>
      <p className="mt-4 text-xs leading-6 text-[var(--muted)]">A &ldquo;resolved start&rdquo; applies only to each country&apos;s series in the current revision. It does not mean the eight countries and four indicators form an estimable balanced panel, nor that real-time historical vintages are available.</p>
    </section>

    <section className="max-w-5xl border-b border-[var(--line)] py-10">
      <h2 className="text-3xl font-semibold">More months are only a potential information gain</h2>
      <p className="mt-4 text-sm leading-7 text-[var(--muted)]">The current frozen sample has 129 usable months at h=0 and 100 at h=24; the corresponding non-zero MP and CBI shock months are 86 and 67. A calendar-only pre-check with a 2009-01 start could add 71 usable months at h=24 and 69 non-zero months for each shock type. But 2009 is not a resolved common start, and these numbers are neither new estimates nor evidence of statistical validity.</p>
      <p className="mt-3 text-sm leading-7 text-[var(--muted)]">Slovenia joined the euro in 2007 and Slovakia in 2009. A design that keeps the current fixed euro-group interpretation cannot treat months before accession as directly covered by ECB policy. A historical extension also cannot change the closed conclusion on whole-path joint inference.</p>
    </section>

    <section className="max-w-5xl py-10">
      <h2 className="text-3xl font-semibold">Research conclusion</h2>
      <p className="mt-4 text-sm leading-7 text-[var(--muted)]">HICP and long-term yields are resolved; industrial production and unemployment still have conclusive gaps in definitional evidence. There is no approved common historical start for the eight countries and four indicators, the fixed-group Design A will not start, and the current 2015 baseline is kept.</p>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-7 text-[var(--muted)]"><li>A: keep using the current 2015 four-indicator baseline.</li><li>B: historical research on a reduced set of outcomes must form a new research question, be approved by the owner and be preregistered again.</li><li>C: reassess only if a new official harmonised bridge or source appears; this is not a current task.</li></ul>
      <div className="mt-6 flex flex-wrap gap-4 text-sm font-semibold text-[var(--accent)]"><Link href="/en/methodology/">Formal methods and inference boundaries</Link><a href={`${basePath}/research-data/${getResearchPackageFilename()}`}>Download the research package and audit records</a><a href="https://ec.europa.eu/eurostat/cache/metadata/en/une_rt_m_esms.htm">Eurostat unemployment metadata</a></div>
    </section>
  </main>;
}
