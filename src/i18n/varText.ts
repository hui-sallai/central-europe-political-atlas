// Reviewed reduced-form VAR presentation. No diagnostic decision is translated into a new state.
export const varText: Record<string, string> = {
  "单国月度简化式 VAR：变换 → 平稳性检验 → 滞后选择 → 估计 → 稳定性与残差诊断 → 动态响应。简化式创新不等于已识别经济冲击；SVAR 保持未开放，已识别冲击的 Local Projections 在上方独立工作台运行。": "Country-specific monthly reduced-form VAR: transformation → stationarity checks → lag selection → estimation → stability and residual diagnostics → conditional dynamic responses. Reduced-form innovations are not identified economic shocks. SVAR remains inactive; Local Projections with identified shocks run in a separate workspace.",
  "VAR 系数估计功能已启用；当前正式 v1/v2 baseline 的动态响应可发布国家均为 0。只有通过完整 horizon-specific 诊断门的结果才会显示响应曲线。": "VAR coefficient estimation is enabled. The number of countries eligible for formal dynamic-response publication is zero for both v1 and v2 baselines. Response curves require the complete horizon-specific diagnostic gate.",
  "正式动态响应当前不可发布。": "Formal dynamic responses cannot currently be published.",
  "VAR 系数估计可以正常使用，这并不表示估计器本身失败。发布动态响应所需的残差诊断门在多轮有限样本校准研究后仍未解决：现行渐近 Portmanteau 和研究过的 bootstrap 都未被验证为可靠的发布规则。历史诊断结果只作为证据保留，并不表示这些国家模型已被证明设定错误；目前也没有获准的替代诊断或模型扩展。": "VAR coefficient estimation remains available; the estimator itself has not failed. The residual-diagnostic publication gate remains unresolved after several rounds of finite-sample calibration studies. Neither the current asymptotic Portmanteau procedure nor the studied bootstraps were validated as reliable publication rules. Historical diagnostics are retained as evidence, not proof that these country models are misspecified. No replacement diagnostic or model extension is authorised.",
  "BIC（默认）": "BIC (default)", "个月": "months", "月度对数差分 · 100 × Δlog(x)": "Monthly log difference · 100 × Δlog(x)", "12个月对数变化 · 100 × [log(x_t)-log(x_t-12)]": "12-month log change · 100 × [log(x_t)-log(x_t-12)]", "一阶差分 · Δx": "First difference · Δx", "水平值（level）": "Level",
  "VAR 可估计：": "VAR estimable:", "· 动态响应可用：": "· Dynamic responses available:", "· 有效观测：": "· Effective observations:", "否": "No",
  "主残差 Portmanteau 诊断 h=12 未通过；动态响应暂不可用": "Primary residual Portmanteau diagnostic h=12 failed; dynamic responses unavailable",
  "季节控制：": "Seasonal controls:", "月度虚拟变量（11）": "Monthly dummies (11)", "正式 baseline v1": "Formal baseline v1", "正式 baseline v2 · 季节控制": "Formal baseline v2 · seasonal controls", "探索性变换": "Exploratory transformations",
  "探索性规格不能替代正式基线，也不能据此激活正式 IRF。": "Exploratory specifications do not replace formal baselines or activate formal IRFs.",
  "运行前检查 ·": "Pre-run checks ·", "正式 baseline": "Formal baseline", "探索性规格": "Exploratory specification", "用户自定义规格": "User-defined specification",
  "共同有效月份": "Common effective months", "，低于 60。": ", below 60.", "；当前变量数最多允许": "; the current variable count permits at most", "阶。": "lags.", "请求最大滞后": "Requested maximum lag", "阶，实际将不超过": "lags; the actual maximum will not exceed",
  "确定性规格：": "Deterministic specification:", "常数项 + 月度虚拟变量（11）；原始 HICP 仍为 NSA": "Constant + monthly dummies (11); original HICP remains NSA", "常数项；季节控制：无": "Constant; no seasonal controls", "变量顺序：": "Variable ordering:",
  "请使用 YYYY-MM 月份格式，并选择 2–4 个变量。": "Use YYYY-MM month format and select 2–4 variables.", "共同有效样本存在内部月份缺口；必须先调整窗口或变量。": "The common effective sample has internal monthly gaps; adjust the window or variables first.", "无法运行 VAR：高频月度数据未能加载。": "VAR cannot run because high-frequency monthly data could not be loaded.",
  "最新可用月份": "Latest available month", "样本窗口": "Sample window", "变换": "Transformation", "平稳性规格": "Stationarity specification", "ADF 统计量": "ADF statistic", "5% 临界值": "5% critical value", "p 值": "p-value", "正式判断": "Formal decision", "不提供伪精确值": "No false precision provided", "变量 · 滞后": "Variable · lag", "规格：": "Specification:", "变量 VAR(": "variable VAR(", "常数项 + 11 个月份虚拟变量": "Constant + 11 monthly dummies", "常数项": "Constant", "· 最大根模": "· Maximum root modulus", "参数 =": "Parameters =", "（≥4 通过）": "(≥4 passes)",
  "滞后预检": "Lag precheck", "请求": "Requested", "· 上限": "· Upper bound", "· 实际候选上限": "· Actual candidate upper bound", "主诊断 h=12 · Q=": "Primary diagnostic h=12 · Q=",
  "完整滞后系数矩阵与确定性项系数包含在下载结果中；主屏不展开几十个系数。": "Downloads contain complete lag-coefficient matrices and deterministic-term coefficients; the main display does not expand every coefficient.",
  "（诊断门未通过）": "(diagnostic gate failed)", "冲击变量：": "Shock variable:", "；响应单位与对应变换后变量一致。": "; response units match the corresponding transformed variable.", "的响应": "response", "冲击的响应路径": "shock response path", "期末值": "Final-horizon value",
  "动态响应未通过当前诊断门。": "Dynamic responses failed the current diagnostic gate.", "当前规格不生成响应曲线。": "No response curves are produced for this specification.",
  "1% / 5% / 10% 临界值": "1% / 5% / 10% critical values", "滞后": "Lag", "校准 / 历史参考": "Calibration / historical reference", "季节持续性": "Seasonal persistence", "结构突变状态": "Structural-break status", "· 旧参考": "· Historical reference", "· 警示": "· Warning",
  "正式基线 v1 使用含常数项的 ADF 检验；v2 使用含月度虚拟变量的 ADF 检验，临界值按每个样本节点 50,000 次模拟校准（以 1 月为参照月），并保留此前按 MacKinnon 常规临界值作出的历史判断。经验分布未发布，因此 p 值留空；HEGY 季节单位根检验未提供，Zivot–Andrews 结构突变检验已登记但未运行。": "Formal baseline v1 uses the ADF test with a constant; v2 uses the ADF test with monthly dummies, with critical values calibrated by 50,000 simulations per sample node (January as the reference month), and keeps the earlier decisions made with standard MacKinnon critical values. The empirical distribution is not published, so p-values are left blank. The HEGY seasonal unit-root test is not provided; the Zivot–Andrews structural-break test is registered but not run.",
  "自由参数": "Free parameters", "口径": "Definition", "BIC 正式基线": "BIC formal baseline", "诊断充分备选（探索性）": "Diagnostic-adequate alternative (exploratory)", "候选": "Candidate", "正式 baseline 始终使用 BIC 选定的": "The formal baseline always uses the BIC-selected", "阶；": "lags;", "阶只登记为诊断充分备选，不替换正式结果。": "lags are registered only as a diagnostic-adequate alternative and do not replace formal results.", "当前没有登记更高阶诊断充分备选。": "No higher-lag diagnostic-adequate alternative is registered.",
  "残差自相关敏感性（调整 Portmanteau）": "Residual-autocorrelation sensitivity (adjusted Portmanteau)", "VAR 滞后": "VAR lags", "诊断视野 h": "Diagnostic horizon h", "未检验": "Not tested", "h=12 为主诊断；h=18/24 是视野敏感性门。残差 LM：": "h=12 is the primary diagnostic; h=18/24 are horizon-sensitivity gates. Residual LM:", "最大根模": "Maximum root modulus", "不稳定": "Unstable", "个有效月 · 剔除": "effective months · excluded",
  "残差月份模式": "Residual month-of-year patterns", "· 均值": "· Mean", "该表用于比较常数项基线与月份控制基线的残差季节结构，不用于挑选更好看的结果。": "This table compares residual seasonal structure in constant-only and month-controlled baselines, not to select more attractive results.",
  "ACF / PACF 与季节持续性": "ACF / PACF and seasonal persistence", "近似 95% 带": "Approximate 95% band", "未触发描述性警示": "No descriptive warning triggered",
  "ACF/PACF 与 ±1.96/√N 近似带仅作描述，不进入 formal stationarity gate；lag-12 自相关明显也不等于确认 seasonal unit root。": "ACF/PACF and ±1.96/√N bands are descriptive only, not part of the formal stationarity gate. Strong lag-12 autocorrelation does not establish a seasonal unit root.",
  "历史参考标记": "Historical reference markers", "COVID-19 历史参考": "COVID-19 historical reference", "2021 H2 通胀上行历史参考": "2021 H2 inflation rise: historical reference", "乌克兰战争 / 能源价格冲击历史参考": "War in Ukraine / energy-price shock: historical reference", "缺失": "Missing", "每条变换后观测可追溯到原始观测 ID（共": "Each transformed observation is traceable to original observation IDs (", "条，见下载结果）。": "records; see downloads).",
  "本模型是单国月度简化式 VAR：每个方程使用相同滞后和确定性项做 OLS 估计，滞后阶数由共同有效样本上的": "This is a country-specific monthly reduced-form VAR. Each equation uses OLS with the same lags and deterministic terms. Lag order is selected on the common effective sample by",
  "选择，稳定性按伴随矩阵特征根判定。调整 Portmanteau 的 h=12 是主诊断，h=18/24 是较长视野敏感性门。当前未实现多元残差 LM。": "; stability is assessed using companion-matrix roots. Adjusted Portmanteau at h=12 is primary; h=18/24 are longer-horizon sensitivity gates. Multivariate residual LM is not implemented.",
  "动态响应为正交化简化式 IRF（Cholesky）：结果依赖变量排序，排序见「变量顺序」。当前版本不提供置信区间。SVAR（结构识别）已登记但未运行；Local Projections 使用独立的 JK 识别冲击与门禁，不能由 Cholesky 排序自动替代。": "Dynamic responses, when eligible, are orthogonalised reduced-form IRFs (Cholesky) and depend on the displayed variable ordering. No confidence intervals are provided. SVAR is registered but not run. Local Projections use separate JK-identified shocks and gates, which Cholesky ordering cannot replace.",
  "正式 baseline v1 与 v2 均预注册且并列保留：v1 使用 constant VAR + constant ADF；v2 使用 seasonal-control VAR + finite-sample calibrated seasonal-dummy ADF。v2 的 11 个月份虚拟变量是系统级确定性控制，主要吸收剩余 calendar/month effects，不把 NSA HICP 改称季调序列，也不重新季调已经是 SCA 的工业生产或 SA 的失业率。": "Both v1 and v2 formal baselines are preregistered and retained side by side: v1 uses constant VAR + constant ADF; v2 uses seasonal-control VAR + finite-sample calibrated seasonal-dummy ADF. v2's 11 month dummies are system-level deterministic controls for remaining calendar/month effects. They do not relabel NSA HICP as seasonally adjusted or re-adjust SCA industrial production or SA unemployment.",
  "Deterministic seasonality、seasonal unit root、structural break 与 persistent stationary process 是不同概念。当前 HEGY 与 Zivot–Andrews 未激活；2020/2021/2022 标记只是 historical reference marker，不是 estimated structural break。": "Deterministic seasonality, seasonal unit roots, structural breaks and persistent stationary processes are distinct. HEGY and Zivot–Andrews remain inactive. The 2020/2021/2022 markers are historical references, not estimated structural breaks.",
  "不能拒绝零频单位根": "cannot reject a zero-frequency unit root", "临界值": "critical value", "）；请按预注册 profile 处理。": "); follow the preregistered profile.",
};

