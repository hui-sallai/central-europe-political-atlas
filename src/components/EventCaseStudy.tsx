import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { englishText } from "@/i18n/reviewedText";
import { formatWithUnit } from "@/lib/format";
import { getCountryObservations, getResearchIndicator, researchCountries } from "@/lib/researchData";
import { isPublished } from "@/lib/freshnessCore";
import { PLATFORM_BASE_URL } from "@/lib/releaseMetadata";
import { getEventAnalysis, type Bi } from "@/lib/eventAnalysisLinks";
import { annualPhase, getEventCaseStudy, type AlternativeKind, type CaseStage, type ChainBasis } from "@/lib/eventCaseStudies";
import { attachOverlappingEvents, buildLineSegments, computeEventWindow, type HighFrequencyPoint } from "@/lib/eventWindowEngine";
import { PolicyObservationWindow } from "@/components/PolicyObservationWindow";
import { NotebookCollect } from "@/components/NotebookCollect";
import type { Event } from "@/types/Event";
import type { EventWindowResult } from "@/types/EventWindow";
import type { ClaimStatus, ImplementationStage } from "@/lib/eventImplementationEvidence";
import { compareEventMechanisms, eventMechanismCsv, eventMechanismDigest, eventMechanismEvidence, type EventMechanismRecord, type WindowSummary } from "@/lib/eventMechanismResearch";

// End-to-end case-study dossier for a reviewed event. Documentary content comes from eventCaseStudies.ts and the event's
// analysis record; every number comes from published Atlas observations, and every monthly window is computed by the
// existing event-window engine. Nothing here estimates an effect, and the comparison country is descriptive context only.
const STAGES: CaseStage[] = ["announcement", "proposal", "legal_adoption", "implementation", "observed_outcome"];
const STAGE: Record<CaseStage, Bi> = {
  announcement: { zh: "公告", en: "Announcement" }, proposal: { zh: "提案", en: "Proposal" }, legal_adoption: { zh: "法律通过", en: "Legal adoption" },
  implementation: { zh: "实施", en: "Implementation" }, observed_outcome: { zh: "已观察到的结果", en: "Observed outcome" },
};
const BASIS: Record<ChainBasis, Bi> = {
  documented_fact: { zh: "有文件记录的事实", en: "Documented fact" }, documented_mechanism: { zh: "有文件依据的机制", en: "Documented mechanism" },
  research_hypothesis: { zh: "研究假设", en: "Research hypothesis" }, unsupported_connection: { zh: "不成立的关联", en: "Unsupported connection" },
};
const ALTERNATIVE: Record<AlternativeKind, Bi> = {
  business_cycle: { zh: "经济周期", en: "Business cycle" }, eu_policy: { zh: "欧盟层面政策", en: "EU-wide policy" }, energy_prices: { zh: "能源与大宗商品价格", en: "Energy and commodity prices" },
  government_measures: { zh: "其他政府措施", en: "Other government measures" }, concurrent_projects: { zh: "同期投资项目", en: "Concurrent investment projects" },
  base_effects: { zh: "基数效应", en: "Base effects" }, aggregate_composition: { zh: "总量构成", en: "Composition of the aggregate" },
  statistical_revisions: { zh: "统计修订", en: "Statistical revisions" }, concurrent_events: { zh: "同期其他事件", en: "Other events in the window" },
};
const MONTHLY_LABEL: Record<string, Bi> = {
  "hicp_energy_annual_rate:yoy_rate": { zh: "HICP 能源同比", en: "HICP energy, annual rate" },
  "europe_natural_gas_price_usd:level": { zh: "欧洲天然气价格（美元）", en: "European natural gas price (USD)" },
};
const GATE: Record<EventWindowResult["gate"], Bi> = {
  full: { zh: "完整窗口（事件前 ≥12、事件后 ≥6 个月）", en: "Full window (≥12 months before, ≥6 after)" },
  exploratory: { zh: "仅探索性短窗口", en: "Exploratory short window only" },
  insufficient_data: { zh: "数据不足，不显示数值", en: "Insufficient data; no numbers shown" },
};

function Section({ id, n, title, children }: { id: string; n: number; title: string; children: React.ReactNode }) {
  return (
    <section id={`event-case-${id}`} tabIndex={-1} className="min-w-0 border-t border-[var(--line)] pt-4 max-md:scroll-mt-28" data-case-section={id}>
      <h4 className="text-base font-semibold"><span className="metric-number mr-2 text-xs text-[var(--muted)]">{n}</span>{title}</h4>
      <div className="mt-3 grid min-w-0 gap-3 text-sm leading-7 [&>*]:min-w-0">{children}</div>
    </section>
  );
}

function AnnualChart({ points, eventYear, label }: { points: Array<{ year: number; value: number | null }>; eventYear: number; label: string }) {
  const values = points.flatMap((point) => (point.value === null ? [] : [point.value]));
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), range = max - min || 1;
  const x = (index: number) => 40 + (index / Math.max(1, points.length - 1)) * 280;
  const y = (value: number) => 90 - ((value - min) / range) * 70;
  const segments: Array<Array<{ index: number; value: number }>> = [];
  let current: Array<{ index: number; value: number }> = [];
  points.forEach((point, index) => { if (point.value === null) { if (current.length) segments.push(current); current = []; } else current.push({ index, value: point.value }); });
  if (current.length) segments.push(current);
  const eventIndex = points.findIndex((point) => point.year === eventYear);
  return (
    <svg viewBox="0 0 340 120" className="w-full max-w-md" role="img" aria-label={label} data-case-annual-chart>
      {min < 0 && max > 0 ? <line x1={40} y1={y(0)} x2={320} y2={y(0)} stroke="var(--line)" strokeWidth="0.75" /> : null}
      {eventIndex >= 0 ? <line x1={x(eventIndex)} y1={14} x2={x(eventIndex)} y2={92} stroke="var(--accent)" strokeDasharray="3 3" /> : null}
      {segments.map((segment) => <polyline key={segment[0].index} points={segment.map((point) => `${x(point.index)},${y(point.value)}`).join(" ")} fill="none" stroke="var(--foreground)" strokeWidth="1.5" />)}
      {points.map((point, index) => point.value === null ? null : <circle key={point.year} cx={x(index)} cy={y(point.value)} r={2} fill="var(--foreground)" />)}
      {points.map((point, index) => <text key={point.year} x={x(index)} y={108} textAnchor="middle" fontSize="9" fill="var(--muted)">{point.year}</text>)}
      <text x={36} y={y(max) + 3} textAnchor="end" fontSize="8" fill="var(--muted)">{max.toLocaleString("en", { maximumFractionDigits: 1 })}</text>
      <text x={36} y={y(min) + 3} textAnchor="end" fontSize="8" fill="var(--muted)">{min.toLocaleString("en", { maximumFractionDigits: 1 })}</text>
    </svg>
  );
}

