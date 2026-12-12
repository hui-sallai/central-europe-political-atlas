"use client";
import { atlasItemTarget, externalSourceLink, EXTERNAL_SOURCE_REL } from "@/lib/safeNavigation";
import { useState } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { localeNumber, localizedRoute } from "@/i18n/config";
import { notebookMessages } from "@/content/notebookMessages";
import { notebookLimits, notebookTypes, parseNotebook, serializeNotebook, type EvidenceType, type NotebookItem } from "@/lib/researchNotebook";
import { notebookProjectMessages } from "@/lib/notebookProjectMessages";
import { NotebookProjectManager } from "./NotebookProjectManager";
import { useResearchNotebook } from "./ResearchNotebookProvider";
import { NotebookEvidenceBrief } from "./NotebookEvidenceBrief";

// Notebook rendering is offline. Only translate known stored country identifiers.
const regions = new Map(Object.entries({
  poland: "PL", hungary: "HU", czechia: "CZ", slovakia: "SK", germany: "DE",
  romania: "RO", slovenia: "SI", serbia: "RS", austria: "AT", croatia: "HR",
}));
function countryLabel(slug: string, names: Intl.DisplayNames) {
  const region = regions.get(slug);
  return region ? names.of(region) ?? slug : slug;
}

const comparisonLabels = new Map<string, [string,string]>([
  ["methodological_reference_not_a_result", ["仅记录分析方法，未保存估计结果", "Method reference only. No estimate was saved."]],
  ["setup_only_no_combined_dataset", ["仅保存设定，未合并数据", "Saved settings only. No datasets were combined."]],
  ["descriptive_window_not_an_identified_effect", ["窗口内的描述性比较，不能据此判断因果", "Descriptive window comparison. No causal effect was identified."]],
  ["descriptive_case_study_not_an_identified_effect", ["描述性案例，不能据此判断因果", "Descriptive case study. No causal effect was identified."]],
  ["descriptive_context_not_causal", ["仅作背景描述，不能据此判断因果", "Descriptive context only. No causal inference."]],
  ["election_specific_no_party_continuity", ["仅限当届选举，未认定跨届政党延续性", "Single election. Party continuity across elections is unverified."]],
  ["event_context_not_a_comparable_numeric_observation", ["事件背景，不参与数值比较", "Event context only. Excluded from numeric comparisons."]],
  ["verified_official_series_not_legal_continuity", ["官方序列已经核实，不能据此认定法律上的延续性", "Verified official series. Legal continuity is not established."]],
  ["same_indicator_definition_unit_calendar_month", ["限同一指标、定义、单位及自然月", "Same indicator, definition, unit and calendar month only."]],
  ["canonical_comparable", ["原始记录标明可比", "Comparable under the recorded definition."]],
  ["actual_common_eligible_observations", ["只比较各国均有合格观测的时期", "Only periods with eligible observations for all selected countries."]],
  ["side_by_side_no_harmonization", ["原口径并列展示，未统一定义", "Side by side under the original definitions."]],
  ["same_level_definition_unit_year", ["限同一地理层级、定义、单位和年份", "Same geographic level, definition, unit and year only."]],
  ["within_country_geography_only", ["限一国内的地区比较", "Regions within one country only."]],
  ["same_indicator_year_unit_per_pair", ["每对观测的指标、年份和单位一致", "Each pair shares the same indicator, year and unit."]],
  ["same_indicator_unit_different_reference_periods", ["指标和单位一致，参照时期不同", "Same indicator and unit, different reference periods."]],
  ["same_indicator_unit_per_pair", ["每对观测的指标和单位一致", "Same indicator and unit within each pair."]],
  ["registered_comparable_within_segments", ["只在同一统计口径区段内可比", "Comparable only within each defined segment."]],
  ["serbia_only_not_cross_country_comparable", ["仅用于塞尔维亚，不可跨国比较", "Serbia only. Not comparable across countries."]],
  ["not_cross_country_comparable", ["不可跨国比较", "Not comparable across countries."]],
  ["not_promoted_by_notebook", ["未确认可比性", "Comparability unconfirmed."]],
  ["separate_source_definitions_not_promoted", ["来源定义不同，未确认可比性", "Separate source definitions. Comparability unconfirmed."]],
]);