// Readable VAR blocking reasons. The frozen engine and readiness files keep their machine IDs; only the display changes.
const VAR_INDICATORS: Record<string, { en: string; zh: string }> = {
  hicp_monthly_index: { en: "Monthly HICP index", zh: "HICP 月度指数" },
  hicp_annual_rate: { en: "Monthly HICP year-on-year inflation", zh: "HICP 月度同比通胀率" },
  unemployment_rate_monthly: { en: "Monthly unemployment (seasonally adjusted)", zh: "月度失业率（季调）" },
  industrial_production_index: { en: "Industrial production (seasonally and calendar adjusted)", zh: "工业生产指数（季调日历调整）" },
};
const VAR_TRANSFORMATIONS: Record<string, { en: string; zh: string }> = {
  level: { en: "level", zh: "水平值" },
  first_difference: { en: "first difference", zh: "一阶差分" },
  log_difference: { en: "monthly log difference", zh: "月度对数差分" },
  log_difference_12: { en: "12-month log change", zh: "12个月对数变化" },
};
const ADF_SPECIFICATIONS: Record<string, { en: string; zh: string }> = {
  adf_constant: { en: "the ADF test with a constant", zh: "含常数项的 ADF 检验" },
  adf_constant_seasonal_dummies: { en: "the ADF test with a constant and monthly dummies", zh: "含常数项与月度虚拟变量的 ADF 检验" },
  adf_constant_seasonal_dummies_mc: { en: "the ADF test with a constant and monthly dummies (simulated critical values)", zh: "含常数项与月度虚拟变量的 ADF 检验（模拟临界值）" },
  adf_constant_trend: { en: "the ADF test with a constant and trend", zh: "含常数项与趋势项的 ADF 检验" },
};
const pick = (map: Record<string, { en: string; zh: string }>, id: string, en: boolean) => map[id] ? (en ? map[id].en : map[id].zh) : id;
export function readableVarReason(reason: string, locale: "en" | "zh-CN"): string {
  const en = locale === "en";
  const unitRoot = /^([a-z0-9_]+)（([a-z0-9_]+)）(adf_[a-z_]+) 不能拒绝零频单位根（stat=(-?[\d.]+)，5% 临界值 (-?[\d.]+)）；请按预注册 profile 处理。$/.exec(reason);
  if (unitRoot) {
    const [, indicator, transformation, specification, stat, critical] = unitRoot;
    const series = `${pick(VAR_INDICATORS, indicator, en)} · ${pick(VAR_TRANSFORMATIONS, transformation, en)}`;
    return en
      ? `${series}: ${pick(ADF_SPECIFICATIONS, specification, true)} cannot reject a zero-frequency unit root (statistic ${stat}, 5% critical value ${critical}); the preregistered specification is kept.`
      : `${series}：${pick(ADF_SPECIFICATIONS, specification, false)}不能拒绝零频单位根（统计量 ${stat}，5% 临界值 ${critical}）；保留预注册规格。`;
  }
  const notTested = /^([a-z0-9_]+)（([a-z0-9_]+)）ADF 无法完成，未建立平稳性证据；当前规格不能进入正式 VAR。$/.exec(reason);
  if (notTested) {
    const series = `${pick(VAR_INDICATORS, notTested[1], en)} · ${pick(VAR_TRANSFORMATIONS, notTested[2], en)}`;
    return en ? `${series}: the ADF test could not be completed, so there is no evidence of stationarity; this specification cannot enter the formal VAR.` : `${series}：ADF 检验无法完成，未建立平稳性证据；当前规格不能进入正式 VAR。`;
  }
  if (reason === "v1.44 未实现多元残差 LM 检验；不得把 Portmanteau 结果表述为 LM 检验。") return en ? "The multivariate residual LM test is not implemented; Portmanteau results must not be described as an LM test." : "未实现多元残差 LM 检验；不得把 Portmanteau 结果表述为 LM 检验。";
  if (reason === "主残差 Portmanteau 诊断 h=12 未通过；动态响应暂不可用") return en ? "The main residual-autocorrelation test (Portmanteau, 12 months) did not pass; dynamic responses are unavailable." : "12 个月主残差自相关检验（Portmanteau）未通过；动态响应暂不可用";
  if (reason === "至少一个变量的 ADF 结果为 borderline；可估计但不开放动态响应") return en ? "At least one variable's ADF result is borderline; the model can be estimated but dynamic responses are not available." : "至少一个变量的 ADF 结果处于临界区间；可估计但不开放动态响应";
  return reason;
}

