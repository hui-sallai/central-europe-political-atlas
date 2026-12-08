import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { ResearchSectionNav } from "@/components/ResearchSectionNav";
import { ResearchQuestionEntry } from "@/components/ResearchQuestionEntry";
import { ScenarioPresetWorkbench } from "@/components/ScenarioPresetWorkbench";
import { modelCards, modelOutputs } from "@/lib/modelFramework";
import { researchCountries } from "@/lib/researchData";
import { scenarioDefinitions } from "@/lib/scenarioFramework";
import { scenarioEvidenceLinks, scenarioRegionalContexts } from "@/lib/scenarioResearch";

export const metadata: Metadata = pageMetadata({ title: "Scenario analysis", description: "Compare country scores under changes in inflation, budget balances, industrial electricity prices or export demand.", path: "/en/scenarios/", locale: "en" });

export default function ScenariosPage() {
  return <main className="page-shell">
    <header className="border-b border-[var(--line)] pb-4">
      <h1 className="text-3xl font-semibold sm:text-4xl">Scenario analysis</h1>
      <ResearchSectionNav locale="en" active="scenarios" />
      <ResearchQuestionEntry surface="scenarios" />
    </header>
    <ScenarioPresetWorkbench countries={researchCountries} definitions={scenarioDefinitions} cards={modelCards} outputs={modelOutputs} regionalContexts={scenarioRegionalContexts} evidence={scenarioEvidenceLinks} />
  </main>;
}
