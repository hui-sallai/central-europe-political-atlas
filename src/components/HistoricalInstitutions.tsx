"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { getCountry } from "@/lib/data";
import { comparisonOn, derived, electionHistoryHref, timelineEntry, timelineHref } from "@/lib/institutionalDevelopment";
import { institutionalCountry, text } from "@/lib/institutionalRegistry";
import type { ElectionDirectoryCountry } from "@/lib/politicalElectionDirectory.server";
import { RegistryDate } from "./ElectionDirectoryDetails";
import { ScrollableTableRegion } from "./ScrollableTableRegion";

type Snapshot = (typeof derived.comparison)[number]["countries"][string];
type Cell = Snapshot["dimensions"][string];
type Scope = {slug: string; locale: Locale};
const anchor = "institution-history-comparison";
const dates = derived.comparison_dates;

const states = {
  in_force: ["In force", "已生效"],
  attested_in_force: ["In the official text by", "官方文本最迟于此日已有记载"],
  in_force_not_yet_applied: ["In force, not yet applied", "已生效，尚未首次适用"],
  adopted_entry_date_unknown: ["Adopted or promulgated, entry date unknown", "已通过或公布，生效日未明"],
  unknown_before_attestation: ["Applicability unknown before official attestation", "官方文本佐证前的适用情况未明"],
};

function DatedChanges({slug,locale,cell}: Scope & {cell: Cell}) {
  const en = locale === "en";
  if (cell.coverage === "no_record") return <span className="text-[var(--muted)]">{en ? "No dated change recorded" : "未收录有日期的变更"}</span>;

  function change(id: string, state: keyof typeof states) {
    const record = timelineEntry(slug,id);
    return <p key={id} className="mb-2">
      <span className="inline-block rounded border border-[var(--line)] px-1 text-xs" data-institution-state={state}>
        {states[state][en ? 0 : 1]}{record?.attested_from && " " + record.attested_from}
      </span>
      <a className="block underline" href={timelineHref(locale,slug,id)}>{text(record?.title,en)}</a>
    </p>;
  }

  const latest = cell.latest_in_force;
  const earlier = [...cell.in_force,...cell.attested_in_force].filter(id => id !== latest);
  const active = (id: string) => change(id,cell.attested_in_force.includes(id) ? "attested_in_force" : "in_force");
  return <>
    {latest && active(latest)}
    {earlier.length > 0 && <details className="mb-2">
      <summary className="cursor-pointer">{en ? "Other changes in force" : "其他有效变更"} ({earlier.length})</summary>
      {earlier.map(active)}
    </details>}
    {cell.in_force_not_yet_applied.map(id => change(id,"in_force_not_yet_applied"))}
    {cell.adopted_entry_date_unknown.map(id => change(id,"adopted_entry_date_unknown"))}
    {cell.unknown_before_attestation.map(id => change(id,"unknown_before_attestation"))}
  </>;
}

function Constitution({slug,locale,constitution}: Scope & {constitution: Snapshot["constitution_in_force"]}) {
  const en = locale === "en";
  if (!constitution) return en ? "No constitution identified for this date" : "该日期的宪法尚无对应记录";
  const registry = institutionalCountry(slug)!;
  const instrument = [registry.constitution,...(registry.previous_constitutions ?? [])].find(c => c.id === constitution.id);
  return <>
    {text(instrument?.name,en)}
    {constitution.basis === "previous_constitution_start_not_recorded" && <small className="block">{en ?
      "Previous constitution · start date unrecorded" : "前一部宪法 · 起始日未记录"}</small>}
    {constitution.basis === "adopted_in_force_date_unknown" && <small className="block">{en ?
      "Adopted · entry date unknown" : "已通过 · 生效日未明"}</small>}
  </>;
}

function LastElection({slug,locale,election,political}: Scope & {
  election: Snapshot["last_admitted_election"]; political: ElectionDirectoryCountry[];
}) {
  const en = locale === "en";
  if (!election) return en ? "No admitted election by this date" : "截至该日暂无准入选举记录";
  const entry = political.find(c => c.slug === slug)?.history.find(e => e.id === election.election_id);
  return <a className="underline" href={electionHistoryHref(locale,slug,election.election_id)}>
    {entry?.chamber && entry.chamber + " · "}
    <RegistryDate date={election.date} awaitingConfirmation={entry?.dateNeedsCheck} en={en}/>
    <small className="block">{election.electoral_system_id}</small>
  </a>;
}

