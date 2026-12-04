import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { ScenarioPresetWorkbench } from "@/components/ScenarioPresetWorkbench";
import { modelCards, modelOutputs } from "@/lib/modelFramework";
import { researchCountries } from "@/lib/researchData";
import { scenarioDefinitions } from "@/lib/scenarioFramework";
import { scenarioEvidenceLinks, scenarioRegionalContexts } from "@/lib/scenarioResearch";

export const metadata: Metadata = pageMetadata({ title: "情景预设", description: "在透明分析方法上运行条件式冲击预设，并比较基线、结果、传导与证据。", path: "/scenarios/" });

export default function ScenariosPage() {
  return (
    <main className="page-shell">
      <header className="max-w-4xl pb-6"><h1 className="text-3xl sm:text-4xl font-semibold">条件式情景预设</h1><p className="mt-5 text-base leading-8 text-[var(--muted)]">分析方法的参数预设；结果不是预测。</p><Link href="/models" className="mt-5 inline-flex rounded-lg border border-[var(--line)] px-4 py-2 text-sm font-semibold">返回 Analysis Workbench</Link></header>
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
