"use client";

import { useEffect, useRef } from "react";
import type { Locale } from "@/i18n/config";
import { countrySources, institutionalTimeline, text } from "@/lib/institutionalRegistry";
import {
  comparisonHref, derived, development, electionHistoryHref, type TimelineEntry,
} from "@/lib/institutionalDevelopment";

type Scope = { slug: string; locale: Locale };
type Scale = { start: number; end: number };

const firstStatus: Record<string, [string,string]> = {
  verified: ["Verified application", "已核实的实际实施"],
  statutory_start_date: ["Statutory start only", "仅核实法定起始日"],
  derived_from_admitted_elections: ["Derived from admitted elections", "依据已收录选举推定"],
  not_established: ["Application unverified", "实际实施未核实"],
  not_applicable: ["Not applicable", "不适用"],
};

function Change({entry,scale,slug,locale}: Scope & {entry:TimelineEntry; scale:Scale | null}) {
  const en = locale === "en";
  const record = development.records.find(r => r.record_id === entry.id);
  const change = entry.origin === "registry" ?
    institutionalTimeline(slug).find(c => "registry:" + c.change_id === entry.id) : undefined;
  const first = entry.first_implementation;
  const sources = change ? countrySources(slug,change.source_ids) :
    development.sources.filter(source => record?.source_ids.includes(source.source_id));
  const unread = en ? "Not read" : "未查读";
  const dates = [
    [en ? "Adoption" : "通过", entry.adopted],
    [en ? "Promulgation" : "公布", entry.promulgated],
    [en ? "Entry into force" : "生效", entry.entry_into_force],
    [en ? "First implementation" : "首次实施", first?.date],
  ];
  const effective = entry.entry_into_force;
  const until = entry.in_force_to_exclusive;
  const startLabel = effective ? (en ? "In force " : "生效于 ") + effective :
    entry.attested_from ? (en ? "In the official text by " : "最迟见于官方文本 ") + entry.attested_from :
    (en ? "Entry date unknown" : "生效日期未知");
  const status = entry.status === "verified" ? (en ? "Verified" : "已核实") : (en ? "Partially verified" : "部分核实");
  return <details id={"institution-" + entry.id} className="my-2 scroll-mt-28 border-l-2 border-[var(--line)] pl-3">
    <summary className="cursor-pointer">
      {text(entry.title,en)} · {startLabel}
      {until && <> · {en ? "until (exclusive) " : "至（不含）"}{until}</>}
      <span className="ml-1 inline-block rounded border border-[var(--line)] px-1 text-xs">{status}</span>
      {scale && effective && until && <span aria-hidden="true" className="relative mt-1 block h-1.5 bg-[var(--line)]">
        <span className="absolute h-full rounded bg-[var(--chart-accent)]" style={{
          left: (Date.parse(effective)-scale.start)/(scale.end-scale.start)*100 + "%",
          width: (Date.parse(until)-Date.parse(effective))/(scale.end-scale.start)*100 + "%",
        }}/>
      </span>}
    </summary>
    <div className="mt-2 space-y-2">
      <p>{text(record?.rule ?? change?.new,en)}</p>
      <dl className="grid gap-2 sm:grid-cols-2">
        {dates.map(([label,date],i) => <div key={label}>
          <dt className="text-xs text-[var(--muted)]">{label}</dt>
          <dd>{date ? <time dateTime={date}>{date}</time> : unread}
            {i === 3 && first && <> · {firstStatus[first.status][en ? 0 : 1]}</>}
          </dd>
        </div>)}
      </dl>
      {entry.attested_from && <p>{startLabel}. {en ? "The rule may have applied earlier." : "条文可能更早适用。"}</p>}
      {first?.event && <p>{text(first.event,en)}</p>}
      {first?.note && <p>{text(first.note,en)}</p>}
      {first?.election_id && <a className="block underline" href={electionHistoryHref(locale,slug,first.election_id)}>
        {en ? "First application at a parliamentary election" : "首次适用的议会选举"} · {first.date}
      </a>}
      {record && <>
        <p>{record.act} · {record.provisions}</p>
        {record.entry_into_force_basis && <p>{en ? "Date evidence" : "日期依据"} · <span lang="en">{record.entry_into_force_basis}</span></p>}
        {!en && entry.id === "pl-dev-president-popular-1990" && <p>
          {development.unresolved.find(item => item.unresolved_id === "pl-1990-amendment-date-discrepancy")?.reason.zh}
        </p>}
        {record.ended_by && <p>{en ? "Repeal or replacement" : "废止或替代"} · {record.ended_by.act}</p>}
        {record.note && <p>{text(record.note,en)}</p>}
      </>}
      {change && <>
        <p>{change.legal_basis}</p>
        {change.effective_note && <p>{text(change.effective_note,en)}</p>}
        {change.note && <p>{text(change.note,en)}</p>}
        <a className="block underline" href={"#" + encodeURIComponent(change.change_id)}>{en ? "Full registry record" : "完整制度登记记录"}</a>
      </>}
      <ul>{sources.map(s => <li key={s.source_id}>
        <a className="underline" href={s.url}>{s.publisher} · {s.title}</a> · {en ? "Accessed" : "查阅"} {s.retrieved_on}
      </li>)}</ul>
    </div>
  </details>;
}