// Locale-independent digit grouping, so server and client render identical text.
const groupDigits = (v: number) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const E2_LABEL: Record<string, Bi> = {
  requested: { en: "requested", zh: "申请" }, allocated: { en: "allocated", zh: "分配" }, budgeted: { en: "budgeted", zh: "预算" }, authorised: { en: "authorised", zh: "授权" }, paid: { en: "paid", zh: "已支付" }, suspended: { en: "suspended", zh: "暂停" }, suspension_lifted: { en: "suspension lifted", zh: "解除暂停" }, reduced: { en: "reduced", zh: "削减" }, announced_investment: { en: "announced investment", zh: "公告投资" },
  announced_capacity: { en: "announced capacity", zh: "公告产能" }, permitted_capacity: { en: "permitted capacity", zh: "许可产能" }, company_reported_output: { en: "company-reported output", zh: "企业报告的产出" }, reported_progress: { en: "reported progress", zh: "报告的进展" }, count: { en: "count", zh: "数量" },
  assessed_connection_capacity_added: { en: "assessed added connection capacity", zh: "经评估新增的接入容量" }, designated_estimated_capacity: { en: "estimated capacity of designated areas", zh: "划定区域的估计容量" },
  MW: { en: "MW", zh: "MW" }, areas: { en: "areas", zh: "个区域" },
  GWh_per_year: { en: "GWh a year", zh: "GWh/年" }, modules: { en: "modules", zh: "个模组" }, percent: { en: "%", zh: "%" }, milestones_and_targets: { en: "milestones and targets", zh: "个里程碑和目标" },
  anchor_undated: { en: "the linked record is undated", zh: "关联记录无日期" }, no_published_values: { en: "no published values", zh: "无已发布数值" }, published_years_reach_anchor: { en: "published years reach the linked record", zh: "已发布年份覆盖关联记录" }, no_published_year_after_anchor: { en: "no published year after the linked record", zh: "关联记录之后没有已发布年份" },
  context_only: { en: "context only", zh: "仅作背景" }, not_comparable: { en: "not comparable", zh: "不可比" },
};
const E2_STAGE: Record<ImplementationStage, Bi> = { announcement: { en: "Announcement", zh: "公告" }, approval: { en: "Approval", zh: "批准" }, implementation: { en: "Implementation", zh: "实施" }, realized_outcome: { en: "Realised outcome", zh: "已实现结果" } };
const E2_STATUS: Record<ClaimStatus, Bi> = { verified: { en: "verified", zh: "已核实" }, announced: { en: "announced", zh: "已公告" }, disputed: { en: "disputed", zh: "有争议" }, unavailable: { en: "unavailable", zh: "不可得" } };

