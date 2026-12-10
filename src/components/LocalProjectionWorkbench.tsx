"use client";
import { LocalizedContent } from "@/i18n/LocalizedContent";
import { useLocale } from "@/i18n/LocaleProvider";

import { ResearchTimeSeriesChart } from "@/components/ResearchTimeSeriesChart";
import { usePublishedResultFilters } from "./usePublishedResultFilters";
import results from "@/data/local-projections/lp_results.json";
import lagSensitivity from "@/data/local-projections/lp_lag_sensitivity_results.json";
import controlSensitivity from "@/data/local-projections/lp_control_sensitivity_results.json";
import influenceDiagnostics from "@/data/local-projections/lp_influence_diagnostics.json";
import shockSupport from "@/data/local-projections/lp_shock_support_diagnostics.json";
import finiteSample from "@/data/local-projections/lp_finite_sample_robustness_summary.json";
import finiteValidation from "@/data/local-projections/lp_finite_sample_validation.json";

type ShockComponent = "mp" | "cbi";
type Confidence = "90" | "95";
type Uncertainty = "pointwise" | "simultaneous";
type HorizonRow = (typeof results.records)[number]["horizons"][number];

const countryNames: Record<string, string> = {
  croatia: "克罗地亚 / Croatia", austria: "奥地利 / Austria", germany: "德国 / Germany", slovakia: "斯洛伐克 / Slovakia", slovenia: "斯洛文尼亚 / Slovenia",
  czechia: "捷克 / Czechia", hungary: "匈牙利 / Hungary", poland: "波兰 / Poland", romania: "罗马尼亚 / Romania", serbia: "塞尔维亚 / Serbia",
};
const outcomeNames: Record<string, string> = {
  hicp_price_level: "HICP 价格水平", industrial_production: "工业生产", unemployment: "失业率", long_term_yield: "长期国债收益率",
  bilateral_fx: "本币兑欧元汇率", domestic_policy_rate: "国内政策利率",
};
const responseValue = (row: HorizonRow, component: ShockComponent) => component === "mp" ? row.mp_response_25bp : row.cbi_response_normalized_025;
const intervalValue = (row: HorizonRow, component: ShockComponent, confidence: Confidence, uncertainty: Uncertainty = "pointwise") => uncertainty === "simultaneous" ? component === "mp" ? row.simultaneous_ci95_mp : row.simultaneous_ci95_cbi : component === "mp" ? confidence === "95" ? row.ci95_mp : row.ci90_mp : confidence === "95" ? row.ci95_cbi : row.ci90_cbi;