export function HistoricalInstitutions({countries,locale,political}: {
  countries: string[]; locale: Locale; political: ElectionDirectoryCountry[];
}) {
  const en = locale === "en";
  const details = useRef<HTMLDetailsElement>(null);
  const [linked,setLinked] = useState(false);
  const [date,setDate] = useState(dates[dates.length - 1]);
  useEffect(() => {
    function restore() {
      const requested = new URLSearchParams(location.search).get("institution_date");
      setDate(requested ?? dates[dates.length - 1]);
      const explicit = requested !== null || location.hash === "#" + anchor;
      setLinked(explicit);
      if (details.current && explicit) details.current.open = true;
    }
    restore();
    window.addEventListener("popstate",restore);
    window.addEventListener("hashchange",restore);
    return () => {
      window.removeEventListener("popstate",restore);
      window.removeEventListener("hashchange",restore);
    };
  },[]);
  function choose(next: string) {
    const url = new URL(location.href);
    url.searchParams.set("institution_date",next);
    url.hash = anchor;
    history.pushState(null,"",url);
    setLinked(true);
    setDate(next);
  }
  if (!countries.length && !linked) return null;
  const snapshot = comparisonOn(date);
  const title = en ? "Historical institutional comparison" : "历史制度比较";
  const rowLabel = "sticky left-0 p-2 font-semibold";
  return <details id={anchor} ref={details} open={linked || undefined} className="my-4 min-w-0 scroll-mt-28 border-y border-[var(--line)] py-3">
    <summary className="cursor-pointer text-lg font-semibold">{title}</summary>
    <label className="mt-3 block max-w-xs">{en ? "Reference date" : "参考日期"}
      <select className="field-control mt-1 block w-full" value={date} onChange={e => choose(e.currentTarget.value)}>
        {!snapshot && <option disabled value={date}>{date}</option>}
        {dates.map(d => <option key={d} value={d}>{d}</option>)}
      </select>
    </label>
    {!snapshot && <p role="alert">{en ? "Choose one of the nine documented reference dates." : "请选择九个已有记录的参考日期之一。"}</p>}
    {countries.length === 0 && <p className="mt-2">{en ? "Select countries above to see their historical records." : "请在上方选择国家以查看历史记录。"}</p>}
    {snapshot && countries.length > 0 && <>
      <p className="mt-3 max-w-4xl text-sm">{en ?
        "Each dimension shows the latest documented change in force first. Gaps reflect limited dated evidence. A rule may have applied before its earliest attestation. Open a change for its provisions, dates and official sources." :
        "各维度优先显示当时有效且有据可查的最近变更。空缺表示有日期的证据有限。规则可能早于最早佐证日适用。点击变更可查看法条、日期与官方来源。"}</p>
      <ScrollableTableRegion label={title + " · " + date}>
        <table className="w-full table-fixed text-left text-sm" style={{minWidth:(8 + 11*countries.length) + "rem",overflowWrap:"anywhere"}}>
          <caption className="sr-only">{title} · {date}</caption>
          <thead><tr>
            <th scope="col" className="left-0 w-32 p-2 md:w-48" style={{zIndex:2}}>{date}</th>
            {countries.map(slug => {
              const country = getCountry(slug)!;
              return <th scope="col" className="p-2" key={slug}><a className="underline" href={timelineHref(locale,slug)}>
                {en ? country.nameEn : country.nameZh} · {en ? "Timeline" : "时间线"}
              </a></th>;
            })}
          </tr></thead>
          <tbody className="align-top [&_th]:bg-[var(--surface)] [&_td]:p-2 [&_tr]:border-b [&_tr]:border-[var(--line)]">
            <tr><th scope="row" className={rowLabel}>{en ? "Governing constitution" : "适用宪法"}</th>
              {countries.map(slug => <td key={slug}><Constitution slug={slug} locale={locale} constitution={snapshot.countries[slug].constitution_in_force}/></td>)}
            </tr>
            <tr><th scope="row" className={rowLabel}>{en ? "Last admitted election and rule applied" : "最近准入选举及当届适用规则"}</th>
              {countries.map(slug => <td key={slug}><LastElection slug={slug} locale={locale} election={snapshot.countries[slug].last_admitted_election} political={political}/></td>)}
            </tr>
            {Object.entries(derived.dimensions).map(([key,label]) => <tr key={key} data-institution-dimension={key}>
              <th scope="row" className={rowLabel}>{text(label,en)}</th>
              {countries.map(slug => <td key={slug} data-institution-country={slug}>
                <DatedChanges slug={slug} locale={locale} cell={snapshot.countries[slug].dimensions[key]}/>
              </td>)}
            </tr>)}
          </tbody>
        </table>
      </ScrollableTableRegion>
    </>}
  </details>;
}
