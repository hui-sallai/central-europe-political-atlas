import { useLocale } from "@/i18n/LocaleProvider";
import type { PanelAnalysisOutput, PanelCoefficient } from "@/types/PanelAnalysis";

type Props = {
  outcome: string;
  diagnostics: PanelAnalysisOutput["diagnostics"];
  rows: { label: string; estimate: PanelCoefficient }[];
  format: (value: number) => string;
};

/** Reflow the existing estimates so that neither limit is offscreen on a phone. */
export function PanelEstimateSummary({outcome, diagnostics, rows, format}: Props) {
  const en = useLocale() === "en";
  return <div data-panel-estimate-summary className="my-3 min-w-0 text-sm">
    <p className="font-semibold">{en ? "Outcome" : "结果变量"} · {outcome}</p>
    <p className="mt-1 tabular-nums">{diagnostics.year_coverage} · {diagnostics.countries} {en ? "countries" : "国"} · N = {diagnostics.observations} {en ? "country-years" : "个国家年度观测"}</p>
    <dl className="mt-2 divide-y divide-[var(--line)] border-y border-[var(--line)]">
      {rows.map(({label, estimate}) => {
        const {coefficient, ci_95_low: low, ci_95_high: high} = estimate;
        const direction = low <= 0 && high >= 0
          ? (en ? "Includes zero · direction uncertain" : "区间包含零，方向不确定")
          : low > 0 ? (en ? "Interval above zero" : "区间高于零") : (en ? "Interval below zero" : "区间低于零");
        return <div key={label} className="grid gap-1 py-2 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:items-baseline">
          <dt className="font-medium">{label}</dt>
          <dd className="flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
            <strong className="text-base">{format(coefficient)}</strong>
            <span>{en ? "95% CI" : "95% 置信区间"} [{format(low)}, {format(high)}]</span>
            <span className="text-[var(--muted)]">{direction}</span>
          </dd>
        </div>;
      })}
    </dl>
  </div>;
}
