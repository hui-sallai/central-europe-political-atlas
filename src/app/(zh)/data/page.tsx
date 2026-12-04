import type { Metadata } from "next";
import { datasetJsonLd, jsonLdHtml, pageMetadata } from "@/lib/seo";
import { DataExplorerV11 } from "@/components/DataExplorerV11";
import { researchCountries, researchIndicators, researchObservations } from "@/lib/researchData";
import { getRefreshManifest } from "@/lib/refreshProvenance.server";
import { monthlyComparisonData, monthlyComparisonCoverage } from "@/lib/monthlyComparisonData.server";

export const metadata: Metadata = pageMetadata({ title: "Data Explorer", description: "按国家、指标与年份浏览可追溯观测值并下载研究数据。", path: "/data/" });

export default function DataPage() {
  return (
    <main className="page-shell">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(datasetJsonLd({ path: "/data/", name: "Central Europe Political Atlas — research data", description: "Traceable official observations for ten Central European countries: annual national indicators, high-frequency and macro-driver series, descriptive historical coverage and regional facts, with sources and status for every value." })) }} />
      <header className="max-w-4xl pb-6">
        <h1 className="text-3xl sm:text-4xl font-semibold">研究数据浏览</h1>
        <p className="mt-5 text-base leading-8 text-[var(--muted)]">按国家、指标和年份查看官方观测值。</p>
      </header>
      <DataExplorerV11 comparisonPayload={monthlyComparisonData()} countries={researchCountries} indicators={researchIndicators} observations={researchObservations} refreshManifest={getRefreshManifest()} monthlyCoverage={monthlyComparisonCoverage()} />
    </main>
  );
}
