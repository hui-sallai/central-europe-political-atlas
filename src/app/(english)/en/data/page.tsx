import { datasetJsonLd, jsonLdHtml, pageMetadata } from "@/lib/seo";
import { DataExplorerV11 } from "@/components/DataExplorerV11";
import { researchCountries, researchIndicators, researchObservations } from "@/lib/researchData";
import { getRefreshManifest } from "@/lib/refreshProvenance.server";
import { monthlyComparisonData, monthlyComparisonCoverage } from "@/lib/monthlyComparisonData.server";
export const metadata = pageMetadata({ locale: "en", path: "/en/data/", title: "Data Explorer", description: "Explore traceable observations by country, indicator and year, with source and status for every value." });
export default function EnglishData() {
  return <main className="page-shell"><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(datasetJsonLd({ locale: "en", path: "/en/data/", name: "Central Europe Political Atlas — research data", description: "Traceable official observations across ten Central European countries, with sources and status for every value." })) }} /><header className="max-w-4xl border-b border-[var(--line)] pb-8"><p className="editorial-kicker">Data Explorer</p><h1 className="mt-4 text-5xl font-semibold">Explore research data</h1><p className="mt-5 leading-8 text-[var(--muted)]">Official observations by country, indicator and year, with units, sources and status. Compare countries and export the current view.</p></header><DataExplorerV11 comparisonPayload={monthlyComparisonData()} countries={researchCountries} indicators={researchIndicators} observations={researchObservations} refreshManifest={getRefreshManifest()} monthlyCoverage={monthlyComparisonCoverage()} /></main>;
}