function EvidenceScope({ item }: { item: NotebookItem }) {
  const locale = useLocale(), en = locale === "en";
  const filter = item.metadata.filters;
  const names = new Intl.DisplayNames(locale, {type: "region"});
  const policy = item.layer === "policy_observation_window";
  const period = policy && item.periods.length > 1
    ? [item.periods[0], item.periods.at(-1)].join(" – ")
    : item.periods.join(" → ");
  const parts = [
    item.countries.map(id => countryLabel(id, names)).join(" / "), period,
    item.unit, "value" in item ? localeNumber(item.value, locale) : "",
  ].filter(Boolean);
  if (policy && typeof filter?.policy_pre === "number" && typeof filter.policy_post === "number") {
    parts.push(en ? `Months before / after: ${filter.policy_pre} / ${filter.policy_post}`
      : `节点前 ${filter.policy_pre} 个月、后 ${filter.policy_post} 个月`);
  }
  if (item.type === "workspace" && item.canonical_ids.includes("panel_econometrics")) {
    parts.push(filter?.panel_run === "1" ? (en ? "Re-estimates on opening" : "打开后重新估计")
      : (en ? "Saved settings" : "已保存设定"));
  }
  return parts.length ? <p className="mt-3 text-sm tabular-nums" data-evidence-scope>{parts.join(" · ")}</p> : null;
}
const groups: { label: "dataGroup" | "eventGroup" | "regionGroup" | "methodGroup" | "workspaceGroup" | "sourceGroup"; types: EvidenceType[] }[] = [
  { label: "dataGroup", types: ["observation", "series_view", "country_comparison"] }, { label: "eventGroup", types: ["event"] }, { label: "regionGroup", types: ["regional_view", "map_view"] }, { label: "methodGroup", types: ["method"] }, { label: "workspaceGroup", types: ["workspace"] }, { label: "sourceGroup", types: ["source"] },
];
function downloadText(text: string, filename: string) { const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
export function ResearchNotebookPage() {
  const { activeId } = useResearchNotebook();
  return <NotebookProjectPage key={activeId || "loading"} />;
}
function NotebookProjectPage() {
  const locale = useLocale(), m = notebookMessages[locale], pm = notebookProjectMessages[locale]; const { notebook, activeId, state, issue, busy, switching, error, raw, update, replace, clear, createProject } = useResearchNotebook();
  const [importMode, setImportMode] = useState("new");
  const [type, setType] = useState("all"), [country, setCountry] = useState("all"), [action, setAction] = useState<"idle" | "done" | "error">("idle");
  const disabled = state === "loading" || state === "corrupt" || switching;
  const importBlocked = busy || state === "loading" || state === "memory" || issue === "registry_corrupt";
  const noteCharacters = notebook ? notebook.user_notes.length + notebook.research_question.length + notebook.items.reduce((total,item) => total + item.note.length,0) : 0;
  const nearLimit = notebook && (notebook.items.length >= notebookLimits.items * .8 || noteCharacters >= notebookLimits.totalNotes * .8 || new TextEncoder().encode(JSON.stringify(notebook)).length >= notebookLimits.bytes * .8);
  const editItem = (id: string, patch: Partial<NotebookItem>) => update(n => ({ ...n, items: n.items.map(i => i.id === id ? { ...i, ...patch } : i) }));
  const move = (id: string, step: number) => update(n => { const items = [...n.items], i = items.findIndex(i => i.id === id), j = i + step; if (j >= 0 && j < items.length) [items[i],items[j]] = [items[j],items[i]]; return { ...n, items }; });
  async function importFile(file?: File) { if (!file) return; setAction("idle"); try {
    if (file.size > notebookLimits.bytes) throw Error("Too large"); const value = parseNotebook(await file.text());
    if (importBlocked) throw Error("Unsafe project transition");
    if (importMode === "replace" && !window.confirm(pm.confirmReplace)) return;
    const accepted = importMode === "new" ? await createProject(value.title, value) : await replace(value);
    if (!accepted) throw Error("Project import rejected");
  } catch { setAction("error"); } }
  async function exportFile() { if (!notebook) return; try { const [{ notebookExportFiles }, { buildZip }] = await Promise.all([import("@/lib/notebookExport"), import("@/lib/clientZip")]); const exportedAt = new Date().toISOString(); const files = notebookExportFiles({ ...notebook, locale }, exportedAt); const bytes = buildZip(files, exportedAt); const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" })); const a = document.createElement("a"); a.href = url; a.download = `research-notebook-${exportedAt.slice(0,10)}.zip`; a.click(); window.setTimeout(() => URL.revokeObjectURL(url),1000); setAction("done"); } catch { setAction("error"); } }
  const names = new Intl.DisplayNames(locale, {type: "region"});
  // Keep the original aggregate intact. Show each item's localized limitations beside it,
  // and any unattached warnings in their recorded language.
  const itemWarnings = new Set(notebook?.items.flatMap(item => item.warnings));
  const otherWarnings = notebook?.methodology_warnings.filter(warning => !itemWarnings.has(warning));
  const visible = notebook?.items.filter(i => (type === "all" || type === i.type) && (country === "all" || i.countries.includes(country))) ?? [];
  return <main className="mx-auto max-w-[1120px] px-6 py-12" data-notebook-page>
    <h1 className="text-3xl sm:text-4xl font-semibold">{m.title}</h1><p className="mt-4 text-sm leading-7">{m.privacy}</p><p className="mt-3 text-sm leading-7 text-[var(--muted)]">{m.boundary}</p>
    <p className="mt-4 rounded-xl border border-[var(--line)] p-3 text-sm" role="status">{m[state]}{error || action === "error" ? ` · ${m.error}` : action === "done" ? ` · ${m.done}` : ""}</p>
    <nav className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold" aria-label={locale === "en" ? "Notebook sections" : "研究笔记目录"} data-notebook-jump-nav>
      <a href="#notebook-evidence" className="rounded border border-[var(--accent)] px-3 py-1.5 text-[var(--accent)] hover:underline">{m.evidence} · {notebook?.items.length ?? 0}</a>
      <a href="#notebook-sources" className="rounded border border-[var(--line)] px-3 py-1.5 hover:text-[var(--accent)]">{m.sources} · {notebook?.sources.length ?? 0}</a>
      <a href="#notebook-export" className="rounded border border-[var(--line)] px-3 py-1.5 hover:text-[var(--accent)]">{m.export}</a>
    </nav>
    {raw !== null && (state === "corrupt" || issue === "registry_corrupt") ? <button className="mt-3 text-sm text-[var(--accent)]" onClick={() => downloadText(raw, "notebook-recovery.txt")}>{issue === "registry_corrupt" ? pm.recovery : m.recovery}</button> : null}
    <NotebookProjectManager />
    {nearLimit ? <p className="mt-3 text-sm text-[var(--accent)]" data-notebook-capacity aria-live="polite">{m.capacityWarning}</p> : null}
    <section className="mt-8" aria-labelledby="notebook-question"><h2 id="notebook-question" className="text-2xl font-semibold">{m.question}</h2>
      <label className="mt-4 block text-sm">{m.notebookTitle}<input id="notebook-title-input" className="field-control mt-2" maxLength={200} disabled={disabled} value={notebook?.title ?? ""} onChange={e => update(n => ({ ...n, title: e.target.value }))} /></label>
      <label className="mt-4 block text-sm">{m.question}<textarea className="field-control mt-2 min-h-24" maxLength={4000} disabled={disabled} value={notebook?.research_question ?? ""} onChange={e => update(n => ({ ...n, research_question: e.target.value }))} /></label>
    </section>
    <section className="mt-10" aria-labelledby="notebook-evidence"><h2 id="notebook-evidence" className="scroll-mt-28 text-2xl font-semibold">{m.evidence} · {notebook?.items.length ?? 0}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-sm">{m.type}<select aria-label={m.type} className="field-control mt-2" value={type} onChange={e => setType(e.target.value)}><option value="all">{m.all}</option>{notebookTypes.map(t => <option key={t} value={t}>{m[t]}</option>)}</select></label><label className="text-sm">{m.country}<select aria-label={m.country} className="field-control mt-2" value={country} onChange={e => setCountry(e.target.value)}><option value="all">{m.all}</option>{notebook?.selected_countries.map(c => <option key={c} value={c}>{countryLabel(c,names)}</option>)}</select></label></div>
      {!visible.length ? <p className="mt-6 text-sm">{m.empty}</p> : null}
      {groups.map(group => { const items = visible.filter(i => group.types.includes(i.type)); return items.length ? <div key={group.label} className="mt-6"><h3 className="text-xl font-semibold">{m[group.label]}</h3>{items.map(item => {
        const original = !item.labels?.[locale]; const label = item.labels?.[locale] ?? item.title;
        return <article key={item.id} className="card mt-4 p-5" data-notebook-item={item.type}>
          <p className="text-xs text-[var(--muted)]">{m.atlas} · {m[item.type]}</p><h4 className="mt-2 text-lg font-semibold"><span {...(original && /[\u3400-\u9fff]/.test(label) ? { lang: "zh-CN", "data-original-language": "zh-CN" } : {})}>{label}</span></h4>{original ? <p className="mt-1 text-xs text-[var(--muted)]">{m.native}</p> : null}
          <EvidenceScope item={item} />
          <p className="mt-2 text-xs">{m.collected}: {item.collected_at} · {item.platform_version.match(/^v?\d+(?:\.\d+)+\b/)?.[0] ?? item.platform_version}</p>
          <p data-comparability className="mt-2 text-sm">{m.comparable} · {comparisonLabels.get(item.comparability ?? "")?.[locale === "en" ? 1 : 0] ?? item.comparability ?? "—"}</p>
          {item.metadata.state && item.metadata.state !== "active" ? <p className="mt-2 font-semibold text-sm">{m.inactive} · {item.metadata.state}</p> : null}
          <ul className="mt-3 space-y-1 text-sm text-[var(--muted)]">{(item.warning_labels?.[locale] ?? item.warnings).map((w,i) => <li key={i}><span {...(/[\u3400-\u9fff]/.test(w) ? { lang: "zh-CN", "data-original-language": "zh-CN" } : {})}>{w}</span></li>)}</ul>
          <details className="mt-3"><summary className="text-sm cursor-pointer">{m.atlas}</summary><pre className="mt-2 max-w-full whitespace-pre-wrap break-all text-xs">{JSON.stringify({ ids: item.canonical_ids, layer: item.layer, platform_version: item.platform_version, comparability: item.comparability, sources: item.source_ids, ...item.metadata },null,2)}</pre></details>
          {(() => { const target = atlasItemTarget(item.url); return target ? <a href={localizedRoute(target.pathname, locale) + target.search + target.hash} className="mt-3 inline-block text-sm font-semibold text-[var(--accent)]">{m.open}</a> : null; })()}
          <div className="mt-4 border-t border-[var(--line)] pt-3"><label className="block text-sm">{m.itemNote}<textarea className="field-control mt-2" data-user-note maxLength={notebookLimits.note} disabled={disabled} value={item.note} onChange={e => editItem(item.id,{ note: e.target.value })} /></label></div>
          <div className="mt-3 flex flex-wrap gap-3 text-xs"><button disabled={disabled || notebook?.items[0]?.id === item.id} onClick={() => move(item.id,-1)}>{m.up}</button><button disabled={disabled || notebook?.items.at(-1)?.id === item.id} onClick={() => move(item.id,1)}>{m.down}</button><button disabled={disabled} onClick={() => update(n => ({ ...n, items: n.items.filter(i => i.id !== item.id) }))}>{m.remove}</button></div>
        </article>;
      })}</div> : null; })}
    </section>
    <section className="mt-10" aria-labelledby="notebook-sources"><h2 id="notebook-sources" className="scroll-mt-28 text-2xl font-semibold">{m.sources}</h2><ul className="mt-4 space-y-4 text-sm break-words">{notebook?.sources.map(s => <li key={s.id}>{(() => { const link = externalSourceLink(s.url); const label = <span {...(/[\u3400-\u9fff]/.test(s.dataset+s.institution) ? { lang: "zh-CN", "data-original-language": "zh-CN" } : {})}>{s.institution} · {s.dataset}</span>; return link ? <><a href={link.href} rel={EXTERNAL_SOURCE_REL} className="text-[var(--accent)]">{label}</a> <span className="text-xs text-[var(--muted)]" data-source-host>({link.host})</span></> : label; })()}<p className="text-xs mt-1">{s.code} · {s.layer} · {s.original_unit} / {s.normalized_unit} · {s.retrieved_at} · {s.updated_at}</p></li>)}</ul></section>
    <section className="mt-10" aria-labelledby="notebook-methods"><h2 id="notebook-methods" className="text-2xl font-semibold">{m.methods}</h2><p className="mt-3 text-sm">{m.boundary}</p>{itemWarnings.size > 0 && <p className="mt-2 text-sm">{locale === "en" ? "Item-specific limitations appear with the evidence. Clear filters to see all items." : "各条证据旁列出相应的使用限制，清除筛选可查看全部条目。"}</p>}
      <ul className="mt-3 space-y-2 text-sm">{otherWarnings?.map((w,i) => <li key={i}><span {...(/[\u3400-\u9fff]/.test(w) ? { lang: "zh-CN", "data-original-language": "zh-CN" } : {})}>{w}</span></li>)}</ul></section>
    <section className="mt-10" aria-labelledby="notebook-notes"><h2 id="notebook-notes" className="text-2xl font-semibold">{m.notes}</h2><label className="mt-3 block text-sm">{m.itemNote}<textarea className="field-control mt-2 min-h-32" disabled={disabled} maxLength={10000} value={notebook?.user_notes ?? ""} onChange={e => update(n => ({ ...n, user_notes: e.target.value }))} /></label></section>
    <section className="mt-10" aria-labelledby="notebook-export"><h2 id="notebook-export" className="scroll-mt-28 text-2xl font-semibold">{m.export}</h2><p className="mt-3 text-xs leading-6 text-[var(--muted)]">{m.limits}</p><div className="mt-4 flex flex-wrap items-center gap-4"><button type="button" className="rounded border border-[var(--accent)] px-4 py-2 text-sm text-[var(--accent)]" disabled={disabled || !notebook} onClick={() => void exportFile()}>{m.exportButton}</button><button type="button" className="rounded border border-[var(--line)] px-4 py-2 text-sm" disabled={disabled || !notebook} onClick={() => { try { downloadText(serializeNotebook(notebook!), `research-notebook-${new Date().toISOString().slice(0,10)}.json`); setAction("done"); } catch { setAction("error"); } }}>{pm.backup}</button><label className="text-sm">{pm.importMode}<select aria-label={pm.importMode} className="field-control mt-2" disabled={importBlocked} value={importMode} onChange={e => setImportMode(e.target.value)}><option value="new">{pm.newImport}</option><option value="replace">{pm.replaceImport}</option></select></label><label className="text-sm">{m.import}<input type="file" disabled={importBlocked} accept=".json,application/json" className="mt-2 block max-w-full text-xs" onChange={e => { void importFile(e.target.files?.[0]); e.target.value = ""; }} /></label><button type="button" className="text-sm text-[var(--accent)]" disabled={busy || state === "memory" || state === "loading" || issue === "registry_corrupt"} onClick={() => { if (window.confirm(m.confirmClear)) void clear(); }}>{m.clear}</button></div></section>
    {notebook && notebook.items.length > 0 ? <NotebookEvidenceBrief key={activeId} projectId={activeId} notebook={notebook} locale={locale} disabled={disabled} /> : null}
  </main>;
}
