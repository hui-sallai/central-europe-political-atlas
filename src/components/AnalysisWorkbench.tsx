"use client";
import type { EventMechanismRecord } from "@/lib/eventMechanismResearch";
import { LocalizedContent } from "@/i18n/LocalizedContent";
import { useLocale } from "@/i18n/LocaleProvider";
import { researchMethodName } from "@/content/researchMethods";
import { analysisNames } from "@/i18n/presentation";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { EcbIdentificationStatus } from "@/components/EcbIdentificationStatus";
import { runtimeAnalysisSkills, resolveAnalysisRoute } from "@/lib/analysisSkills";
import { AnalysisSkillCard } from "@/components/AnalysisSkillCard";
import {countryModelMeaning,countryModelPurpose} from "@/lib/countryModelPresentation";
import { statusLabels } from "@/lib/uiLabels";
import type { Country } from "@/types/Country";
import type { Event } from "@/types/Event";
import type { ModelCard, ModelId, ModelOutput } from "@/types/ModelOutput";
import { TRADE_SESSION_PARAMS } from "@/lib/tradeNetworkPresentation";
import {TransparentModelResearchWorkbench} from "@/components/TransparentModelResearchWorkbench";
import { atlasModels, isAtlasModelId } from "@/lib/atlasModels/catalog";
import { HouseholdPressureWorkbench } from "@/components/HouseholdPressureWorkbench";

const PublishedMonetaryShocks = dynamic(() => import("./PublishedMonetaryShocks").then(module => module.PublishedMonetaryShocks));

const AtlasModelWorkbench = dynamic(() => import("./AtlasModelWorkbench").then(module => module.AtlasModelWorkbench));

const PanelLocalProjectionWorkbench = dynamic(() => import("@/components/PanelLocalProjectionWorkbench").then(module => module.PanelLocalProjectionWorkbench));

const PanelEconometricsWorkbench = dynamic(() => import("@/components/PanelEconometricsWorkbench").then((module) => module.PanelEconometricsWorkbench), {
  loading: () => <p className="mt-6 border-y border-[var(--line)] py-10 text-center text-sm text-[var(--muted)]">正在加载面板工作区…</p>,
});
const TradeNetworkWorkbench = dynamic(() => import("@/components/TradeNetworkWorkbench").then((module) => module.TradeNetworkWorkbench), {
  loading: () => <LocalizedContent><p className="mt-6 border-y border-[var(--line)] py-10 text-center text-sm text-[var(--muted)]">正在加载贸易网络工作区…</p></LocalizedContent>,
});
const EventWindowWorkbench = dynamic(() => import("@/components/EventWindowWorkbench").then((module) => module.EventWindowWorkbench), {
  loading: () => <p className="mt-6 border-y border-[var(--line)] py-10 text-center text-sm text-[var(--muted)]">正在加载事件窗口工作区…</p>,
});
const VarWorkbench = dynamic(() => import("@/components/VarWorkbench").then((module) => module.VarWorkbench), {
  loading: () => <p className="mt-6 border-y border-[var(--line)] py-10 text-center text-sm text-[var(--muted)]">正在加载宏观时间序列工作区…</p>,
});
const MacroDriverWorkbench = dynamic(() => import("@/components/MacroDriverWorkbench").then((module) => module.MacroDriverWorkbench), {
  loading: () => <p className="mt-6 border-y border-[var(--line)] py-10 text-center text-sm text-[var(--muted)]">正在加载宏观驱动工作台…</p>,
});
const LocalProjectionWorkbench = dynamic(() => import("@/components/LocalProjectionWorkbench").then((module) => module.LocalProjectionWorkbench), {
  loading: () => <p className="mt-6 border-y border-[var(--line)] py-10 text-center text-sm text-[var(--muted)]">正在加载本地投影工作区…</p>,
});

