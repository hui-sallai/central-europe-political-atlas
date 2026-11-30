import type { Locale } from "@/i18n/config";
import type { FatsCell, FatsEligibility, FatsFramework, FatsMeasure } from "./fatsResearch";

type Copy = [string, string];
export const fatsMeasureNames: Record<FatsMeasure, Copy> = {
  enterprises: ["企业数", "Enterprises"],
  employment: ["从业人员（含自雇）", "Employees and self-employed persons"],
  value_added: ["增加值", "Value added"],
  turnover: ["营业额", "Turnover"],
};
const tiers: Record<FatsEligibility, Copy> = {
  strict: ["精确行业总体核对通过", "Exact industry population match"],
  qualified_parent_only: ["仅上级行业总体核对通过", "Parent section verified only"],
  definition_or_population_mismatch: ["定义或总体不一致", "Definition or population differs"],
  population_unverified: ["总体尚未得到核实", "Population unverified"],
  unavailable: ["无法计算", "Unavailable"],
};
const shortIndustries: Record<string, string> = {
  "B-S_X_O_S94": "商业经济（B–S，不含 O、S94）", "B-N_S95_X_K": "商业经济（B–N、S95，不含 K）",
  B: "采矿和采石业", C: "制造业", C26: "计算机、电子及光学产品", C27: "电气设备",
  C28: "机械设备", C29: "汽车、挂车及半挂车", C29_C30: "汽车、挂车、半挂车及其他运输设备",
  D: "电力、燃气、蒸汽和空调供应", F: "建筑业", G: "批发和零售业", K: "金融和保险业",
};
const t = (locale: Locale, zh: string, en: string) => locale === "en" ? en : zh;
export function fatsIndustryLabel(code: string, official: string | undefined, locale: Locale) {
  return (locale === "en" ? undefined : shortIndustries[code]) ?? official ?? code;
}
export function fatsEligibilityLabel(eligibility: FatsEligibility, locale: Locale) {
  return tiers[eligibility][locale === "en" ? 1 : 0];
}
export function fatsMeasureLabel(measure: FatsMeasure, framework: FatsFramework, locale: Locale) {
  if (measure === "turnover") {
    return framework === "ifats_ebs" ? t(locale, "净营业额", "Net turnover") : t(locale, "营业额或已签保单毛保费", "Turnover or gross premiums written");
  }
  if (measure === "value_added" && framework === "ifats_fats") return t(locale, "按要素成本计的增加值", "Value added at factor cost");
  return fatsMeasureNames[measure][locale === "en" ? 1 : 0];
}
export function fatsCellStatus(cell: FatsCell | null, locale: Locale) {
  if (!cell) return t(locale, "此提取范围内无观测", "No observation in this extract");
  const flag = cell.flag || "";
  const labels: Record<string, Copy> = {
    C: ["保密", "confidential"], n: ["不予公布", "not for publication"], z: ["不适用", "not applicable"], d: ["定义不同", "definition differs"], b: ["时间序列断点", "series break"],
    p: ["临时", "provisional"], u: ["可靠性偏低", "low reliability"], e: ["估计值", "estimated"],
  };
  const meanings = Object.entries(labels).filter(([code]) => flag.includes(code)).map(([, name]) => name[locale === "en" ? 1 : 0]);
  const state = cell.value == null ? t(locale, "无公布数值", "No published value") : t(locale, "已公布", "Published");
  return [state, ...meanings, flag].filter(Boolean).join(" · ");
}

const reasons: Record<string, Copy> = {
  controller_descriptive: ["以全体外国控制企业活动为分母", "Denominator is all foreign-controlled enterprise activity"],
  unsupported_selection: ["缺少此组合的来源序列", "No source series for this selection"],
  controller_not_acquired: ["此控制经济体未纳入本次提取范围", "Controller outside the acquired series"],
  controller_absent_or_outside_retained_scope: ["此控制经济体单元缺失或不在保留范围内", "Controller cell absent or outside retained scope"],
  controller_variable_not_acquired: ["此指标未提取控制经济体分项", "Controller breakdown not acquired for this measure"],
  country_outside_framework: ["报告国家不在该框架的准入范围", "Reporting country outside this framework’s admitted coverage"],
  year_outside_framework: ["年份超出此统计框架", "Year outside this statistical framework"],
  nonpositive_denominator: ["分母小于或等于零", "Denominator is zero or negative"],
  denominator_absent: ["原始回复无分母单元", "Denominator absent from source response"],
  numerator_absent: ["原始回复无分子单元", "Numerator absent from source response"],
  no_matching_sbs_code: ["SBS 中无对应行业代码", "No matching industry code in SBS"],
  pair_definition_flag: ["分子或分母有定义差异标记", "Source marks a definition difference in the numerator or denominator"],
  confidential: ["保密单元", "Confidential cell"],
  unavailable_flagged: ["来源单元带标记，无公布数值", "Flagged source cell without a published value"],
  not_for_publication: ["来源标明不予公布", "Source designates cell not for publication"],
  not_applicable: ["来源标明不适用", "Source marks cell not applicable"],
};
const populationReasons: Record<string,Copy> = {
  match: ["差异在 2% 以内", "within 2%"],
  mismatch: ["差异超过 2%", "differs by more than 2%"],
  definition_flag: ["带有定义差异标记", "definition difference flagged"],
  absent_in_response: ["缺少直接观测", "direct observation absent"],
  confidential: ["直接观测保密", "direct cell confidential"],
  unavailable_flagged: ["直接观测带标记且无数值", "direct cell missing with a source flag"],
  nonpositive: ["核对数值非正", "nonpositive comparison value"],
};
export function fatsReasonLabel(reason: string, locale: Locale): string {
  const index = locale === "en" ? 1 : 0;
  const population = /^(exact|parent)_(.+)$/.exec(reason);
  if (population && populationReasons[population[2]]) {
    const level = population[1] === "exact" ? t(locale, "精确行业", "Exact industry") : t(locale, "上级行业", "Parent section");
    return level + " · " + populationReasons[population[2]][index];
  }
  if (reason.startsWith("denominator_") && reasons[reason.slice(12)]) {
    return t(locale, "分母", "Denominator") + " · " + reasons[reason.slice(12)][index];
  }
  return reasons[reason]?.[index] ?? t(locale, "尚无核验结果", "Verification unavailable");
}
