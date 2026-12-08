import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { researchMethodName } from "@/content/researchMethods";
import { ResearchSectionNav } from "./ResearchSectionNav";
import { LocalizedContent } from "@/i18n/LocalizedContent";
import { Suspense } from "react";
import { AnalysisWorkbench } from "@/components/AnalysisWorkbench";
import { CountryComparisonMatrix, type ComparisonMatrixData, type MatrixCell, type MatrixColumnMeta } from "@/components/CountryComparisonMatrix";
import { ModelComparisonBoard } from "@/components/ModelComparisonBoard";
import { ResearchQuestionEntry } from "./ResearchQuestionEntry";
import { ModelsPageTabs } from "@/components/ModelsPageTabs";
import { buildIndicatorComparisonColumn } from "@/lib/indicatorComparison";
import { buildModelComparison, type ModelComparisonResult } from "@/lib/modelComparisonGate";
import { modelCards, modelOutputs } from "@/lib/modelFramework";
import { researchCountries, researchIndicators, researchObservations } from "@/lib/researchData";
import { NationalComparisonWorkspace } from "./NationalComparisonWorkspace";


const matrixIndicatorIds = ["real_gdp_growth", "hicp_inflation", "unemployment_rate", "gdp_per_capita_eur"] as const;

function buildMatrixData(comparisons: ModelComparisonResult[]): ComparisonMatrixData {
  const indicatorColumns = matrixIndicatorIds.map((indicatorId) => buildIndicatorComparisonColumn(indicatorId, researchCountries));

  const columns: MatrixColumnMeta[] = [
    ...indicatorColumns.map((column) => ({
      id: column.indicator_id,
      label: column.label,
      kind: "indicator" as const,
      unit: column.unit,
      comparison_year: column.comparison_year,
      eligible_country_count: column.eligible_country_count,
      total_countries: column.total_countries,
      heat_enabled: column.heat_enabled,
      unavailability_note: column.unavailability_note,
    })),
    ...comparisons.map((comparison) => ({
      id: comparison.gate.model_id,
      label: comparison.gate.model_name_zh,
      kind: "model" as const,
      unit: "score",
      comparison_year: comparison.gate.comparison_year,
      eligible_country_count: comparison.gate.eligible_country_count,
      total_countries: comparison.gate.total_countries,
      heat_enabled: comparison.gate.comparison_year !== null && comparison.gate.eligible_country_count >= 2,
      unavailability_note: comparison.gate.comparison_year === null ? "comparison unavailable：该模型没有可比的共同年份。" : null,
    })),
  ];

  const rows = researchCountries.map((country) => {
    const cells: Record<string, MatrixCell> = {};
    for (const column of indicatorColumns) {
      cells[column.indicator_id] = column.values[country.slug] ?? { value: null, year: column.comparison_year, comparable: false };
    }
    for (const comparison of comparisons) {
      const output = comparison.eligible.find((item) => item.country_slug === country.slug);
      cells[comparison.gate.model_id] = {
        value: output?.score ?? null,
        year: comparison.gate.comparison_year,
        comparable: Boolean(output && output.score !== null),
      };
    }
    return { slug: country.slug, name_zh: country.name_zh, name: country.name, cells };
  });

  return { columns, rows };
}

export function ModelsPageContent({ locale }: { locale: Locale }) {
  const comparisons = modelCards.map((card) => buildModelComparison(card, researchCountries));
  const matrixData = buildMatrixData(comparisons);

  return <LocalizedContent labels={{"选择分析方法，或比较各国经济观测。":"Choose an analysis method or compare national economic observations.","选择指标、2–10 个国家与时期。":"Choose an indicator, 2–10 countries and a period."}}>{(
    <main className="page-shell">
      <ResearchSectionNav active="analysis" locale={locale} />
      <header className="grid items-start gap-x-8 gap-y-3 md:grid-cols-2">
        <div>
          <h1 className="text-3xl sm:text-4xl font-semibold">分析工作台</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">选择分析方法，或比较各国经济观测。</p>
        </div>
        <div className="min-w-0 md:row-span-2"><ResearchQuestionEntry surface="analysis" /></div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm"><Link href="/methodology#models" className="underline">查看方法说明</Link></div>
      </header>
      <Suspense fallback={<p className="mt-8 min-h-[75vh] border-y border-[var(--line)] py-10 text-center text-sm text-[var(--muted)]">正在加载分析工作台…</p>}>
        <ModelsPageTabs
          runAnalysis={<div id="analysis-controls"><AnalysisWorkbench countries={researchCountries} cards={modelCards} outputs={modelOutputs} /></div>}
          compareCountries={
          <section aria-labelledby="cross-country-comparison-title">
            <header className="max-w-4xl pb-6">
              <h2 id="cross-country-comparison-title" className="text-2xl font-semibold">{researchMethodName("/models/?tab=compare", locale)}</h2>
              <p className="mt-4 text-base leading-8 text-[var(--muted)]">选择指标、2–10 个国家与时期。</p>
            </header>
            <NationalComparisonWorkspace countries={researchCountries} indicators={researchIndicators} observations={researchObservations}/>
            <details className="mt-6"><summary className="cursor-pointer font-semibold">已发布模型结果的比较与方法限制</summary><ModelComparisonBoard comparisons={comparisons}/><CountryComparisonMatrix data={matrixData}/></details>
          </section>
          }
        />
      </Suspense>
    </main>
  )}</LocalizedContent>;
}