type WorkbenchProps = { countries: Country[]; cards: ModelCard[]; outputs: ModelOutput[] };
type EventWindowData = { events: Event[]; mechanisms: EventMechanismRecord[] };
// Kept for the page lifetime: the workbench remounts on URL changes and must not refetch or flash a loading state.
let eventDataCache: EventWindowData | null = null;
export function AnalysisWorkbench(props: WorkbenchProps) {
  const query = useSearchParams();
  const routeKey=new URLSearchParams(query.toString());
  // These workbenches read their own URL inputs. Rebuilding the form for each
  // keystroke discards the focused control while the user is still editing.
  const method = routeKey.get("skill") ?? "composite_indicators";
  if (["composite_indicators", "local_projections", "panel_econometrics", "panel_local_projections", "monetary_policy_identification"].includes(method) || isAtlasModelId(method)) {
    const model = routeKey.get("model") ?? "household_economic_pressure";
    const tab = routeKey.get("tab") ?? "run";
    const key = method === "composite_indicators" ? [method, model, tab] : [method, tab];
    return <LocalizedContent><AnalysisWorkbenchContent key={key.join("/")} {...props} /></LocalizedContent>;
  }
  if (method === "macro_driver_explorer") {
    for (const key of ["driver", "area", "transformation", "history"]) routeKey.delete(key);
  }
  if (method === "network_dependency") {
    for (const key of ["country", ...TRADE_SESSION_PARAMS]) routeKey.delete(key);
    if (routeKey.get("tab") !== "compare") routeKey.set("tab", "run");
    routeKey.sort();
  }
  return <LocalizedContent>{<AnalysisWorkbenchContent key={routeKey.toString()} {...props} />}</LocalizedContent>;
}
function AnalysisWorkbenchContent({ countries, cards }: WorkbenchProps) {
  const locale = useLocale();
  const searchParams = useSearchParams();
  const requestedSkill = searchParams.get("skill");
  const route = resolveAnalysisRoute(requestedSkill, searchParams.get("country"), countries.map((c) => c.slug));
  // Commit a method change only once, with its route. Rendering a new form under
  // the previous route key can discard the first keystroke when Next rekeys it.
  const selectedSkillId = isAtlasModelId(requestedSkill) ? requestedSkill : route.skill?.skill_id ?? "composite_indicators";
  const selectedSkill = runtimeAnalysisSkills.find((s) => s.skill_id === selectedSkillId);
  const category = selectedSkill?.category;
  const modelId = cards.find(card => card.model_id === searchParams.get("model"))?.model_id ?? cards[0]?.model_id ?? "household_economic_pressure";
  const selectedCard=cards.find(c=>c.model_id===modelId);
  const skills = runtimeAnalysisSkills.filter((skill) => skill.category === category);
  const methodName = (skill: (typeof runtimeAnalysisSkills)[number]) => researchMethodName(skill.skill_id, locale) ?? (locale === "en" ? analysisNames[skill.skill_id] : skill.name);
  // The event list and mechanism chains are large and only used by event-analysis methods, so they load when one opens.
  const needsEventData = category === "event_analysis" && selectedSkill?.state === "active";
  const [eventData, setEventData] = useState<EventWindowData | null>(eventDataCache);
  const [eventLoadFailed, setEventLoadFailed] = useState(false);
  const [eventRetry, setEventRetry] = useState(0);
  useEffect(() => {
    if (!needsEventData || eventData) return;
    const controller = new AbortController();
    fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/event-window-data.json`, { signal: controller.signal })
      .then((response) => { if (!response.ok) throw Error("event-window-data.json"); return response.json(); })
      .then((data: EventWindowData) => { eventDataCache = data; setEventData(data); })
      .catch(() => { if (!controller.signal.aborted) setEventLoadFailed(true); });
    return () => controller.abort();
  }, [needsEventData, eventData, eventRetry]);
  // A method switch keeps only the shared tab and country; parameters owned by the previous method are dropped.
  function selectSkill(id:string){
    const u=new URL(location.href);const kept=new URLSearchParams();
    for(const key of ["tab","country"]){const value=u.searchParams.get(key);if(value)kept.set(key,value);}
    if (id === "german-export-exposure") kept.set("country", "germany");
    if (id === "serbia-hicp-index") kept.set("country", "serbia");
    kept.set("skill",id);u.search=kept.toString();
    window.history.replaceState(null,"",u.pathname+u.search+u.hash);
  }
  function selectModel(id:ModelId){
    const u = new URL(window.location.href);
    const params = new URLSearchParams({tab: "run", skill: "composite_indicators", model: id});
    const country = u.searchParams.get("country");
    if (country) params.set("country", country);
    u.search = params.toString();
    window.history.replaceState(null,"",u.pathname+u.search+u.hash);
  }

  const en = locale === "en";
  // A label describes what can be done here. Admission still comes from the registry.
  const groups = [
    { label: en ? "Estimate from observations" : "用观测数据估计", ids: ["growth-unemployment", "panel_econometrics", "reduced_form_var"] },
    { label: en ? "Adjust assumptions" : "调整假设与规则测算", ids: ["electricity-cost", "serbia-hicp-index", "german-export-exposure", "composite_indicators"] },
    { label: en ? "Compare observations" : "描述性比较", ids: ["network_dependency", "event_window_analysis", "macro_driver_explorer"] },
    { label: en ? "Inspect published results" : "查阅已发布结果", ids: ["local_projections", "panel_local_projections", "monetary_policy_identification"] },
  ];
  const countryMethods: Record<string, string> = {
    "german-export-exposure": en ? "German goods export sensitivity to foreign demand" : "德国货物出口对外部需求的敏感性",
    "serbia-hicp-index": en ? "Serbia’s HICP index under alternative year-on-year inflation rates" : "塞尔维亚同比通胀率与调和消费者价格指数换算",
  };
  const methods = [
    ...Object.entries(atlasModels).map(([id, model]) => ({
      id, title: researchMethodName(id, locale) ?? countryMethods[id] ?? model.question[locale],
    })),
    ...runtimeAnalysisSkills.filter(skill => skill.state === "active" || skill.skill_id === selectedSkillId).map(skill => ({
      id: skill.skill_id, title: methodName(skill) + (skill.state === "active" ? "" : en ? " · Not available for calculation" : " · 当前不提供计算"),
    })),
  ];
  const option = ({ id, title }: { id: string; title: string }) => <option key={id} value={id}>{title}</option>;
  const picker = (
    <label className="block max-w-xl font-semibold">{en ? "Research method" : "研究方法"}
      <select className="field-control mt-2" value={selectedSkillId} onChange={e => selectSkill(e.target.value)}>
        {groups.map(({label, ids}) => <optgroup key={label} label={label}>
          {methods.filter(method => ids.includes(method.id)).map(option)}
        </optgroup>)}
        {methods.filter(method => !groups.some(group => group.ids.includes(method.id))).map(option)}
      </select>
    </label>
  );
  const modelPicker = category === "composite_indicators" && selectedSkill?.state === "active" ? (
          <label className="block max-w-xl">{en ? "Analysis model" : "分析模型"}
            <select className="field-control mt-2" value={modelId} onChange={e => selectModel(e.target.value as ModelId)}>
              {cards.map(c => <option key={c.model_id} value={c.model_id}>{en ? c.name : c.name_zh}</option>)}
            </select>
          </label>
  ) : null;
  const controls = searchParams.get("question") ? (
    <details className="my-2 max-w-xl" data-method-switch>
      <summary className="cursor-pointer py-2 text-sm font-semibold text-[var(--accent)]">{en ? "Switch research method" : "切换研究方法"}</summary>
      <div className="grid gap-3">{picker}{modelPicker}</div>
    </details>
  ) : picker;
  if (isAtlasModelId(selectedSkillId)) {
    const country = searchParams.get("country");
    return <section className="mt-8">
      {controls}
      <AtlasModelWorkbench key={selectedSkillId} id={selectedSkillId} countries={countries}
        initialCountry={countries.find(row => row.slug === country)?.slug} />
    </section>;
  }
  if (!selectedSkill) return null;

  return <LocalizedContent>{(
    <section className="mt-4">
      {route.notices.map((notice) => <p key={notice} role="status" className="my-4 text-sm">{notice}</p>)}
      {controls}
      {category !== "network_analysis" && <AnalysisSkillCard skill={selectedSkill} />}
      {selectedSkill.state !== "active" ? null : category === "composite_indicators" ? (
        <div className="mt-4">
          {!searchParams.get("question") && modelPicker}
          {selectedCard && <details className="mt-3 max-w-3xl text-sm leading-6">
            <summary className="cursor-pointer font-semibold text-[var(--accent)]">{en ? "What the score measures and its inputs" : "分数含义与计算输入"}</summary>
            <p className="mt-2">{countryModelPurpose(selectedCard, locale)}</p>
            <p className="mt-2">{selectedCard.inputs.map(i => i.label).join(" · ")}</p>
            <p className="mt-2">{countryModelMeaning(selectedCard, locale)}</p>
          </details>}
          {modelId === "household_economic_pressure" ? <HouseholdPressureWorkbench countries={countries}/> : <TransparentModelResearchWorkbench key={modelId} model={modelId} countries={countries}/>}
        </div>
      ) : category === "panel_econometrics" ? (
        selectedSkillId === "panel_local_projections" ? <PanelLocalProjectionWorkbench /> : <PanelEconometricsWorkbench countries={countries} />
      ) : category === "network_analysis" ? (
        <>
          <TradeNetworkWorkbench countries={countries} initialCountry={route.countrySlug} />
          <AnalysisSkillCard skill={selectedSkill} />
        </>
      ) : category === "event_analysis" ? (
        eventData ? <EventWindowWorkbench
          countries={countries}
          events={eventData.events}
          initialCountry={route.countrySlug}
          initialEvent={searchParams.get("event") ?? undefined}
          initialOutcome={searchParams.get("outcome") ?? undefined}
          mechanisms={eventData.mechanisms}
        /> : eventLoadFailed ? <p className="mt-6 border-y border-[var(--line)] py-10 text-center text-sm" role="status" data-event-data-load-failed>{locale === "en" ? "The event list could not be loaded. This is not evidence that no events are recorded. " : "事件列表读取失败；这不表示没有登记事件。"}<button type="button" className="underline" data-retry-event-data onClick={() => { setEventLoadFailed(false); setEventRetry((n) => n + 1); }}>{locale === "en" ? "Retry" : "重试"}</button></p>
        : <p className="mt-6 border-y border-[var(--line)] py-10 text-center text-sm text-[var(--muted)]" role="status" data-event-data-loading>{locale === "en" ? "Loading the event-window workspace…" : "正在加载事件窗口工作区…"}</p>
      ) : category === "macro_time_series" ? (
        <div className="mt-6 grid gap-6">
          {selectedSkillId === "monetary_policy_identification" ? <><PublishedMonetaryShocks /><details><summary>{locale==='en'?'Identification methods and technical evidence':'识别方法与技术证据'}</summary><EcbIdentificationStatus/></details></> : null}
          {selectedSkillId === "local_projections" ? <LocalProjectionWorkbench initialCountry={route.countrySlug} /> : null}
          {selectedSkillId === "macro_driver_explorer" ? <MacroDriverWorkbench countries={countries} initialCountry={route.countrySlug} /> : null}
          {selectedSkillId === "reduced_form_var" ? <VarWorkbench countries={countries} initialCountry={route.countrySlug} /> : null}
        </div>
      ) : (
        <div className="divide-y divide-[var(--line)] border-y border-[var(--line)] mt-6">{skills.map((skill) => <article key={skill.skill_id} className="grid gap-3 py-5 md:grid-cols-[220px_1fr_auto] md:items-start"><div><p className="editorial-kicker">{skill.calculation_mode.replaceAll("_", " ")}</p><h2 className="mt-2 text-xl font-semibold">{skill.name}</h2></div><p className="text-sm leading-7 text-[var(--muted)]">{skill.description}</p><span className="text-xs font-semibold text-[var(--warning)]">{statusLabels[skill.calculation_mode]}</span><details className="advanced-disclosure md:col-span-3"><summary>登记的需求与诊断</summary><p className="mt-3 text-xs text-[var(--muted)]">Required: {skill.required_data.join(" / ")}</p><p className="mt-2 text-xs text-[var(--muted)]">Diagnostics: {skill.diagnostics.join(" / ")}</p></details></article>)}</div>
      )}
    </section>
  )}</LocalizedContent>;
}