// Readable status values for VAR diagnostic tables. Engine values stay unchanged in results and exports.
const VAR_VALUES: Record<string, { en: string; zh: string }> = {
  adf_constant: { en: "ADF (constant)", zh: "ADF（常数项）" },
  adf_constant_seasonal_dummies: { en: "ADF (constant + monthly dummies)", zh: "ADF（常数项 + 月度虚拟变量）" },
  adf_constant_seasonal_dummies_mc: { en: "ADF (constant + monthly dummies, simulated critical values)", zh: "ADF（常数项 + 月度虚拟变量，模拟临界值）" },
  adf_constant_trend: { en: "ADF (constant + trend)", zh: "ADF（常数项 + 趋势项）" },
  stationary: { en: "stationary", zh: "平稳" },
  stationary_with_seasonal_controls: { en: "stationary with seasonal controls", zh: "控制季节因素后平稳" },
  non_stationary: { en: "non-stationary", zh: "非平稳" },
  borderline: { en: "borderline", zh: "临界" },
  inconclusive: { en: "inconclusive", zh: "无定论" },
  break_sensitive: { en: "sensitive to structural breaks", zh: "对结构突变敏感" },
  not_tested: { en: "not tested", zh: "未检验" },
  passed: { en: "passed", zh: "通过" },
  failed: { en: "failed", zh: "未通过" },
  registry_only: { en: "registered, not run", zh: "已登记、未运行" },
  not_available: { en: "not provided", zh: "未提供" },
  unavailable: { en: "unavailable", zh: "不可用" },
};
export const varValue = (value: string | null | undefined, locale: "en" | "zh-CN") => value == null ? "—" : VAR_VALUES[value]?.[locale === "en" ? "en" : "zh"] ?? value;
