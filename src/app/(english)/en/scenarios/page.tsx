import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { ScenarioPresetWorkbench } from "@/components/ScenarioPresetWorkbench";
import { modelCards, modelOutputs } from "@/lib/modelFramework";
import { researchCountries } from "@/lib/researchData";
import { scenarioDefinitions } from "@/lib/scenarioFramework";
import { scenarioEvidenceLinks, scenarioRegionalContexts } from "@/lib/scenarioResearch";

export const metadata: Metadata = pageMetadata({ title: "Scenario presets", description: "Conditional parameter presets with baseline comparisons, transmission assumptions and contextual evidence. Not forecasts.", path: "/en/scenarios/", locale: "en" });

export default function ScenariosPage() {
  return <main className="page-shell">
    <header className="max-w-4xl pb-6">
      <h1 className="text-3xl sm:text-4xl font-semibold">Conditional scenario presets</h1>
      <p className="mt-5 text-base leading-8 text-[var(--muted)]">Parameter presets for analysis methods. Results are not forecasts.</p>
      <Link href="/en/models/" className="mt-5 inline-flex rounded-lg border border-[var(--line)] px-4 py-2 text-sm font-semibold">Return to Analysis Workbench</Link>
    </header>
    <ScenarioPresetWorkbench countries={researchCountries} definitions={scenarioDefinitions} cards={modelCards} outputs={modelOutputs} regionalContexts={scenarioRegionalContexts} evidence={scenarioEvidenceLinks} />
  </main>;
}
