"use client";
import Link from "next/link";
import { useLocale } from "@/i18n/LocaleProvider";
import { LocalizedContent } from "@/i18n/LocalizedContent";
import { analysisGate, analysisTermLabel, chineseAnalysisLimitations, englishAnalysisSkill } from "@/i18n/analysisPresentation";
import { methodStateLabels } from "@/lib/analysisSkills";
import { getResearchPackageFilename } from "@/lib/releaseMetadata";
import type { AnalysisSkillRuntimeManifest } from "@/types/AnalysisSkill";
import { NotebookCollect } from "./NotebookCollect";
import { PLATFORM_BASE_URL } from "@/lib/releaseMetadata";

const FREQUENCY_ZH: Record<string, string> = { annual: "年度", quarterly: "季度", monthly: "月度", daily: "日度", event: "事件" };

const workbenchActions: Record<string, [string, string]> = {
  composite_indicators: ["按所选国家和年份计算固定规则分数。可用的情景按输入假设重算。", "Calculate a fixed-rule score for a country and year. Available scenarios recalculate the score under your assumption."],
  panel_econometrics: ["按所选国家、年份和解释变量重新估计年度面板系数。", "Re-estimate annual panel coefficients for the selected countries, years and explanatory variables."],
  reduced_form_var: ["用所选月度数据估计 VAR 系数。能否出数取决于样本和平稳性检验。", "Estimate VAR coefficients from the selected monthly series, subject to sample and stationarity checks."],
  local_projections: ["切换国家、指标和冲击分量，查看已发布的逐月响应及区间。", "Select a country, outcome and shock component to view published monthly responses and intervals."],
  panel_local_projections: ["选择指标与冲击分量，查看已发布的两组响应、组间差值及逐期区间。", "Choose an outcome and shock component to view published group responses, differences and pointwise intervals."],
  monetary_policy_identification: ["按月份查看已发布的货币政策冲击或央行信息冲击。", "View the published monetary policy or central bank information shock for a month."],
  network_dependency: ["按国家、年份和进出口方向查看已发布的贸易份额与集中度，并计算所选差值。", "View published trade shares and concentration by country, year and trade flow, and compare their differences."],
  event_window_analysis: ["选择事件和月度序列，计算事件前后的观测均值与差值。", "Choose an event and monthly series to calculate observed averages and changes around the event."],
  macro_driver_explorer: ["按国家或地区与变换口径查看已发布的月度观测。", "View published monthly observations by country or area and transformation."],
};

export function AnalysisSkillCard({ skill: canonicalSkill }: { skill: AnalysisSkillRuntimeManifest }) {
  const locale = useLocale();
  const skill = locale === "en" ? englishAnalysisSkill(canonicalSkill) : canonicalSkill;
  const notebookWarnings = { "zh-CN": [...canonicalSkill.limitations], en: [...englishAnalysisSkill(canonicalSkill).limitations] };
  if (canonicalSkill.skill_id === "reduced_form_var") {
    notebookWarnings["zh-CN"].push("系数估计可用；正式动态响应与正式 IRF 均不可发布。");
    notebookWarnings.en.push("Coefficient estimation is available; formal dynamic responses and formal IRFs are unavailable for publication.");
  }
  const en = locale === "en";
  // The method selector already names the method; an active method needs no state label. Boundaries, data needs,
  // diagnostics and technical records share one disclosure so the workbench below starts sooner.
  return <LocalizedContent><article className="mt-3 min-w-0" id={skill.skill_id}>
    {skill.state!=="active" ? <p className="editorial-kicker">{en?'Research method':'研究方法'} · {methodStateLabels[skill.state]}</p> : null}
    <h2 className={skill.state!=="active" ? "mt-3 text-2xl font-semibold" : "sr-only"}>{skill.name}</h2>
    <p className="mt-3 text-sm leading-7">{workbenchActions[skill.skill_id]?.[en ? 1 : 0] ?? skill.description}</p>
    <div className="mt-3"><NotebookCollect label={skill.skill_id === "panel_econometrics" ? (en ? "Save method to notebook" : "收藏方法到研究笔记") : undefined} create={() => ({ type: "method", title: canonicalSkill.name, labels: { "zh-CN": canonicalSkill.name, en: englishAnalysisSkill(canonicalSkill).name }, url: `${PLATFORM_BASE_URL.replace(/\/$/, "")}${en ? "/en" : ""}/models/?tab=run&skill=${canonicalSkill.skill_id}`, canonical_ids: [canonicalSkill.skill_id], countries: [], periods: [], sources: [], layer: "method_registry", comparability: "methodological_reference_not_a_result", warnings: notebookWarnings["zh-CN"], warning_labels: notebookWarnings, metadata: { state: canonicalSkill.state, purpose: skill.description, supported_data: skill.required_data, readiness: canonicalSkill.gate ?? canonicalSkill.readiness_reference ?? "", reference: canonicalSkill.citation } })} /></div>
    {skill.state!=="active" ? <p role="status" className="mt-3 text-sm">{en?"This method is not available for calculation. Registration does not constitute publication approval.":"此方法当前不提供计算；登记不代表通过发布准入。"}</p> : null}
    {skill.skill_id==='reduced_form_var'?<p role="note" className="mt-3 text-sm">{en?'Coefficient estimation remains separate from publication: formal dynamic responses and IRFs are blocked.':'系数估计与结果发布分开：正式动态响应与 IRF 仍禁止发布。'}</p>:null}
    <details className="advanced-disclosure mt-4" data-method-scope><summary>{en?'Scope, data and diagnostics':'适用范围、数据与诊断'}</summary>
      {skill.reason_zh?<p role="note" className="mt-2 text-sm">{skill.reason_zh}</p>:null}
      <ul className="mt-2 space-y-2 text-sm text-[var(--muted)]">{(en ? skill.limitations : chineseAnalysisLimitations[skill.skill_id] ?? skill.limitations).map((line) => <li key={line}>{line}</li>)}</ul>
      {skill.supported_frequency?.length?<p className="mt-3 text-sm">{en?'Frequency: ':'频率：'}{skill.supported_frequency.map(f=>en?f:FREQUENCY_ZH[f]??f).join(' / ')}</p>:null}
      <p className="mt-2 text-sm">{en?'Data needed: ':'数据需求：'}{skill.required_data.map((id) => analysisTermLabel(id, locale)).join(en ? "; " : "；") || (en?"published, validated data outputs":"已发布、已验证的数据输出")}</p>
      <p className="mt-2 text-sm">{en?'Eligibility: ':'准入条件：'}{analysisGate(skill, locale) ?? (en?"the method registry state and data validation results":"以方法登记状态及数据验证结果为准")}</p>
      <p className="mt-2 text-sm">{en?'Diagnostics: ':'诊断：'}{skill.diagnostics.map((id) => analysisTermLabel(id, locale)).join(en ? "; " : "；")}</p>
      <div className="mt-3 flex flex-wrap gap-4 text-sm"><Link href={en?'/en/methodology#analysis-registry':'/methodology#analysis-registry'}>{en?'Methodology':'方法说明'}</Link><a href="/research-data/analysis_skill_registry.json">{en?'Machine-readable method registry':'机器可读方法登记'}</a><a href={`/research-data/${getResearchPackageFilename()}`}>{en?'Research data package':'研究数据包'}</a></div>
    </details>
  </article></LocalizedContent>;
}