function downloadCsv(rows: HorizonRow[], component: ShockComponent, modelId: string, responseUnit: string, confidence: Confidence, uncertainty: Uncertainty) {
  // Keep the existing pointwise columns available to saved analyses and name the displayed band explicitly.
  const lines = ["model_id,horizon,component,estimate,standard_error,lower_90,upper_90,lower_95,upper_95,effective_n,shock_normalization,response_unit,uncertainty_type,confidence_level,displayed_lower,displayed_upper"];
  for (const row of rows) {
    const ci90 = intervalValue(row, component, "90");
    const ci95 = intervalValue(row, component, "95");
    const displayed = intervalValue(row, component, confidence, uncertainty);
    const standardError = component === "mp" ? row.standard_error_mp : row.standard_error_cbi;
    lines.push([modelId, row.horizon, component, responseValue(row, component), standardError,
      ci90[0], ci90[1], ci95[0], ci95[1], row.effective_n, 0.25, responseUnit,
      uncertainty, confidence, displayed[0], displayed[1]].join(","));
  }
  const url = URL.createObjectURL(new Blob([`${lines.join("\n")}\n`], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${modelId.replaceAll(":", "-")}-${component}.csv`; anchor.click(); URL.revokeObjectURL(url);
}

export function LocalProjectionWorkbench({ initialCountry }: { initialCountry?: string }) {
  const locale = useLocale();
  // English pages show the English name once; Chinese pages keep the bilingual label.
  const countryLabel = (id: string) => locale === "en" ? countryNames[id]?.split(" / ")[1] ?? id : countryNames[id] ?? id;
  const active = results.records;
  const {params, update} = usePublishedResultFilters();
  const country = params.get("country") ?? initialCountry ?? "poland";
  const availableOutcomes = active.filter(row => row.country === country).map(row => row.outcome_id);
  const validOutcome = params.get("outcome") ?? availableOutcomes[0];
  const component: ShockComponent = params.get("component") === "cbi" ? "cbi" : "mp";
  const uncertainty: Uncertainty = params.get("uncertainty") === "simultaneous" ? "simultaneous" : "pointwise";
  const confidence: Confidence = uncertainty === "pointwise" && params.get("confidence") === "90" ? "90" : "95";
  const model = active.find(row => row.country === country && row.outcome_id === validOutcome);
  const countryPicker = <label className="text-xs font-semibold text-[var(--muted)]">{locale === "en" ? "Country" : "国家"}
    <select className="field-control mt-2" value={country} onChange={event => {
      const next = event.target.value;
      const outcomes = active.filter(row => row.country === next).map(row => row.outcome_id);
      update({country: next, outcome: outcomes.includes(validOutcome) ? validOutcome : outcomes[0] ?? ""});
    }}>
      {Array.from(new Set([country, ...Object.keys(countryNames)])).map(id => <option key={id} value={id}>{countryLabel(id)}</option>)}
    </select>
  </label>;
  if (!model) return <section className="editorial-panel p-5">{countryPicker}
    <p role="status" className="mt-4">{locale === "en" ? "No published local projection for this country and outcome. Select a country with a published result." : "该国家与指标组合尚无已发布的局部投影。请选择有已发布结果的国家。"}</p>
    {availableOutcomes.length > 0 && <button className="mt-2 underline" onClick={() => update({outcome: availableOutcomes[0]})}>{locale === "en" ? "View an available outcome" : "查看可用指标"}</button>}
  </section>;
  const horizons = [6, 12, 18, 24].filter(h => h <= model.maximum_horizon);
  const requestedHorizon = Number(params.get("horizon"));
  const chartHorizon = horizons.includes(requestedHorizon) ? requestedHorizon : model.maximum_horizon;
  const lagRobustness = lagSensitivity.records.find((row) => row.model_id === model.model_id)!;
  const controlRobustness = controlSensitivity.records.find((row) => row.model_id === model.model_id)!;
  const influence = influenceDiagnostics.records.find((row) => row.model_id === model.model_id)!;
  const support = shockSupport.records.find((row) => row.model_id === model.model_id)!;
  const finite = finiteSample.records.find(row => row.model_id === model.model_id)!;
  const rows = model.horizons.filter((row) => row.horizon <= Math.min(chartHorizon, model.maximum_horizon));
  const maxHorizon = rows.at(-1)?.horizon ?? 0;
  const responseUnitLabel = model.response_unit === "cumulative_percent" ? "累计百分比变化（%）" : model.response_unit === "percentage_points" ? "百分点" : "百分比（正值 = 本币贬值）";
  const shockLabel = component === "mp" ? "MP 冲击（紧缩 +25bp）" : "CBI 冲击（+0.25）";
  const bandLabel = `${confidence}% ${uncertainty === "pointwise" ? "点态区间" : "联合路径带"}`;

  return <LocalizedContent>{(
    <section className="editorial-panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h2 className="mt-2 text-2xl font-semibold">本地投影：ECB 冲击与跨境传导</h2><p className="mt-3 max-w-4xl text-sm leading-7 text-[var(--muted)]">单国、单结果的联合 MP/CBI lag-augmented Local Projection。默认区间是逐 horizon 点态不确定性；95% sup-t 联合带用于整条显示路径的联合覆盖。h=0 是同一日历月反应，不是瞬时反应。</p></div>
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        {countryPicker}
        <label className="text-xs font-semibold text-[var(--muted)]">结果变量<select className="field-control mt-2" value={validOutcome} onChange={(event) => update({outcome: event.target.value})}>{availableOutcomes.map((item) => <option key={item} value={item}>{outcomeNames[item] ?? item}</option>)}</select></label>
        <label className="text-xs font-semibold text-[var(--muted)]">冲击分量<select className="field-control mt-2" value={component} onChange={(event) => update({component: event.target.value})}><option value="mp">纯货币政策 MP（0.25 归一化）</option><option value="cbi">央行信息 CBI（0.25 归一化）</option></select></label>
        <label className="text-xs font-semibold text-[var(--muted)]">不确定性类型<select className="field-control mt-2" value={uncertainty} onChange={(event) => update({uncertainty: event.target.value, confidence: event.target.value === "simultaneous" ? "95" : confidence})}><option value="pointwise">Pointwise uncertainty</option><option value="simultaneous">Simultaneous path uncertainty</option></select></label>
        <label className="text-xs font-semibold text-[var(--muted)]">置信水平<select className="field-control mt-2" value={confidence} disabled={uncertainty === "simultaneous"} onChange={(event) => update({confidence: event.target.value})}><option value="95">95%</option><option value="90">90%</option></select></label>
        <label className="text-xs font-semibold text-[var(--muted)]">图表 horizon<select className="field-control mt-2" value={chartHorizon} onChange={(event) => update({horizon: event.target.value})}>{horizons.map((h) => <option key={h} value={h}>h=0…{h}</option>)}</select></label>
      </div>
      <div className="mt-6">
        <ResearchTimeSeriesChart
          title={`${countryLabel(country)} ${outcomeNames[validOutcome]} 本地投影响应与${uncertainty === "pointwise" ? "点态置信区间" : "联合路径置信带"}`}
          series={[{ id: "lp", label: `${shockLabel}响应 · ${bandLabel}`, color: "var(--accent)", width: 2.5, markers: true, points: rows.map((row) => ({ x: row.horizon, y: responseValue(row, component) })), band: rows.map((row) => { const [lower, upper] = intervalValue(row, component, confidence, uncertainty); return { x: row.horizon, lower, upper }; }), bandOpacity: 0.15 }]}
          xKind="number" xLabel="冲击后月数" xTickValues={[0, 6, 12, 18, 24].filter((h) => h <= maxHorizon)}
          yLabel={responseUnitLabel} zeroLine includeZero height={320}
        />
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--muted)]"><p>{model.country_shock_interpretation} · selected base p={model.selected_base_lag_order}, actual LP lag blocks={model.lp_lag_count}, augmentation relative to non-augmented LP=+1 · N={model.horizons[0].effective_n}</p><button type="button" className="rounded-lg border border-[var(--line)] px-3 py-2 font-semibold text-[var(--foreground)]" onClick={() => downloadCsv(rows, component, model.model_id, model.response_unit, confidence, uncertainty)}>下载当前响应表 CSV</button></div>
      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4"><div className="metric-card"><p className="text-xs text-[var(--muted)]">Formal baseline</p><p className="mt-1 font-semibold">AIC p={model.selected_base_lag_order}</p></div><div className="metric-card"><p className="text-xs text-[var(--muted)]">Lag sensitivity</p><p className="mt-1 font-semibold">p=2 / p=6 · N={lagRobustness.comparison_common_sample.effective_n}</p></div><div className="metric-card"><p className="text-xs text-[var(--muted)]">Control sensitivity</p><p className="mt-1 font-semibold">predetermined lags · N={controlRobustness.comparison_common_sample.effective_n}</p></div><div className="metric-card"><p className="text-xs text-[var(--muted)]">Shock support</p><p className="mt-1 font-semibold">MP {support.nonzero_mp_months} / CBI {support.nonzero_cbi_months} nonzero months</p></div></div>
      <p className="mt-4 text-xs leading-6 text-[var(--muted)]">规格敏感性仅用于比较，不替换正式 baseline，也不生成自动稳健性评分。跨国并排差异仅为描述性比较，不是正式异质性检验。</p>
      <details className="advanced-disclosure mt-5"><summary>估计边界、规格敏感性与影响诊断</summary><p className="mt-3 text-sm leading-7 text-[var(--muted)]">Pointwise CI 用于单个预先指定 horizon；simultaneous band 用于整条显示路径的联合覆盖。某一 horizon 的点态区间不含 0，不等于整条路径显著。Significance band 仍未激活。MP 与 CBI 同时进入回归；CBI 的 0.25 只是数值归一化。影响观测是诊断信号，不是无效观测，不会触发自动删除。</p><p className="mt-2 text-xs text-[var(--muted)]">最大 |MP| 月：{influence.leave_one_largest_mp_month.dropped_period}；最大 |CBI| 月：{influence.leave_one_largest_cbi_month.dropped_period}。历史事件标签仅作背景。</p><p className="mt-2 font-mono text-xs text-[var(--muted)]">{model.model_id} · sample {model.sample_start}…{model.sample_end} ({model.effective_n} months) · max h={model.maximum_horizon} · engine {model.engine_version} · sup-t draws {model.simultaneous_inference.draw_count}</p></details>
      {finiteValidation.status === "passed" && finite && <details className="advanced-disclosure mt-5">
        <summary>有限样本与冲击支持</summary>
        <p className="mt-3 text-sm leading-7 text-[var(--muted)]">该响应由少数较大的 ECB 冲击月份提供较多识别信息，请结合影响诊断解读。以下是有限样本敏感性、冲击信息集中度和单一事件影响诊断，不替换 v1.71 正式 baseline，也不构成可靠性评分。</p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="metric-card"><p>可用月份</p><p className="font-semibold">{finite.effective_n}</p><p className="text-xs">非零 MP / CBI：{finite.mp_support.nonzero_count} / {finite.cbi_support.nonzero_count}</p></div>
          <div className="metric-card"><p>有效冲击支持计数</p><p className="font-semibold">MP {finite.mp_support.effective_shock_support_count.toFixed(2)} / CBI {finite.cbi_support.effective_shock_support_count.toFixed(2)}</p><p className="text-xs">集中度度量，不是推断的有效样本量</p></div>
          <div className="metric-card"><p>前五个月平方变异占比</p><p className="font-semibold">MP {(finite.mp_support.top_5_share*100).toFixed(1)}% / CBI {(finite.cbi_support.top_5_share*100).toFixed(1)}%</p></div>
        </div>
        <p className="mt-4 text-sm">逐月删除最大路径变化（{model.response_unit}，0.25 归一化）：MP {finite.leave_one_month.mp.maximum_change.toFixed(3)}；CBI {finite.leave_one_month.cbi.maximum_change.toFixed(3)}。MP 变化的中位数 / 90 分位：{finite.leave_one_month.mp.median_change.toFixed(3)} / {finite.leave_one_month.mp.percentile90_change.toFixed(3)}。</p>
        <p className="mt-2 text-sm">影响最大的 MP 月份：{finite.leave_one_month.mp.most_influential}；CBI 月份：{finite.leave_one_month.cbi.most_influential}。单一事件影响最大的 MP / CBI 事件：{finite.leave_one_event.mp.most_influential} / {finite.leave_one_event.cbi.most_influential}。</p>
        <p className="mt-2 text-sm">偏差修正：仅登记，未启用。Fed 指定 ZIP 是无障碍论文材料，不包含可执行复现代码；当前双冲击及共同样本规格尚无通过验证的修正映射，不提供修正后置信区间。</p>
        <p className="mt-2 text-sm">模拟覆盖审计已验证：{finiteSample.simulation.design_count} 个设计，{finiteSample.simulation.total_replications.toLocaleString()} 次重复；8 个关键设计各 10,000 次。模型是固定 p 的示意性水平差分 DGP，不能把其覆盖率当作本模型的真实覆盖率或偏差估计。</p>
        <p className="mt-2 text-sm text-[var(--muted)]">关键设计的名义 95% sup-t 路径覆盖率：MP {(100 * Math.min(...finiteSample.simulation.key_designs.map(row => row.mp_path_coverage))).toFixed(1)}%–{(100 * Math.max(...finiteSample.simulation.key_designs.map(row => row.mp_path_coverage))).toFixed(1)}%；CBI {(100 * Math.min(...finiteSample.simulation.key_designs.map(row => row.cbi_path_coverage))).toFixed(1)}%–{(100 * Math.max(...finiteSample.simulation.key_designs.map(row => row.cbi_path_coverage))).toFixed(1)}%。这些设计存在欠覆盖；审计通过表示计算与记录检查通过，不表示有限样本推断已达到名义覆盖率。</p>
        <p className="mt-2 text-xs text-[var(--muted)]">sup-t 临界值由模拟估计，并非精确常数。5 个独立种子的临界值标准差：{finite.sup_t_mc_diagnostics.map(row => `${row.component.toUpperCase()} ${row.independent_seed_standard_deviation.toFixed(4)}`).join(" / ")}。逐月删除后的区间分类比较使用相同 NumPy 随机方案重新估计，不是全路径显著性检验。</p>
        <div className="mt-3 flex flex-wrap gap-4 text-sm text-[var(--accent)]"><a href="/research-data/lp_finite_sample_robustness_summary.json">下载诊断摘要</a><a href="/research-data/lp_leave_one_shock_month_results.json">下载逐月删除结果</a><a href="/research-data/lp_leave_one_event_results.json">下载逐事件结果</a><a href="/research-data/lp_finite_sample_simulation_results.json">下载模拟结果</a></div>
      </details>}
    </section>
  )}</LocalizedContent>;
}
