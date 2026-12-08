import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { ResearchSectionNav } from "@/components/ResearchSectionNav";
import { ResearchQuestionEntry } from "@/components/ResearchQuestionEntry";
import { ScenarioPresetWorkbench } from "@/components/ScenarioPresetWorkbench";
import { modelCards, modelOutputs } from "@/lib/modelFramework";
import { researchCountries } from "@/lib/researchData";
import { scenarioDefinitions } from "@/lib/scenarioFramework";
import { scenarioEvidenceLinks, scenarioRegionalContexts } from "@/lib/scenarioResearch";

export const metadata: Metadata = pageMetadata({ title: "情景分析", description: "调整通胀、财政余额、工业电价或出口需求假设，比较各国基线与情景得分。", path: "/scenarios/" });

export default function ScenariosPage() {
  return (
    <main className="page-shell">
      <header className="border-b border-[var(--line)] pb-4">
        <h1 className="text-3xl font-semibold sm:text-4xl">情景分析</h1>
        <ResearchSectionNav locale="zh-CN" active="scenarios" />
        <ResearchQuestionEntry surface="scenarios" />
      </header>
      <ScenarioPresetWorkbench
        countries={researchCountries}
        definitions={scenarioDefinitions}
        cards={modelCards}
        outputs={modelOutputs}
        regionalContexts={scenarioRegionalContexts}
        evidence={scenarioEvidenceLinks}
      />
    </main>
  );
}
