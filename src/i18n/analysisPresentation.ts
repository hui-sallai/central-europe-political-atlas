import type { AnalysisSkillRuntimeManifest } from "@/types/AnalysisSkill";
import { analysisNames } from "./presentation";

// Presentation-only, stable-ID overlays. State, eligibility, outputs and gates
// always come from the canonical registry; this file cannot activate a method.
type Presentation = { description: string; limitations: string[]; reason?: string };
export const analysisPresentation: Record<string, Presentation> = {
  composite_indicators: { description: "Combine annual indicators using transparent fixed rules. Comparisons require a common year and consistent definitions.", limitations: ["Composite indices are not forecasts, causal effects or investment advice."] },
  panel_econometrics: { description: "Estimate pooled OLS, country fixed effects, and country plus year fixed effects using the official 2015–2025 annual panel.", limitations: ["Association is not causality; fixed effects alone do not identify causal effects.", "Partially comparable definitions and pending observations are excluded from estimation.", "HC1 uses asymptotic normal inference. Country-clustered covariance uses a Student-t reference distribution with G − 1 degrees of freedom.", "Estimation uses a joint multi-country sample. A single country URL parameter does not filter the panel; choose a country set within the workspace."] },
  network_dependency: { description: "Describe bilateral goods-trade partner concentration using complete 2015–2025 partner edges for ten countries (UN Comtrade TOTAL goods, imports and exports). Outputs include HHI, leading partners, China and Germany shares, and diversification measures.", limitations: ["Concentration measures are not general centrality. Betweenness, eigenvector centrality and PageRank remain deferred until a complete regional graph is defined.", "Centrality is not political influence, concentration is not risk, and China's trade share is not political dependence."] },
  event_window_analysis: { description: "Describe monthly indicator changes around verified events: pre-event means, event-period values, post-event means and differences. This is not causal identification.", limitations: ["Only changes near an event are described; no causal effects or impacts are estimated.", "Complete windows require at least 12 pre-event monthly observations and 6 genuinely post-event observations. Shorter windows are labelled exploratory."] },
  macro_driver_explorer: { description: "Explore the role, timing, orientation, transformation and identification status of official macro-driver data.", limitations: ["Data exploration only: no causal effects, forecasts, risk scores or shock responses."] },
  reduced_form_var: { description: "Country-specific monthly reduced-form VAR workflow: transformation, stationarity checks, lag selection, estimation, stability and residual diagnostics. Coefficient estimation is available for eligible specifications; formal dynamic responses remain unavailable. Insufficient data in one country do not block others.", limitations: ["Reduced-form innovations are not identified economic shocks; dynamic responses are not causal effects.", "Orthogonalised impulse responses depend on the variable ordering. A Cholesky ordering is not structural identification.", "No country currently meets the formal baseline requirements for dynamic responses, so formal impulse responses are not published.", "The residual-autocorrelation check at 12 months remains the publication test. Finite-sample calibration studies found that lag selection and this check, taken together, reject more often than intended, and no alternative test passed the same standard; the test is therefore kept and formal impulse responses stay unavailable.", "Orthogonalised reduced-form responses are shown only when a specification meets every dynamic-response requirement.", "Readiness is assessed separately for each country, variable set, sample window and transformation. Countries that do not meet every requirement are shown as unavailable."] },
  svar: { description: "An interface for structural shock identification requiring an explicit identification strategy.", limitations: ["Not run in this edition.", "Cholesky ordering does not automatically provide structural identification."] },
  event_study: { description: "A registered causal event-study interface. Event coding alone does not identify causal effects.", limitations: ["Not run in this edition.", "Low-confidence or pending-coded events must not enter estimation."] },
  local_projections: { description: "Display frozen JK MP / CBI shocks in country-specific joint-shock, lag-augmented Local Projections, estimated on a common sample across all horizons.", limitations: ["Pointwise intervals apply to a single horizon; sup-t simultaneous bands address joint coverage of the displayed path.", "Bias correction is registered but not run.", "Finite-sample simulation is not a bias estimate for the real data. Shock concentration is not a validity test.", "Non-euro-country results represent external ECB spillovers. CBI 0.25 is a numerical normalisation only.", "This single-country method does not provide Panel LP, state dependence, SVAR or BVAR. Cross-country responses may be placed side by side descriptively, not formally ranked."] },
  panel_local_projections: { description: "Estimate dynamic responses and pointwise differences for a fixed four-country euro group and a fixed four-country non-euro group using common ECB MP / CBI shocks, lag augmentation and month-clustered inference.", reason: "Pointwise inference remains enabled for the frozen 2015–2025 eight-country sample and four common outcomes. Baseline-definition warnings remain public. Four-indicator history extension and cross-horizon joint-inference research are closed and not enabled.", limitations: ["Eight countries do not provide eight independent shocks. Panel rows are not independent shock observations.", "Results represent only this platform's fixed four-country euro group and four-country non-euro group, not the entire region.", "Only pointwise inference by horizon is provided. The studied cross-horizon procedure did not meet the 95% joint-coverage gate; joint confidence bands and whole-path significance tests are unavailable.", "Formal country-to-country difference tests are registered but not run.", "IK small-sample correction is registered but not run because of applicability limits in the author's two-shock branch.", "Croatia is excluded for the 2023 euro-entry regime break; Serbia for insufficient common monthly coverage.", "Results do not enter the country-ranking matrix and do not replace frozen single-country LP."] },
  bayesian_var: { description: "A registered Bayesian macro-dynamics interface. No priors or posterior results are produced in this edition.", reason: "A reviewable prior, prior-sensitivity and posterior-validation design has not been established; the method cannot run.", limitations: ["The method remains blocked until a reviewable prior, sensitivity and posterior-validation design exists.", "Prior assumptions must not be concealed as objective facts."] },
  causal_policy_analysis: { description: "Register policy-evaluation designs. Causal effects require defensible identification assumptions and comparison groups.", limitations: ["Not run in this edition.", "Event associations and temporal ordering cannot replace causal identification."] },
  monetary_policy_identification: { description: "Display frozen validated MP / CBI decompositions using median sign restrictions and the pinned Jarociński–Karadi author reference.", limitations: ["Identification within the JK framework does not imply an objectively true shock.", "This entry displays frozen results and does not rerun PCA, rotations or shock identification."] },
};
export function englishAnalysisSkill(skill: AnalysisSkillRuntimeManifest): AnalysisSkillRuntimeManifest {
  const overlay = analysisPresentation[skill.skill_id];
  if (!overlay) throw new Error(`Missing English analysis presentation: ${skill.skill_id}`);
  return { ...skill, name: analysisNames[skill.skill_id], description: overlay.description, limitations: overlay.limitations, reason_zh: overlay.reason, method_kind: skill.method_kind === "综合指数" ? "Composite index" : skill.method_kind === "数据探索" ? "Data exploration" : skill.method_kind === "识别方法" ? "Identification method" : skill.method_kind === "描述性网络分析" ? "Descriptive network analysis" : skill.method_kind === "描述性事件分析" ? "Descriptive event analysis" : "Estimation method" };
}

