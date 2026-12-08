"use client";
import { LocalizedContent } from "@/i18n/LocalizedContent";

import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useScenarioParameters } from "./useScenarioParameters";

const tabs = [
  { id: "run", label: "运行分析" },
  { id: "compare", label: "指标与综合指数比较" },
] as const;

type TabId = (typeof tabs)[number]["id"];

export function ModelsPageTabs({ runAnalysis, compareCountries }: { runAnalysis: ReactNode; compareCountries: ReactNode }) {
  const searchParams = useSearchParams();
  const { update } = useScenarioParameters();
  const tab: TabId = searchParams.get("tab") === "compare" ? "compare" : "run";
  function selectTab(next: TabId) {
    if (next !== tab) update({tab: next}, "push", "");
  }

  return <LocalizedContent>{(
    <section className="mt-4">
      <div className="research-tabs analysis-mode-tabs" role="tablist" aria-label="分析工作台导航">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            className="research-tab"
            aria-selected={tab === item.id}
            onClick={() => selectTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="mt-2">{tab === "run" ? runAnalysis : compareCountries}</div>
    </section>
  )}</LocalizedContent>;
}