export function EventCaseStudy({ event, events, series, loadState, mechanisms = [] }: { event: Event; events: Event[]; series: HighFrequencyPoint[]; loadState: "loading" | "ready" | "error"; mechanisms?: EventMechanismRecord[] }) {
  const en = useLocale() === "en";
  const t = (text: Bi) => (en ? text.en : text.zh);
  const study = getEventCaseStudy(event.event_id);
  const record = getEventAnalysis(event.event_id);
  const countryName = (slug: string) => { const country = researchCountries.find((item) => item.slug === slug); return en ? country?.name ?? slug : country?.name_zh ?? slug; };
  const number = (value: number | null, digits = 2) => (value === null ? (en ? "not computable" : "无法计算") : value.toLocaleString(en ? "en" : "zh-CN", { maximumFractionDigits: digits }));
  const signed = (value: number | null) => (value === null ? (en ? "not computable" : "无法计算") : `${value > 0 ? "+" : ""}${number(value)}`);

  const monthly = useMemo(() => {
    if (!study?.window || loadState !== "ready") return null;
    const { outcome, months, comparison, external } = study.window;
    const pick = (id: string, slug: string) => series.filter((item) => item.indicator === id && item.country === slug);
    const main = pick(outcome, event.country_slug);
    if (!main.length) return null;
    const result = attachOverlappingEvents(computeEventWindow(event, main, { preMonths: months, postMonths: months }), events);
    const comparisonSeries = comparison ? pick(outcome, comparison.country) : [];
    const comparisonResult = comparison && comparisonSeries.length ? computeEventWindow({ ...event, country_slug: comparison.country }, comparisonSeries, { preMonths: months, postMonths: months }) : null;
    const externalSeries = external ? pick(external.outcome, event.country_slug) : [];
    const externalResult = external && externalSeries.length ? computeEventWindow(event, externalSeries, { preMonths: months, postMonths: months }) : null;
    const latest = main.filter((item) => item.value !== null).map((item) => item.period).sort().at(-1) ?? null;
    return { result, comparisonResult, externalResult, latest, definition: main[0]?.definition_version ?? null };
  }, [study, loadState, series, event, events]);

  // Overlapping verified events: the same engine function, over the same ±12-month window, even when no monthly series is linked.
  const overlaps = useMemo(() => monthly?.result.overlapping_events ?? attachOverlappingEvents(computeEventWindow(event, [], { preMonths: 12, postMonths: 12 }), events).overlapping_events, [monthly, event, events]);

  // E1: the window summary enters the export from the same engine result shown above, so the export matches the page.
  const windowSummary = useMemo((): WindowSummary | null => {
    const r = monthly?.result;
    if (!study?.window || !r || r.gate === "insufficient_data") return null;
    const c = monthly?.comparisonResult, x = monthly?.externalResult;
    return { outcome: study.window.outcome, gate: r.gate, eventPeriod: r.event_period, preMean: r.pre_period_mean, eventValue: r.event_period_value, postMean: r.post_period_mean, change: r.absolute_change_pre_to_post, pre: r.pre_observations, post: r.post_observations, missing: r.missing_periods, definition: monthly?.definition ?? null, traceIds: [...r.data_trace].sort(), comparison: c && c.gate !== "insufficient_data" ? { country: study.window.comparison!.country, preMean: c.pre_period_mean, postMean: c.post_period_mean, change: c.absolute_change_pre_to_post } : null, external: x && x.gate !== "insufficient_data" ? { outcome: study.window.external!.outcome, preMean: x.pre_period_mean, postMean: x.post_period_mean, change: x.absolute_change_pre_to_post } : null, sourceUrl: study.window.source.url };
  }, [study, monthly]);
  const mechanism = mechanisms.find((m) => m.event_id === event.event_id) ?? null;
  const comparison = useMemo(() => (mechanisms.length > 1 ? compareEventMechanisms([...mechanisms].sort((a, b) => a.event_id.localeCompare(b.event_id))) : null), [mechanisms]);
  const windows = useMemo(() => (windowSummary ? { [event.event_id]: windowSummary } : {}), [windowSummary, event.event_id]);
  const caseCsv = useMemo(() => mechanism ? eventMechanismCsv(mechanisms, windows) : "", [mechanism, mechanisms, windows]);
  const csvRows = caseCsv.match(/^"[a-z_]+",/gm)?.length ?? 0;
  const [digest, setDigest] = useState<string | null>(null);
  function download(content: string, name: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a"); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
  }
  async function exportJson() {
    const evidence = eventMechanismEvidence(mechanisms, windows);
    const sha = await eventMechanismDigest(evidence);
    setDigest(sha);
    download(JSON.stringify({ evidence_sha256: sha, evidence }, null, 2), "event-mechanism-research.json", "application/json");
  }

  const focused = useRef(false);
  useEffect(() => {
    if (focused.current || new URLSearchParams(window.location.search).get("section") !== "case" || new URLSearchParams(window.location.search).get("event") !== event.event_id) return;
    focused.current = true;
    const anchor = document.getElementById(location.hash.slice(1));
    if (anchor && anchor.id.startsWith("event-case-") && anchor.closest("[data-case-study]")) {
      anchor.scrollIntoView({ block: "start" });
      anchor.focus({ preventScroll: true });
      return;
    }
    if (new URLSearchParams(window.location.search).has("policy_anchor")) {
      const policy = document.getElementById("policy-observations");
      policy?.scrollIntoView({ block: "start" });
      policy?.querySelector("summary")?.focus({ preventScroll: true });
      return;
    }
    const target = document.getElementById("event-case-study");
    target?.scrollIntoView({ block: "start" });
    target?.focus({ preventScroll: true });
  }, [event.event_id]);

  if (!study || !record) return null;
  const eventYear = Number(event.date.slice(0, 4));
  const caseUrl = `${PLATFORM_BASE_URL.replace(/\/$/, "")}${en ? "/en" : ""}/models/?tab=run&skill=event_window_analysis&country=${event.country_slug}&event=${event.event_id}&section=case`;
  const phaseLabel = (phase: "pre" | "event" | "post") => ({ pre: en ? "before" : "事件前", event: en ? "event year" : "事件年", post: en ? "after" : "事件后" })[phase];
  const result = monthly?.result ?? null;
  const chartPoints = result?.points ?? [];
  const allValues = [...chartPoints, ...(monthly?.comparisonResult?.points ?? [])].flatMap((point) => (point.value === null ? [] : [point.value]));
  const cMin = allValues.length ? Math.min(...allValues) : 0, cMax = allValues.length ? Math.max(...allValues) : 1, cRange = cMax - cMin || 1;
  const px = (index: number) => 56 + (index / Math.max(1, chartPoints.length - 1)) * 600;
  const py = (value: number) => 140 - ((value - cMin) / cRange) * 120;

  return (
    <article id="event-case-study" tabIndex={-1} className="editorial-panel min-w-0 p-5 outline-none" data-case-study={event.event_id}>
      <p className="editorial-kicker">{en ? "Reviewed case study" : "经审阅的案例研究"} · {event.date} · {countryName(event.country_slug)}</p>
      <h3 className="mt-2 text-xl font-semibold">{t(study.title)}</h3>
      <nav data-event-case-nav aria-label={en ? "Case shortcuts" : "案例快捷导航"}
        className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 bg-[var(--paper)] py-2 text-xs text-[var(--accent)] max-md:sticky max-md:top-28 max-md:z-10 max-[22rem]:top-38 [&>a]:py-1 [&>a]:underline">
        <strong className="w-full text-[var(--ink)] md:hidden">{countryName(event.country_slug)} · {event.date}</strong>
        <a href="#event-case-evidence">{en ? "Observations" : "观测"}</a>
        <a href="#event-case-documents">{en ? "Evidence" : "文件证据"}</a>
        <a href="#event-case-limits">{en ? "Limitations" : "限制"}</a>
        <a href="#event-case-sources">{en ? "Sources & save" : "来源与保存"}</a>
        {mechanism && <a href="#event-case-downloads">{en ? "Download both cases" : "下载两份案例"}</a>}
      </nav>
      <p className="mt-2 text-sm leading-7"><span className="font-semibold">{en ? "Research question: " : "研究问题："}</span>{t(study.research_question)}</p>
      <p className="mt-2 text-xs leading-5 text-[var(--muted)]">{en ? "A descriptive case study: documents first, then the mechanism, then published data. It states what the evidence can and cannot establish and estimates no effect." : "描述性案例研究：先看文件，再看机制，最后看已发布数据；说明证据能证实什么、不能证实什么，不估计任何效应。"}</p>

      <PolicyObservationWindow key={event.event_id} event={event} series={series} loadState={loadState} />
      <div className="mt-4 grid min-w-0 gap-5 [&>*]:min-w-0">
        <Section id="status" n={1} title={en ? "Event identity and status" : "事件身份与状态"}>
          <dl className="grid gap-3 sm:grid-cols-3">
            <div><dt className="text-xs text-[var(--muted)]">{en ? "Atlas event ID" : "Atlas 事件 ID"}</dt><dd className="break-all font-mono text-xs">{event.event_id}</dd></div>
            <div><dt className="text-xs text-[var(--muted)]">{en ? "Event date (Atlas record)" : "事件日期（Atlas 记录）"}</dt><dd className="font-semibold">{event.date}</dd></div>
            <div><dt className="text-xs text-[var(--muted)]">{en ? "Country" : "国家"}</dt><dd className="font-semibold">{countryName(event.country_slug)}</dd></div>
          </dl>
          <ol className="flex flex-wrap gap-2" aria-label={en ? "Stages established by the sources" : "来源所证实的阶段"}>
            {STAGES.map((stage) => {
              const documented = study.stages_documented.includes(stage);
              const relevant = documented || study.stages_not_documented.includes(stage);
              return relevant ? <li key={stage} data-case-stage={stage} data-documented={documented} className={`rounded border px-3 py-1 text-xs ${documented ? "border-[var(--foreground)] font-semibold" : "border-dashed border-[var(--line)] text-[var(--muted)]"}`}>{t(STAGE[stage])} · {documented ? (en ? "documented" : "有文件记录") : (en ? "not documented" : "无文件记录")}</li> : null;
            })}
          </ol>
          {study.date_note ? <p className="border-l-4 border-[var(--warning)] pl-3 text-xs" data-case-date-note>{t(study.date_note)}</p> : null}
        </Section>

        <Section id="documents" n={2} title={en ? "Documentary background" : "文件背景"}>
          <div><p className="text-xs text-[var(--muted)]">{en ? "What the sources establish" : "来源所证实的内容"}</p><ul className="list-disc pl-5">{study.establishes.map((item) => <li key={item.en}>{t(item)}</li>)}</ul></div>
          <div>
            <p className="text-xs text-[var(--muted)]">{en ? "Documented milestones" : "有文件记录的节点"}</p>
            <ol className="grid gap-2">{study.milestones.map((milestone) => (
              <li key={`${milestone.date}-${milestone.stage}`} className="border-l-2 border-[var(--line)] pl-3" data-case-milestone={milestone.stage}>
                <span className="metric-number mr-2 font-semibold">{milestone.date}</span><span className="mr-2 text-xs font-semibold text-[var(--accent)]">{t(STAGE[milestone.stage])}</span>{t(milestone.text)} <a href={milestone.source_url} target="_blank" rel="noreferrer" className="text-xs text-[var(--accent)] underline">{en ? "source" : "来源"} ↗</a>
              </li>
            ))}</ol>
            <p className="mt-1 text-xs text-[var(--muted)]">{en ? "Only milestones stated on a cited source are listed; none is inferred from later economic data." : "只列出引用来源中明确记载的节点；不会根据之后的经济数据推断任何节点。"}</p>
          </div>
          <div><p className="text-xs text-[var(--muted)]">{en ? "Still uncertain" : "仍不确定的内容"}</p><ul className="list-disc pl-5">{study.uncertain.map((item) => <li key={item.en}>{t(item)}</li>)}</ul></div>
        </Section>

        <Section id="mechanism" n={3} title={en ? "Transmission mechanism" : "传导机制"}>
          <p><span className="font-semibold">{t(record.mechanism.channel)}</span>{en ? " — potentially affected: " : " —— 可能受影响的主体："}{t(record.mechanism.affected_actors)}</p>
          <ol className="grid gap-2">{study.chain.map((link, index) => (
            <li key={link.step.en} className={`border-l-2 pl-3 ${link.basis === "unsupported_connection" ? "border-dashed border-[var(--warning)]" : "border-[var(--line)]"}`} data-case-chain={link.basis}>
              <span className="metric-number mr-2 text-xs text-[var(--muted)]">{index + 1}</span><span className="mr-2 text-xs font-semibold text-[var(--accent)]">{t(BASIS[link.basis])}</span>{t(link.step)}
              <span className="block text-xs text-[var(--muted)]">{en ? "Timing: " : "时间："}{t(link.timing)}</span>
            </li>
          ))}</ol>
          <p className="text-xs text-[var(--muted)]">{en ? "The decision date and the timing of any economic response are different things. Links marked as hypotheses are not established; a connection marked unsupported is shown so that it is not assumed." : "政策决定的时间与可能的经济反应时间是两回事。标为研究假设的环节未被证实；标为不成立的关联特意列出，以免被默认接受。"}</p>
        </Section>

        <Section id="indicators" n={4} title={en ? "Indicator choice and rationale" : "指标选择与理由"}>
          <ul className="grid gap-2">
            {study.annual.map((item) => {
              const link = record.indicators.find((candidate) => candidate.indicator_id === item.indicator_id);
              const indicator = getResearchIndicator(item.indicator_id);
              return <li key={item.indicator_id} className="border border-[var(--line)] p-3" data-case-indicator={item.indicator_id}><p className="font-semibold">{indicator ? (en ? indicator.name : indicator.name_zh) : item.indicator_id} · {en ? "annual" : "年度"} · {en ? englishText(indicator?.unit ?? "") : indicator?.unit}</p><p>{t(item.role)}</p>{link ? <p className="text-xs text-[var(--muted)]" data-case-link-basis={link.basis}>{en ? `Link basis: ${link.basis === "documented" ? "stated in the source" : "research hypothesis"} — ` : `关联依据：${link.basis === "documented" ? "来源明确说明" : "研究假设"}——`}{t(link.rationale)}</p> : null}</li>;
            })}
            {study.window ? <li className="border border-[var(--line)] p-3" data-case-indicator={study.window.outcome}><p className="font-semibold">{t(MONTHLY_LABEL[study.window.outcome] ?? { zh: study.window.outcome, en: study.window.outcome })} · {en ? "monthly" : "月度"} · %</p><p>{t(study.window.role)}</p></li> : null}
          </ul>
          <p className="text-xs text-[var(--muted)]">{en ? "Annual and monthly data are kept separate. Indicators come only from the event's reviewed analysis record, never from keywords or the event category." : "年度与月度数据分开处理。指标只来自该事件经过审阅的分析记录，不根据关键词或事件类别选取。"}</p>
        </Section>

        <Section id="evidence" n={5} title={en ? "Observed historical evidence" : "已观察的历史证据"}>
          {study.annual.map((item) => {
            const indicator = getResearchIndicator(item.indicator_id);
            const observations = getCountryObservations(event.country_slug, item.indicator_id).slice().sort((a, b) => a.year - b.year);
            const latest = observations.filter(isPublished).at(-1);
            const name = indicator ? (en ? indicator.name : indicator.name_zh) : item.indicator_id;
            return (
              <div key={item.indicator_id} data-case-annual={item.indicator_id}>
                <p className="font-semibold">{name} · {countryName(event.country_slug)}</p>
                <AnnualChart points={observations.map((observation) => ({ year: observation.year, value: isPublished(observation) ? observation.value : null }))} eventYear={eventYear} label={en ? `${name}, annual, event year ${eventYear} marked` : `${name}，年度，标出事件年 ${eventYear}`} />
                <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={en ? `${name}: annual observations (horizontally scrollable)` : `${name}：年度观测（可横向滚动）`}>
                  <table className="research-data-table text-left text-xs"><thead><tr><th className="px-2 py-1">{en ? "Year" : "年份"}</th>{observations.map((observation) => <th key={observation.year} className="metric-number px-2 py-1">{observation.year}<span className="block font-normal text-[var(--muted)]">{phaseLabel(annualPhase(observation.year, event.date))}</span></th>)}</tr></thead>
                    <tbody><tr><td className="px-2 py-1">{en ? "Value" : "数值"}</td>{observations.map((observation) => <td key={observation.year} className="metric-number px-2 py-1" data-observation-id={observation.id}>{isPublished(observation) ? (en ? englishText(formatWithUnit(observation.value, observation.unit ?? "")) : formatWithUnit(observation.value, observation.unit ?? "")) : (en ? "pending" : "待发布")}</td>)}</tr></tbody></table>
                </div>
                <p className="text-xs text-[var(--muted)]">{en ? "Source" : "来源"}: {latest?.source_url ? <a href={latest.source_url} target="_blank" rel="noreferrer" className="text-[var(--accent)] underline">{latest.source_dataset ?? latest.source_name} ↗</a> : "—"} · {en ? "stored record updated" : "记录更新"} {latest?.updated_at ?? "—"} · {en ? "pending years are not yet published at source and are never filled." : "待发布年份在来源尚未发布，不做填补。"}</p>
              </div>
            );
          })}
          {study.window ? (
            loadState === "loading" ? <p className="text-[var(--muted)]">{en ? "Loading monthly observations…" : "正在加载月度观测…"}</p>
              : !result ? <p className="text-[var(--muted)]" data-case-window-unavailable>{en ? "Monthly observations are not available, so no window is shown." : "月度观测不可用，因此不显示窗口。"}</p>
                : (
                  <div data-case-window={result.gate}>
                    <p className="font-semibold">{t(MONTHLY_LABEL[study.window.outcome] ?? { zh: study.window.outcome, en: study.window.outcome })} · {countryName(event.country_slug)} · {en ? `±${study.window.months} months` : `前后各 ${study.window.months} 个月`} · {t(GATE[result.gate])}</p>
                    {result.gate === "insufficient_data" ? null : (
                      <>
                        <svg viewBox="0 0 680 190" className="w-full" role="img" aria-label={en ? `Monthly window chart, event month ${result.event_period}` : `月度窗口图，事件月 ${result.event_period}`} data-case-window-chart>
                          {[cMin, (cMin + cMax) / 2, cMax].map((tick) => <g key={tick}><line x1={56} y1={py(tick)} x2={656} y2={py(tick)} stroke="var(--line)" strokeWidth="0.5" /><text x={50} y={py(tick) + 3} textAnchor="end" fontSize="9" fill="var(--muted)">{tick.toLocaleString("en", { maximumFractionDigits: 1 })}</text></g>)}
                          {buildLineSegments(result.points).map((segment) => <polyline key={segment[0].period} points={segment.map((point) => `${px(point.index)},${py(point.value)}`).join(" ")} fill="none" stroke="var(--foreground)" strokeWidth="1.5" />)}
                          {monthly?.comparisonResult ? buildLineSegments(monthly.comparisonResult.points).map((segment) => <polyline key={`c-${segment[0].period}`} points={segment.map((point) => `${px(point.index)},${py(point.value)}`).join(" ")} fill="none" stroke="var(--muted)" strokeWidth="1.25" strokeDasharray="4 3" />) : null}
                          <line x1={px(study.window.months)} y1={16} x2={px(study.window.months)} y2={140} stroke="var(--accent)" strokeDasharray="4 3" />
                          {result.points.filter((_, index) => index % 6 === 0).map((point) => <text key={point.period} x={px(result.points.indexOf(point))} y={156} textAnchor="middle" fontSize="9" fill="var(--muted)">{point.period}</text>)}
                          <g fontSize="9" fill="var(--muted)"><line x1={56} y1={176} x2={74} y2={176} stroke="var(--foreground)" strokeWidth="1.5" /><text x={80} y={179}>{countryName(event.country_slug)}</text>{monthly?.comparisonResult ? <><line x1={170} y1={176} x2={188} y2={176} stroke="var(--muted)" strokeDasharray="4 3" /><text x={194} y={179}>{countryName(study.window.comparison!.country)} {en ? "(descriptive context, not a control)" : "（描述性背景，非对照组）"}</text></> : null}<text x={460} y={179}>{en ? `Event month ${result.event_period}; gaps are not interpolated` : `事件月 ${result.event_period}；缺失月份不插值`}</text></g>
                        </svg>
                        <dl className="grid gap-px overflow-hidden border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3" data-case-window-stats>
                          {([
                            [en ? "Pre-event mean" : "事件前均值", number(result.pre_period_mean)],
                            [en ? `Event month ${result.event_period} (separate)` : `事件月 ${result.event_period}（单独报告）`, number(result.event_period_value)],
                            [en ? "Post-event mean (event month excluded)" : "事件后均值（不含事件月）", number(result.post_period_mean)],
                            [en ? "Change, pre to post (percentage points)" : "事件前后变化（百分点）", signed(result.absolute_change_pre_to_post)],
                            [en ? "Observations before / after" : "事件前 / 后观测数", `${result.pre_observations} / ${result.post_observations}`],
                            [en ? "Missing months" : "缺失月份", result.missing_periods.length ? result.missing_periods.join(", ") : (en ? "none" : "无")],
                          ] as Array<[string, string]>).map(([label, value]) => <div key={label} className="bg-[var(--surface)] p-3"><dt className="text-xs text-[var(--muted)]">{label}</dt><dd className="metric-number mt-1 font-semibold">{value}</dd></div>)}
                        </dl>
                        {monthly?.comparisonResult ? <p className="text-xs" data-case-comparison={study.window.comparison!.country}>{en ? `${countryName(study.window.comparison!.country)}, same engine and window: pre-event mean ${number(monthly.comparisonResult.pre_period_mean)}, event month ${number(monthly.comparisonResult.event_period_value)}, post-event mean ${number(monthly.comparisonResult.post_period_mean)}. ` : `${countryName(study.window.comparison!.country)}，相同引擎与窗口：事件前均值 ${number(monthly.comparisonResult.pre_period_mean)}，事件月 ${number(monthly.comparisonResult.event_period_value)}，事件后均值 ${number(monthly.comparisonResult.post_period_mean)}。`}{t(study.window.comparison!.rationale)}</p> : null}
                        <p className="text-xs text-[var(--muted)]" data-case-window-source>{en ? "Observation period" : "观测期"} {result.points[0]?.period}–{result.points.at(-1)?.period} · {en ? "unit" : "单位"} {result.unit ?? "%"} · {en ? "definition" : "定义"} {monthly?.definition ?? "—"} · {en ? "latest published month" : "最新已发布月份"} {monthly?.latest ?? "—"} · <a href={study.window.source.url} target="_blank" rel="noreferrer" className="text-[var(--accent)] underline">{study.window.source.label} ↗</a></p>
                        <details className="advanced-disclosure"><summary>{en ? `Observation IDs (${result.data_trace.length})` : `观测 ID（${result.data_trace.length} 条）`}</summary><p className="mt-2 break-words font-mono text-[10px] leading-5 text-[var(--muted)]">{result.data_trace.join(" · ")}</p></details>
                      </>
                    )}
                  </div>
                )
          ) : study.window_blocker ? <p className="border-l-4 border-[var(--warning)] pl-3" data-case-window-blocker>{t(study.window_blocker)}</p> : null}
          <p className="text-xs text-[var(--muted)]">{en ? "National aggregates are not measurements of a single decision or project. The window is computed by the existing event-window engine and is descriptive only." : "国家总量不是对单一决定或项目的测量。窗口由现有事件窗口引擎计算，只作描述。"}</p>
        </Section>

        <Section id="context" n={6} title={en ? "Historical and comparative context" : "历史与比较背景"}>
          <p>{t(study.comparison_note)}</p>
          {study.window?.external && monthly?.externalResult && monthly.externalResult.gate !== "insufficient_data" ? (
            <p data-case-external={study.window.external.outcome}>{t(MONTHLY_LABEL[study.window.external.outcome] ?? { zh: study.window.external.outcome, en: study.window.external.outcome })}{en ? `: pre-event mean ${number(monthly.externalResult.pre_period_mean)}, event month ${number(monthly.externalResult.event_period_value)}, post-event mean ${number(monthly.externalResult.post_period_mean)} (${monthly.externalResult.unit ?? ""}). ` : `：事件前均值 ${number(monthly.externalResult.pre_period_mean)}，事件月 ${number(monthly.externalResult.event_period_value)}，事件后均值 ${number(monthly.externalResult.post_period_mean)}（${monthly.externalResult.unit ?? ""}）。`}{t(study.window.external.rationale)} <a href={study.window.external.source.url} target="_blank" rel="noreferrer" className="text-xs text-[var(--accent)] underline">{study.window.external.source.label} ↗</a></p>
          ) : null}
        </Section>

        <Section id="alternatives" n={7} title={en ? "Competing explanations" : "其他可能的解释"}>
          <ul className="grid gap-2">{study.alternatives.map((item) => <li key={item.text.en} data-case-alternative={item.kind}><span className="mr-2 text-xs font-semibold text-[var(--accent)]">{t(ALTERNATIVE[item.kind])}</span>{t(item.text)}</li>)}</ul>
          {study.concurrent_projects.length ? <div data-case-concurrent-projects><p className="text-xs text-[var(--muted)]">{en ? "Other Atlas project records, same country" : "Atlas 中同一国家的其他项目记录"}</p><ul className="list-disc pl-5">{study.concurrent_projects.map((project) => <li key={project.project_id}><span className="font-semibold">{t(project.label)}</span> — {t(project.status)}</li>)}</ul></div> : null}
          <div data-case-overlaps={overlaps.length}>
            <p className="text-xs text-[var(--muted)]">{en ? `Other verified events in ${countryName(event.country_slug)} within ±12 months (event-window engine): ${overlaps.length}` : `${countryName(event.country_slug)} 事件前后 12 个月内的其他已核验事件（事件窗口引擎）：${overlaps.length} 件`}</p>
            {overlaps.length ? <ul className="grid gap-1 text-xs">{overlaps.map((overlap) => <li key={overlap.event_id}>{overlap.date} · <span lang="zh-CN" data-original-language="zh-CN">{overlap.title}</span></li>)}</ul> : null}
          </div>
          <p className="text-xs text-[var(--muted)]">{en ? "These are potential confounders or context, not claims that they explain the observed values." : "这些是潜在混杂因素或背景，并不表示它们解释了观察到的数值。"}</p>
        </Section>

        <Section id="limits" n={8} title={en ? "What this case can and cannot establish" : "本案例能证实与不能证实的内容"}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div data-case-can><p className="text-xs text-[var(--muted)]">{en ? "Can establish" : "能够证实"}</p><ul className="list-disc pl-5">{study.can_establish.map((item) => <li key={item.en}>{t(item)}</li>)}</ul></div>
            <div data-case-cannot><p className="text-xs text-[var(--muted)]">{en ? "Cannot establish" : "不能证实"}</p><ul className="list-disc pl-5">{study.cannot_establish.map((item) => <li key={item.en}>{t(item)}</li>)}</ul></div>
          </div>
          <p className="text-xs text-[var(--muted)]">{en ? "A descriptive window is not an identified event effect. Formal event studies, difference-in-differences and causal identification remain closed until a separate research design is approved." : "描述性窗口不是经过识别的事件效应。正式事件研究、双重差分和因果识别在另行批准研究设计之前保持关闭。"}</p>
        </Section>

        <Section id="sources" n={9} title={en ? "Original sources" : "原始来源"}>
          <ul className="grid gap-1">{study.sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer" className="text-[var(--accent)] underline">{source.label} ↗</a> — {t(source.supports)}</li>)}</ul>
          <div className="flex flex-wrap items-center gap-3">
            <NotebookCollect create={() => ({
              type: "event", title: event.title, labels: { "zh-CN": study.title.zh, en: study.title.en }, url: caseUrl,
              canonical_ids: [event.event_id, `case_study:${event.event_id}`], countries: [event.country_slug, ...(study.window?.comparison ? [study.window.comparison.country] : [])], periods: [event.date],
              sources: study.sources.map((source) => ({ institution: source.label, dataset: source.label, url: source.url, layer: "case_study_source" })),
              layer: "reviewed_case_study", comparability: "descriptive_case_study_not_an_identified_effect",
              warnings: ["Reviewed descriptive case study; live research link, not a frozen result.", "Descriptive window only; not an identified event effect."],
              warning_labels: { "zh-CN": ["经审阅的描述性案例研究；这是实时研究链接，不是冻结的结果。", "仅为描述性窗口，不是经过识别的事件效应。"], en: ["Reviewed descriptive case study; live research link, not a frozen result.", "Descriptive window only; not an identified event effect."] },
              metadata: { event_type: event.event_type, status: event.data_status, entersModel: false, original_language: "zh-CN", filters: (study.window ? { outcome: study.window.outcome, window_months: study.window.months, comparison: study.window.comparison?.country ?? "" } : { window: "none" }) as Record<string, string | number>, reference: caseUrl },
            })} label={en ? "Save original case to Notebook" : "保存原案例到研究笔记"} />
            <p className="text-xs text-[var(--muted)]">{en ? "Saves the reviewed case and sources. Save custom settings in the policy window above. Both links open live data." : "保存原案例与来源。自选参数请在上方政策窗口单独保存。两种链接均打开实时数据。"}</p>
          </div>
        </Section>
        {mechanism ? <Section id="mechanism-research" n={10} title={en ? "Structured research chain and comparison (E1)" : "结构化研究链条与比较（E1）"}>
          <div data-e1-record={mechanism.case_id}>
            <p className="text-xs text-[var(--muted)]">{en ? "A · Event" : "A · 事件"}</p>
            <p data-e1-event><span className="font-semibold">{t(mechanism.event.responsible.institution)}</span> · {mechanism.event.responsible.primary_source_kind === "company_statement" ? (en ? "company statement (not an official public record)" : "企业声明（不是官方公共记录）") : (en ? "official EU publication" : "欧盟官方发布")} · <a href={mechanism.event.responsible.primary_source_url} target="_blank" rel="noreferrer" className="text-[var(--accent)] underline">{en ? "primary source" : "主要来源"} ↗</a></p>
            <p className="text-xs">{t(mechanism.event.responsible.decision)}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--muted)]">{en ? "B · Mechanism: institutions and conditions" : "B · 机制：相关机构与条件"}</p>
            <ul className="list-disc pl-5">{mechanism.mechanism.institutions.map((x) => <li key={x.en}>{t(x)}</li>)}</ul>
            <ul className="mt-2 grid gap-1" data-e1-conditions>{mechanism.mechanism.conditions.map((c) => <li key={c.condition.en} data-e1-condition={c.status}><span className={`mr-2 text-xs font-semibold ${c.status === "documented" ? "text-[var(--accent)]" : "text-[var(--muted)]"}`}>{c.status === "documented" ? (en ? "Documented" : "有记录") : (en ? "Not documented" : "无记录")}</span>{t(c.condition)}</li>)}</ul>
          </div>
          <div>
            <p className="text-xs text-[var(--muted)]">{en ? "C · Indicators not held" : "C · 未掌握的指标"}</p>
            <ul className="list-disc pl-5" data-e1-missing>{mechanism.indicators.missing.map((x) => <li key={x.en}>{t(x)}</li>)}</ul>
            {mechanism.political.interval ? <p className="mt-2" data-e1-interval>{en ? `Between the admitted ${mechanism.political.interval.fromDate.slice(0, 4)} and ${mechanism.political.interval.toDate.slice(0, 4)} elections (the event is ${mechanism.political.interval.monthsAfterFrom} months after the first and ${mechanism.political.interval.monthsBeforeTo} months before the second).` : `位于已准入的 ${mechanism.political.interval.fromDate.slice(0, 4)} 年与 ${mechanism.political.interval.toDate.slice(0, 4)} 年选举之间（事件在前一届之后 ${mechanism.political.interval.monthsAfterFrom} 个月、后一届之前 ${mechanism.political.interval.monthsBeforeTo} 个月）。`} <a href={`${en ? "/en" : ""}${mechanism.political.interval.studyPath}`} className="text-[var(--accent)] underline">{en ? "Open the election research case" : "打开选举研究案例"}</a></p> : null}
          </div>
          <div>
            <p className="text-xs text-[var(--muted)]">{en ? "D · Evidence assessment" : "D · 证据评估"}</p>
            <div className="grid gap-3 sm:grid-cols-2" data-e1-assessment>
              {([["documented", en ? "Directly documented" : "直接有记录", mechanism.assessment.documented], ["contemporaneous", en ? "Only contemporaneous" : "仅为同期", mechanism.assessment.contemporaneous], ["hypothesis", en ? "Research hypothesis" : "研究假设", mechanism.assessment.hypotheses], ["causality", en ? "Needed to establish causality" : "确立因果所需", mechanism.assessment.causalityRequirements]] as Array<[string, string, Bi[]]>).map(([key, label, items]) => <div key={key} data-e1-assessment-kind={key}><p className="font-semibold">{label}</p><ul className="list-disc pl-5">{items.map((x) => <li key={x.en}>{t(x)}</li>)}</ul></div>)}
            </div>
          </div>
          <div data-e2-implementation={mechanism.implementation.method_version}>
            <p className="text-xs text-[var(--muted)]">{en ? "Implementation evidence (E2): announced, approved, implemented, realised" : "实施证据（E2）：公告、批准、实施、实现"}</p>
            <ul className="mt-1 flex flex-wrap gap-2" data-e2-stages>{mechanism.implementation.stages.map((s) => <li key={s.stage} data-e2-stage={s.stage} data-e2-status={s.status} className={`rounded border px-3 py-1 text-xs ${s.status === "verified" ? "border-[var(--foreground)] font-semibold" : "border-[var(--line)] text-[var(--muted)]"}`}>{E2_STAGE[s.stage][en ? "en" : "zh"]}: {E2_STATUS[s.status][en ? "en" : "zh"]}{s.disputed && s.status !== "disputed" ? (en ? ` · ${s.disputed} disputed` : ` · ${s.disputed} 项有争议`) : ""}</li>)}</ul>
            <p className="mt-1 text-xs text-[var(--muted)]">{en ? "Documentary evidence status, not a performance score. Verified = an official document supports the claim; announced = only the party concerned states it; disputed = contested and no primary record located; unavailable = nothing located." : "这是文件证据状态，不是绩效评分。已核实 = 有官方文件支持；已公告 = 只有当事方陈述；有争议 = 存在争议且未找到一手记录；不可得 = 未找到任何记录。"}</p>
            <label className="mt-3 block text-sm">{en ? "Jump to a documented milestone" : "跳至时间线记录"}
              <select className="field-control mt-1" value="" onChange={e=>document.getElementById(e.target.value)?.focus()}>
                <option value="">{en ? "Choose a record" : "选择记录"}</option>
                {mechanism.implementation.milestones.map(m=><option key={m.id} value={`milestone-${m.id}`}>{m.event_date??(en?"Undated":"无日期")} · {t(m.claim)}</option>)}
              </select>
            </label>
            <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label={en ? "Implementation chronology (scrollable)" : "实施时间线（可横向滚动）"}>
              <table className="research-data-table min-w-[720px] text-left text-xs" data-e2-chronology>
                <thead><tr><th className="px-2 py-1">{en ? "Date" : "日期"}</th><th className="px-2 py-1">{en ? "Stage · status" : "阶段 · 状态"}</th><th className="px-2 py-1">{en ? "Claim" : "陈述"}</th><th className="px-2 py-1">{en ? "Amounts and units" : "金额与单位"}</th><th className="px-2 py-1">{en ? "Source" : "来源"}</th></tr></thead>
                <tbody>{mechanism.implementation.milestones.map((m) => <tr key={m.id} id={`milestone-${m.id}`} tabIndex={-1} data-e2-milestone={m.id} data-e2-milestone-status={m.status} data-e2-scope={m.scope}>
                  <td className="px-2 py-1 align-top metric-number">{m.event_date ?? (en ? "undated" : "无日期")}{m.publication_date && m.publication_date !== m.event_date ? <span className="block text-[var(--muted)]">{en ? "published" : "发布"} {m.publication_date}</span> : null}</td>
                  <td className="px-2 py-1 align-top">{E2_STAGE[m.stage][en ? "en" : "zh"]} · <span className={m.status === "verified" ? "font-semibold" : "text-[var(--muted)]"}>{E2_STATUS[m.status][en ? "en" : "zh"]}</span>{m.scope !== "event_specific" ? <span className="block text-[var(--muted)]">{m.scope === "whole_plan" ? (en ? "whole plan" : "整个计划") : (en ? "zone infrastructure" : "园区基础设施")}</span> : null}</td>
                  <td className="px-2 py-1 align-top">{t(m.claim)}{m.note ? <span className="block text-[var(--muted)]">{t(m.note)}</span> : null}</td>
                  <td className="px-2 py-1 align-top">{[...m.amounts.map((a) => `${a.currency} ${groupDigits(a.value)} · ${t(E2_LABEL[a.kind])}${a.precision === "rounded_as_published" ? (en ? " (as published)" : "（按公布值）") : ""}`), ...m.quantities.map((q) => `${groupDigits(q.value)} ${t(E2_LABEL[q.unit])} · ${t(E2_LABEL[q.kind])}`)].map((x) => <span key={x} className="block">{x}</span>)}</td>
                  <td className="px-2 py-1 align-top">{t(m.institution)}<span className="block">{m.url ? <a href={m.url} target="_blank" rel="noreferrer" className="text-[var(--accent)] underline">{m.document_ref} ↗</a> : m.document_ref}</span></td>
                </tr>)}</tbody>
              </table>
            </div>
            <p className="mt-2 font-semibold">{en ? "Published observations and the implementation record" : "已发布观测值与实施记录"}</p>
            <ul className="list-disc pl-5" data-e2-links>{mechanism.implementation.links.map((l) => <li key={l.indicatorId} data-e2-link={l.indicatorId} data-e2-use={l.use}>{t(mechanism.indicators.annual.find((a) => a.indicatorId === l.indicatorId)?.name ?? { en: l.indicatorId, zh: l.indicatorId })} ({en ? "latest published year" : "最新已发布年份"} {l.latestPublishedYear ?? "—"}; {t(E2_LABEL[l.timing])}; {t(E2_LABEL[l.use])}): {t(l.reason)} <a className="underline" href={`${en?"/en":""}/data/?${new URLSearchParams({country:event.country_slug,comparison_indicator:"annual:"+l.indicatorId})}`}>{en?"Explore the annual series":"查看年度序列"}</a></li>)}</ul>
            <p className="mt-2 font-semibold">{en ? "Unresolved" : "尚未解决"}</p>
            <ul className="list-disc pl-5" data-e2-unresolved>{mechanism.implementation.unresolved.map((u) => <li key={u.en}>{t(u)}</li>)}</ul>
          </div>
          {comparison ? <div>
            <p className="text-xs text-[var(--muted)]">{en ? "E · Comparison across the reviewed cases" : "E · 已审阅案例之间的比较"}</p>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={en ? "Comparison of cases (scrollable)" : "案例比较（可横向滚动）"}>
              <table className="research-data-table min-w-[720px] text-left text-xs" data-e1-comparison>
                <thead><tr><th className="px-2 py-1">{en ? "Dimension" : "维度"}</th>{Object.keys(comparison.rows[0].values).map((id) => <th key={id} className="px-2 py-1">{t(mechanisms.find((m) => m.event_id === id)!.event.title)}</th>)}</tr></thead>
                <tbody>{comparison.rows.map((row) => <tr key={row.key} data-e1-dimension={row.key}><th scope="row" className="px-2 py-1 font-normal">{t(row.label)}{row.note ? <span className="block text-[var(--muted)]">{t(row.note)}</span> : null}</th>{Object.entries(row.values).map(([id, v]) => <td key={id} className="px-2 py-1">{v}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <ul className="mt-2 list-disc pl-5" data-e1-findings>{comparison.findings.map((f) => <li key={f.en}>{t(f)}</li>)}</ul>
          </div> : null}
          <div id="event-case-downloads" tabIndex={-1} className="flex flex-wrap items-center gap-4 max-md:scroll-mt-28">
            <p className="w-full font-semibold" data-e1-csv-scope>{en ? `CATL and REPowerEU · original cases only · ${csvRows} CSV records` : `CATL 和 REPowerEU · 仅含原案例 · CSV 共 ${csvRows} 条记录`}</p>
            <p className="w-full">{windowSummary
              ? (en ? "Monthly window included" : "含月度窗口") + " · " + countryName(event.country_slug) + " · " + windowSummary.eventPeriod
              : loadState === "loading" && study.window ? (en ? "Monthly observations are loading." : "正在加载月度观测。")
              : (en ? "No monthly window is included for this selection." : "当前选择的导出不含月度窗口。")}</p>
            <button type="button" className="underline" data-e1-export-json onClick={() => void exportJson()}>{en ? "Both cases (JSON)" : "两份案例（JSON）"}</button>
            <button type="button" className="underline" data-e1-export-csv onClick={() => download(caseCsv, "event-mechanism-research.csv", "text/csv;charset=utf-8")}>{en ? "Both cases (CSV)" : "两份案例（CSV）"}</button>
            {digest ? <span className="break-all text-xs" data-e1-digest>SHA-256: {digest}</span> : null}
          </div>
          <p>{en ? "Custom policy windows are saved separately in Notebook." : "自选政策窗口需单独保存到研究笔记。"}{" "}
            <a href="#policy-observations" className="underline">{en ? "Go to policy window" : "前往政策窗口"}</a></p>
          <p className="text-xs text-[var(--muted)]">{en ? "Both cases in one export, each record naming its sources in a shared index, including the implementation documents with their retrieval date and, for PDF documents, their SHA-256. The monthly window enters only for the case shown, from the engine result above. Nothing here estimates an event effect." : "两个案例在同一导出文件中，每条记录都在共享索引中注明来源，包括实施文件及其读取日期，PDF 文件另附 SHA-256。月度窗口只计入当前显示的案例，取自上方的引擎结果。这里不估计任何事件效应。"}</p>
        </Section> : null}
      </div>
    </article>
  );
}