type Bilingual = { en: string; zh: string };
// Readable names for the registry's data-requirement and diagnostic IDs. The IDs stay canonical in exports.
export const analysisTermLabels: Record<string, Bilingual> = {
  "identified joint JK MP / CBI shocks": { en: "identified joint JK MP / CBI shocks", zh: "已识别的 JK 联合 MP / CBI 冲击" },
  "fixed AT DE SK SI CZ HU PL RO monthly panel": { en: "a fixed monthly panel of Austria, Germany, Slovakia, Slovenia, Czechia, Hungary, Poland and Romania", zh: "固定月度面板：奥地利、德国、斯洛伐克、斯洛文尼亚、捷克、匈牙利、波兰、罗马尼亚" },
  "registered common outcomes": { en: "registered common outcomes", zh: "已登记的共同结果变量" },
  ">=8_countries": { en: "at least 8 countries", zh: "至少 8 个国家" },
  ">=8_years": { en: "at least 8 years", zh: "至少 8 年" },
  comparable_key_variables: { en: "comparable key variables", zh: "可比的关键变量" },
  traceable_official_observations: { en: "traceable official observations", zh: "可追溯的官方观测值" },
  directed_edges: { en: "directed partner links", zh: "有方向的伙伴关系" },
  comparable_edge_weights: { en: "comparable link weights", zh: "可比的关系权重" },
  time_reference: { en: "a stated reference year", zh: "明确的参考年份" },
  verified_event_date_monthly_precision: { en: "a verified event dated to the month", zh: "日期精确到月的已核验事件" },
  monthly_outcome_series: { en: "a monthly outcome series", zh: "月度结果序列" },
  consistent_time_series: { en: "consistent time series", zh: "口径一致的时间序列" },
  documented_frequency: { en: "documented frequency", zh: "已说明的频率" },
  sufficient_lags: { en: "enough observations for the lags", zh: "足以支持滞后阶数的观测" },
  stationary_transformed_series: { en: "stationary transformed series", zh: "变换后平稳的序列" },
  explicit_identification_strategy: { en: "an explicit identification strategy", zh: "明确的识别策略" },
  verified_event: { en: "a verified event", zh: "已核验事件" },
  pre_window: { en: "a pre-event window", zh: "事件前窗口" },
  post_window: { en: "a post-event window", zh: "事件后窗口" },
  comparison_design: { en: "a comparison design", zh: "对照设计" },
  daily_monthly_or_quarterly_outcome: { en: "a daily, monthly or quarterly outcome", zh: "日度、月度或季度结果序列" },
  consistent_monthly_outcome: { en: "a consistent monthly outcome", zh: "口径一致的月度结果" },
  identified_joint_jk_shocks: { en: "identified joint JK shocks", zh: "已识别的 JK 联合冲击" },
  common_horizon_sample: { en: "one sample across all horizons", zh: "各期共用的样本" },
  validated_reference_estimator: { en: "a validated reference estimator", zh: "已验证的参考估计器" },
  documented_vintages: { en: "documented data vintages", zh: "有记录的数据版本" },
  verified_policy_timing: { en: "verified policy timing", zh: "已核验的政策时间" },
  outcome_series: { en: "an outcome series", zh: "结果序列" },
  fixed_eight_country_balance: { en: "balanced fixed eight-country panel", zh: "固定八国平衡面板" },
  time_cluster_count: { en: "number of month clusters", zh: "月份聚类数" },
  reference_alignment: { en: "agreement with the reference estimate", zh: "与参考估计一致" },
  parameterization_identity: { en: "identical parameterisation", zh: "参数设定一致" },
  outcome_identity: { en: "identical outcome definitions", zh: "结果定义一致" },
  rank_and_condition: { en: "matrix rank and conditioning", zh: "矩阵秩与条件数" },
  shock_support: { en: "shock coverage", zh: "冲击覆盖" },
  sample_coverage: { en: "sample coverage", zh: "样本覆盖" },
  multicollinearity: { en: "multicollinearity", zh: "多重共线性" },
  residual_checks: { en: "residual checks", zh: "残差检查" },
  specification_notes: { en: "specification notes", zh: "设定说明" },
  edge_coverage: { en: "partner coverage", zh: "伙伴覆盖" },
  weight_comparability: { en: "weight comparability", zh: "权重可比性" },
  isolated_nodes: { en: "countries without links", zh: "无关系的国家" },
  window_coverage: { en: "window coverage", zh: "窗口覆盖" },
  overlapping_events: { en: "overlapping events", zh: "同期其他事件" },
  missing_periods: { en: "missing months", zh: "缺失月份" },
  source_quality: { en: "source quality", zh: "来源质量" },
  timing: { en: "timing", zh: "时间" },
  transformation: { en: "transformation", zh: "变换" },
  identification_status: { en: "identification status", zh: "识别状态" },
  stationarity: { en: "stationarity", zh: "平稳性" },
  lag_selection: { en: "lag selection", zh: "滞后阶数选择" },
  stability: { en: "stability", zh: "稳定性" },
  residual_autocorrelation_h12_primary: { en: "residual autocorrelation at 12 months (main test)", zh: "12 个月残差自相关（主检验）" },
  residual_autocorrelation_h18_h24_sensitivity: { en: "residual autocorrelation at 18 and 24 months (sensitivity)", zh: "18 和 24 个月残差自相关（敏感性）" },
  residual_month_of_year: { en: "residual month-of-year pattern", zh: "残差的月份模式" },
  parameter_count_gate: { en: "observations per parameter", zh: "每个参数的观测数" },
  identification_validity: { en: "identification validity", zh: "识别有效性" },
  pre_trends: { en: "pre-event trends", zh: "事件前趋势" },
  shock_validity: { en: "shock validity", zh: "冲击有效性" },
  common_horizon_coverage: { en: "coverage at every horizon", zh: "各期覆盖" },
  lag_selection_once: { en: "lag order chosen once", zh: "滞后阶数只选一次" },
  cross_language_reference: { en: "cross-language reference check", zh: "跨语言参考核对" },
  path_covariance_validation: { en: "path covariance check", zh: "路径协方差检查" },
  sup_t_validation: { en: "simultaneous band check", zh: "联合置信带检查" },
  finite_sample_simulation: { en: "finite-sample simulation", zh: "有限样本模拟" },
  shock_support_concentration: { en: "shock concentration", zh: "冲击集中度" },
  leave_one_out_influence: { en: "leave-one-out influence", zh: "逐一剔除影响" },
  prior_sensitivity: { en: "prior sensitivity", zh: "先验敏感性" },
  convergence: { en: "convergence", zh: "收敛性" },
  posterior_predictive_checks: { en: "posterior predictive checks", zh: "后验预测检查" },
  identification_assumptions: { en: "identification assumptions", zh: "识别假设" },
  placebo_tests: { en: "placebo tests", zh: "安慰剂检验" },
  robustness: { en: "robustness", zh: "稳健性" },
  author_reference_validation: { en: "check against the authors' reference", zh: "与作者参考结果核对" },
};
export const analysisTermLabel = (id: string, locale: "en" | "zh-CN") => analysisTermLabels[id]?.[locale === "en" ? "en" : "zh"] ?? id;

