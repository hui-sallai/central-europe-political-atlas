"use client";
import { LocalizedContent } from "@/i18n/LocalizedContent";

import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale } from "@/i18n/LocaleProvider";
import { actionLabels } from "@/lib/uiLabels";
import { researchMethodName } from "@/content/researchMethods";
import { useScenarioParameters } from "./useScenarioParameters";

const tabs = ["run", "compare"] as const;

type TabId = (typeof tabs)[number];

export function ModelsPageTabs({ runAnalysis, compareCountries }: { runAnalysis: ReactNode; compareCountries: ReactNode }) {
  const locale = useLocale();
  const searchParams = useSearchParams();
  const { update } = useScenarioParameters();
  const tab: TabId = searchParams.get("tab") === "compare" ? "compare" : "run";
  function selectTab(next: TabId) {
    if (next !== tab) update({tab: next}, "push", "");
  }

  return <LocalizedContent>{(
    <section className="mt-4">
      <div className="research-tabs analysis-mode-tabs" role="tablist" aria-label="分析工作台导航">
        {tabs.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            className="research-tab"
            aria-selected={tab === id}
            onClick={() => selectTab(id)}
          >
            {id === "run" ? actionLabels.runAnalysis : researchMethodName("/models/?tab=compare", locale)}
          </button>
        ))}
      </div>
      <div className="mt-2">{tab === "run" ? runAnalysis : compareCountries}</div>
    </section>
  )}</LocalizedContent>;
}