export function InstitutionalTimeline({slug,locale}: Scope) {
  const root = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const reveal = () => {
      const id = location.hash.slice(1).replace(/%3a/ig,":");
      const target = document.getElementById(id);
      if (!(target instanceof HTMLDetailsElement) || !root.current?.contains(target)) return;
      root.current.open = true;
      target.open = true;
      target.querySelector("summary")?.focus({preventScroll:true});
      target.scrollIntoView({block:"start"});
    };
    reveal();
    window.addEventListener("hashchange",reveal);
    return () => window.removeEventListener("hashchange",reveal);
  },[slug]);
  const en = locale === "en";
  const entries = derived.timelines[slug] ?? [];
  const groups = Object.entries(development.dimensions).map(([id,name]) => ({
    id, label:text(name,en), rows:entries.filter(entry => entry.dimension === id),
  }));
  const dates = entries.flatMap(entry => entry.entry_into_force && entry.in_force_to_exclusive ?
    [entry.entry_into_force,entry.in_force_to_exclusive] : []).sort();
  const scale = dates.length ? {start:Date.parse(dates[0]),end:Date.parse(dates.at(-1)!)} : null;
  const gaps = development.unresolved.filter(item => item.country === slug ||
    (item.country === null && !derived.coverage[slug]?.unresolved.length));
  return <details id="institution-history" ref={root} className="scroll-mt-28 break-words">
    <summary className="cursor-pointer font-semibold">{en ? "Historical rules by institutional dimension" : "按制度维度查看历史规则"}</summary>
    <div className="mt-3 space-y-3">
      <a className="underline" href={comparisonHref(locale,slug)}>{en ? "Compare institutions at a historical date" : "按历史参考日比较各国制度"}</a>
      <p>{en ? "These are documented changes. A gap leaves the rule at the time unknown." : "以下按时间列出有据可查的变更。记录缺失时，当时适用的规则仍待核实。"}</p>
      {scale && <p>{en ? "Bars show periods with recorded start and end dates. Shared scale" : "条形仅表示生效和终止日期均有记录的时期。共同时间轴"} · {dates[0]} – {dates.at(-1)}</p>}
      {groups.map(({id,label,rows}) => <section key={id}>
        <h3 className="font-semibold">{label}</h3>
        {!rows.length && <p>{en ? "No dated change recorded." : "未记录有日期的变更。"}</p>}
        {rows.map(entry => <Change key={entry.id} entry={entry} slug={slug} locale={locale} scale={scale}/>)}
      </section>)}
      {gaps.length > 0 && <section>
        <h3 className="font-semibold">{en ? "Unresolved evidence" : "未解决的证据问题"}</h3>
        {gaps.map(item => <details className="my-2" key={item.unresolved_id}>
          <summary className="cursor-pointer">{text(item.question,en)}</summary>
          <p>{text(item.reason,en)}</p>
          {item.next_step && <p>{text(item.next_step,en)}</p>}
        </details>)}
      </section>}
    </div>
  </details>;
}