// Plain-language eligibility text; the registry gate string stays canonical in exports and the machine-readable registry.
export const analysisGateText: Record<string, Bilingual> = {
  panel_local_projections: { en: "Identified joint JK shocks; a fixed, balanced panel of eight countries; identical outcome definitions; at least 96 month clusters; validated against the authors' multi-shock reference; production and release checks passed.", zh: "已识别的 JK 联合冲击；固定且平衡的八国面板；结果定义一致；至少 96 个月份聚类；已与作者多冲击参考结果核对；通过生产与发布检查。" },
  panel_econometrics: { en: "At least 8 countries, at least 8 years and at least 4 qualified key variables.", zh: "至少 8 个国家、至少 8 年、至少 4 个合格的关键变量。" },
  network_dependency: { en: "Complete bilateral partner data covering at least 95% of eligible partners.", zh: "完整的双边伙伴数据，覆盖至少 95% 的合格伙伴。" },
  event_window_analysis: { en: "A verified event dated to the month; at least 12 monthly observations before it and 6 after it (the event month is not counted). Macro-driver outcomes stay descriptive.", zh: "日期精确到月的已核验事件；事件前至少 12 个、事件后至少 6 个月度观测（事件月不计入）。宏观驱动结果只作描述。" },
  macro_driver_explorer: { en: "Official source, documented role, timing, direction, transformation and identification status.", zh: "官方来源，并说明作用、时间、方向、变换和识别状态。" },
  reduced_form_var: { en: "The formal baselines and the exploratory specification are kept separate. Each needs at least 60 consecutive monthly observations, a unit-root test matched to the specification, a lag order chosen by BIC on a common sample, at least 4 observations per parameter, a stable system and residual diagnostics at each horizon.", zh: "正式基线与探索性规格分开处理。每种规格都需要至少 60 个连续月度观测、与规格对应的单位根检验、在共同样本上按 BIC 选择滞后阶数、每个参数至少 4 个观测、系统稳定，以及各期的残差诊断。" },
  local_projections: { en: "Identified joint JK shocks; an applicable country and outcome; at least 96 observations at every horizon; a validated lag-augmented estimator and path inference.", zh: "已识别的 JK 联合冲击；适用的国家与结果变量；每一期至少 96 个观测；已验证的滞后增广估计器与路径推断。" },
  monetary_policy_identification: { en: "Replicates the pinned authors' reference results.", zh: "复现锁定版本的作者参考结果。" },
};
export const analysisGate = (skill: AnalysisSkillRuntimeManifest, locale: "en" | "zh-CN") => skill.gate ? analysisGateText[skill.skill_id]?.[locale === "en" ? "en" : "zh"] ?? skill.gate : undefined;

// Chinese presentation of limitation lines whose registry wording mixes in internal English terms.
export const chineseAnalysisLimitations: Record<string, string[]> = {
  reduced_form_var: ["简化式新息不等于已识别的经济冲击；动态响应不构成因果效应。", "正交化脉冲响应依赖变量排序；Cholesky 排序不等于结构识别。", "目前没有国家满足正式基线的动态响应要求，因此不发布正式脉冲响应。", "12 个月残差自相关检验仍是发布标准。有限样本校准研究发现，滞后阶数选择与该检验合在一起时拒绝率高于设计水平，而且没有替代检验通过同一标准；因此保留该检验，正式脉冲响应仍不可用。", "只有当某一规格满足全部动态响应要求时，才显示正交化的简化式响应。", "就绪状态按国家、变量组合、样本窗口和变换分别评估；未满足全部要求的国家显示为不可用。"],
};

