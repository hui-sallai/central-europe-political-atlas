"use client";

import { useMemo, useState } from "react";
import { useScenarioParameters } from "./useScenarioParameters";
import { useLocale } from "@/i18n/LocaleProvider";
import { ResearchTimeSeriesChart, type ChartSeries } from "@/components/ResearchTimeSeriesChart";
import { NotebookCollect } from "@/components/NotebookCollect";
import { PLATFORM_BASE_URL } from "@/lib/releaseMetadata";
import { policyIndicator, policyStages, policyWindow } from "@/lib/policyObservationWindow";
import { researchCountries } from "@/lib/researchData";
import type { EvidenceDraft } from "@/lib/researchNotebook";
import type { Event } from "@/types/Event";
import type { HighFrequencyPoint } from "@/lib/eventWindowEngine";

interface Props {
  event: Event;
  series: HighFrequencyPoint[];
  loadState: "loading" | "ready" | "error";
}

const horizons = Array.from({ length: 24 }, (_, i) => String(i + 1));
const stageLabels = {
  announcement: ["Announcement", "公告"], approval: ["Approval", "批准"],
  implementation: ["Implementation", "实施"], realized_outcome: ["Realised outcome", "已实现结果"],
} as const;

export function PolicyObservationWindow({ event, series, loadState }: Props) {
  const en = useLocale() === "en";
  const language = en ? "en" : "zh";
  const { query, update } = useScenarioParameters();
  const restoring = query.get("event") === event.event_id;
  const indicator = policyIndicator(event.event_id);
  const stages = policyStages(event.event_id);
  const params = restoring ? query : null;
  const { stageId, peer, pre, post } = useMemo(() => ({
    stageId: params?.get("policy_anchor") ?? indicator?.defaultStage ?? "",
    peer: params?.get("policy_peer") ?? "",
    pre: params?.get("policy_pre") ?? "12",
    post: params?.get("policy_post") ?? "6",
  }), [params, indicator]);
  const [open, setOpen] = useState(restoring && query.has("policy_anchor"));
  const name = (slug: string) => {
    const item = researchCountries.find(c => c.slug === slug);
    return (en ? item?.name : item?.name_zh) ?? slug;
  };
  const milestone = stages.find(s => s.id === stageId);
  const valid = !!milestone && horizons.includes(pre) && horizons.includes(post) &&
    (!peer || (peer !== event.country_slug && researchCountries.some(c => c.slug === peer)));
  const window = useMemo(() => open && valid && loadState === "ready"
    ? policyWindow(event, stageId, series, peer || null, Number(pre), Number(post))
    : null, [event, stageId, series, peer, pre, post, valid, loadState, open]);
  if (!indicator) return null;
  const fields = { tab: "run", skill: "event_window_analysis", country: event.country_slug,
    event: event.event_id, section: "case", policy_anchor: stageId, policy_pre: pre, policy_post: post };
  const link = new URLSearchParams(fields);
  if (peer) link.set("policy_peer", peer);
  const href = `${en ? "/en" : ""}/models/?${link}#policy-observations`;
  function change(key: "policy_anchor" | "policy_peer" | "policy_pre" | "policy_post", next: string) {
    // Persist the shareable selection synchronously, including removal of a cleared peer.
    update({ ...fields, policy_peer: peer || null, [key]: next || null }, "replace", "policy-observations");
  }
  const milestoneDate = milestone?.event_date;
  const documentUrl = milestone?.url;
  const createWindow = window && milestone && milestoneDate && documentUrl ? (): EvidenceDraft => {
    const reference = new URL(href, PLATFORM_BASE_URL).href;
    const countries = peer ? [event.country_slug, peer] : [event.country_slug];
    const labels = {
      "zh-CN": `政策窗口 · ${indicator.label.zh} · ${milestoneDate}`,
      en: `Policy window · ${indicator.label.en} · ${milestoneDate}`,
    };
    const warnings = {
      "zh-CN": ["保存的是可重开的窗口设置，观测可能修订。前后变化不能证明政策效果。"],
      en: ["This configuration opens live observations subject to revision. Before-and-after changes do not identify a policy effect."],
    };
    if (window.limitation) {
      warnings["zh-CN"].push(window.limitation.zh);
      warnings.en.push(window.limitation.en);
    }
    if (!window.comparable) {
      warnings["zh-CN"].push("可用观测不足，无法报告窗口均值。");
      warnings.en.push("Insufficient eligible observations to report window means.");
    }
    // A view retains its parameters in the Notebook identity. The original event keeps its existing identity.
    return {
      type: peer ? "country_comparison" : "series_view", title: labels[en ? "en" : "zh-CN"], labels, url: reference,
      canonical_ids: [event.event_id, milestone.id, indicator.id], countries,
      periods: window.rows.map(row => row.period), unit: indicator.unit,
      sources: [
        { institution: milestone.institution.en, dataset: milestone.document_ref, url: documentUrl,
          layer: "policy_milestone", retrieved_at: milestone.retrieved },
        { institution: "Eurostat", dataset: indicator.label.en, url: indicator.url,
          layer: "monthly_observation", original_unit: indicator.unit, code: indicator.id },
      ],
      layer: "policy_observation_window", comparability: "descriptive_window_not_an_identified_effect",
      warnings: warnings.en, warning_labels: warnings,
      metadata: { reference, status: window.reference.gate, entersModel: false,
        filters: { event: event.event_id, outcome: indicator.id, policy_anchor: milestone.id,
          milestone_date: milestoneDate, policy_peer: peer, policy_pre: Number(pre), policy_post: Number(post),
          pre_observations: window.reference.pre_observations, post_observations: window.reference.post_observations } },
    };
  } : null;
  const options = horizons.map(n => <option key={n}>{n}</option>);
  const label = indicator.label[language];
  const chartSeries: ChartSeries[] = [];
  if (window) {
    for (const slug of [event.country_slug, ...(peer ? [peer] : [])]) {
      const isPrimary = slug === event.country_slug;
      chartSeries.push({ id: slug, label: name(slug), color: isPrimary ? "var(--accent)" : "var(--foreground)",
        dash: isPrimary ? undefined : "5 3", points: window.rows.map(row => ({
          x: row.period, y: isPrimary ? row.reference : row.comparator,
          detail: (isPrimary ? row.referenceId : row.comparatorId) ?? (en ? "No eligible observation" : "无可用观测"),
          sourceUrl: indicator.url, source: "Eurostat", unit: indicator.unit,
        })) });
    }
  }
  return <details id="policy-observations" className="advanced-disclosure mt-4 min-w-0 max-md:scroll-mt-28" open={open}
    onToggle={e => setOpen(e.currentTarget.open)} data-policy-window>
    <summary className="cursor-pointer font-semibold">{en ? "Compare monthly observations around a policy milestone" : "比较政策节点前后的月度观测"}</summary>
    {open && <div className="mt-3 grid min-w-0 gap-3 text-sm">
      <p>{indicator.context[language]}</p>
      <label>{en ? "Documented milestone" : "有文件依据的政策节点"}
        <select className="field-control mt-1 w-full" value={milestone ? stageId : ""} onChange={e => change("policy_anchor", e.target.value)} data-policy-anchor>
          <option value="" disabled>{en ? "Choose a documented date" : "请选择有文件依据的日期"}</option>
          {stages.map(s => <option key={s.id} value={s.id}>{s.event_date} · {stageLabels[s.stage][en ? 0 : 1]} · {s.document_ref}</option>)}
        </select></label>
      {milestone && <p data-policy-record className="break-words"><strong>{milestone.event_date} · {stageLabels[milestone.stage][en ? 0 : 1]}</strong> · {milestone.claim[language]}{" "}
        {milestone.url && <a className="underline" href={milestone.url}>{milestone.institution[language]} · {milestone.document_ref}</a>}</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <label>{en ? "Comparison country" : "比较国家"}<select data-policy-peer className="field-control mt-1 w-full"
          value={peer} onChange={e => change("policy_peer", e.target.value)}>
          <option value="">{en ? "Case country only" : "仅案例国家"}</option>
          {researchCountries.filter(c => c.slug !== event.country_slug).map(c => <option key={c.slug} value={c.slug}>{name(c.slug)}</option>)}
        </select></label>
        <label>{en ? "Months before the milestone" : "节点前月数"}<select data-policy-pre className="field-control mt-1 w-full" value={pre} onChange={e => change("policy_pre", e.target.value)}>{options}</select></label>
        <label>{en ? "Months after the milestone" : "节点后月数"}<select data-policy-post className="field-control mt-1 w-full" value={post} onChange={e => change("policy_post", e.target.value)}>{options}</select></label>
      </div>
      {!valid ? <p role="status">{en ? "The link contains an unavailable milestone, country or window. Select a documented date, a different country or the case country alone, and 1–24 months on each side." : "链接中的节点、国家或窗口不可用。请选择有文件依据的日期，选择其他比较国家或仅查看案例国家，并在节点前后各选 1 至 24 个月。"}</p> :
        <div className="flex flex-wrap items-center gap-3">
          <a className="underline" href={href}>{en ? "Link to this policy window" : "此政策窗口的研究链接"}</a>
          {createWindow && <NotebookCollect create={createWindow}
            label={en ? "Save current policy window to Notebook" : "保存当前政策窗口到研究笔记"} />}
        </div>}
      {valid && loadState !== "ready" && <p role="status">{loadState === "loading" ? (en ? "Loading published monthly observations…" : "正在加载已发布的月度观测…") : (en ? "The monthly observations could not be loaded." : "月度观测加载失败。")}</p>}
      {window && <>
        {window.limitation && <p data-policy-limitation>{window.limitation[language]}</p>}
        <p data-policy-coverage>{label} · {indicator.unit} · {en ? "Milestone month" : "节点所在月"} {window.reference.event_period}.{" "}
          {en ? "Months used before / after" : "纳入的前／后月数"} {window.reference.pre_observations} / {window.reference.post_observations}.
          {" "}{peer && (en ? "Country summaries use months observed in both countries." : "两国均值仅使用双方都有观测的月份。")}</p>
        <p>{en ? "The milestone month is shown separately. Other events can affect national trends. These comparisons describe associations and cannot establish a policy effect." : "节点所在月单独显示。同期其他事件也会影响全国走势，前后对比只能描述关联，无法据此识别政策效应。"}</p>
        {window.comparable ? <div data-policy-means data-gate={window.reference.gate}>
          <p>{window.reference.gate === "exploratory" ? (en ? "Exploratory short window" : "探索性短窗口") : (en ? "Full observation window" : "完整观测窗口")}</p>
          {[window.reference, ...(window.comparator ? [window.comparator] : [])].map(r => <p key={r.country}>
            {name(r.country)} · {en ? "Mean before / after" : "节点前／后均值"}{" "}
            {r.pre_period_mean?.toLocaleString(language, {maximumFractionDigits:2})} / {r.post_period_mean?.toLocaleString(language, {maximumFractionDigits:2})} {indicator.unit}
          </p>)}</div> : <p data-policy-insufficient>{en ? "Too few eligible months to report before-and-after means. A short descriptive window requires at least six months before and three after." : "可用月份不足，无法报告前后均值。短窗口至少需要节点前六个月和节点后三个月的观测。"}</p>}
        <ResearchTimeSeriesChart interactive periodControls={false} xKind="month" xLabel={en ? "Observation month" : "观测月"}
          title={label} description={en ? "National observations around the documented date. Gaps indicate unavailable months." : "文件所载日期前后的全国月度观测，缺口表示没有可用观测。"}
          yLabel={indicator.unit} series={chartSeries} legend />
        <a href={indicator.url} className="underline">Eurostat · {label}</a>
      </>}
    </div>}
  </details>;
}
