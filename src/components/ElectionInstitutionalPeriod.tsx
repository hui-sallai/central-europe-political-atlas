"use client";
// Institutional period of one election, rendered from records built at build time for the page (electionInstitutions),
// so the explorer does not bundle the ten-country registry. Shared by the national and ballot election explorers.
import {useEffect, useRef, type ReactNode} from "react";
import Link from "next/link";
import type {Bilingual, InstitutionalAmendment} from "@/lib/institutionalRegistry";
import {institutionalLink, institutionalPeriod, type ElectionInstitutions} from "@/lib/electionInstitutionsData";

export function changeHref(slug:string,id:string,en:boolean) {
  return (en?"/en":"")+"/countries/"+slug+"/#"+encodeURIComponent(id);
}
export function amendmentName(amendment: InstitutionalAmendment, en: boolean) {
  return en ? amendment.act : amendment.act.replace(/^Act ([IVXLCDM]+) of (\d{4})$/, "$2 年第 $1 号法");
}
const text = (value: Bilingual | null | undefined, en: boolean) => (value ? (en ? value.en : value.zh) : null);

export function ElectionInstitutionalPeriod({id,en,data,children}:{id:string;en:boolean;data:ElectionInstitutions;children?:ReactNode}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    function reveal() {
      const panel = ref.current;
      if (!panel || location.hash !== "#institution-election") return;
      const requested = new URLSearchParams(location.search).get("election");
      if (requested && requested !== id) return;
      panel.open = true;
      panel.querySelector("summary")?.focus({preventScroll:true});
      panel.scrollIntoView({block:"start"});
    }
    reveal();
    window.addEventListener("hashchange",reveal);
    return ()=>window.removeEventListener("hashchange",reveal);
  },[id]);
  const election=institutionalLink(data,id);
  if (!election) return <p>{en?"Historical institutional linkage unavailable.":"尚未核实当届制度关联。"}</p>;
  const connection = data.connections.find(c=>c.election_id===id);
  const locale = en ? "en" : "zh-CN";
  const period=institutionalPeriod(data,election);
  const changes=data.changes;
  const amendments=changes.flatMap(change=>(change.amendments??[]).filter(a=>election.amendments_in_force?.includes(a.amendment_id)));
  const formerConstitution=data.formerConstitutions.find(c=>c.id===election.constitution_id);
  const groups = [
    {heading:en?"Changes recorded by election day":"截至选举日已记录的变更",ids:connection?.registry_changes_in_force ?? election.changes_in_force},
    {heading:en?"Repealed before this election":"当届选举前已废止",ids:election.repealed_before??[],showRepeal:true},
    {heading:en?"Subsequent changes":"选举之后的变更",ids:election.later_changes},
    {heading:en?"Effective date unverified":"生效日期未核实",ids:election.undated_changes}
  ];
  const researchGroups = connection ? [
    {heading:en?"Provisions in force":"已生效条款", ids:connection.research_in_force},
    {heading:en?"Attested in official text":"官方文本已载明的条款", ids:connection.research_attested_in_force},
    {heading:en?"Adopted · effective date unknown":"已通过 · 生效日期未知", ids:connection.research_adopted_entry_date_unknown},
    {heading:en?"In force · awaiting first application":"已生效 · 尚待首次适用", ids:connection.research_in_force_not_yet_applied},
  ] : [];
  return <details ref={ref} id="institution-election" className={children ? "editorial-panel scroll-mt-28 p-4" : "mt-2 scroll-mt-28"} data-election-period={id}>
    <summary>{children ? (en?"Seat allocation, districts and institutional history":"席位分配、选区及制度沿革") :
      (en?"Institutional period on election day":"选举日适用的制度时期")}</summary>
    {children}
    <p className="mt-2 font-semibold">{en?"Election reference date":"选举参考日"} · <time dateTime={election.date}>{election.date}</time></p>
    {period?<p>{period.from} {period.to_exclusive ? (en?"until (exclusive) ":"至（不含）")+period.to_exclusive : (en?"· no later boundary recorded":"· 未记录后续边界")}</p>:<p>{en?"No verified period covers this election date.":"尚无已核实的制度时期涵盖此选举日期。"}</p>}
    <p>{election.chamber_official_name} · {election.seats??"—"} {en?"seats":"席"}</p>
    {election.country==="czechia"
      ? <Link className="block underline" href={changeHref("czechia",election.electoral_system_id,en)}>{en?"Polling dates and the applicable statutory text":"投票日期及当届适用的法规文本"}</Link>
      : election.rule_basis && <p>{election.rule_basis}</p>}
    {groups.map(({heading,ids,showRepeal})=>{
      const items=changes.filter(c=>ids.includes(c.change_id));
      return items.length>0 && <div className="mt-2" key={heading}><strong>{heading}</strong>{items.map(c=><Link key={c.change_id} className="block underline" href={changeHref(election.country,c.change_id,en)}>{text(c.title,en)}{showRepeal && c.repealed_effective && <> · <time dateTime={c.repealed_effective}>{c.repealed_effective}</time></>}</Link>)}</div>;
    })}
    {amendments.length>0 && <div className="my-2" data-election-amendments>
      {formerConstitution && <p>{text(formerConstitution.name,en)}</p>}
      <strong>{en?"Amendments in force on polling day":"投票日已生效的修正法"}</strong>
      <ul>{amendments.map(a=><li key={a.amendment_id}><Link className="underline" href={changeHref(election.country,a.amendment_id,en)}>{amendmentName(a,en)} · <time dateTime={a.effective}>{a.effective}</time></Link></li>)}</ul>
    </div>}
    {researchGroups.some(g=>g.ids.length) ? researchGroups.map(({heading,ids}) => ids.length>0 && (
      <section key={heading} className="mt-3 text-sm">
        <strong>{heading}</strong>
        <ul className="space-y-2">{ids.map(key=>{
          const row = data.timeline.find(entry=>entry.id===key);
          if (!row) return null;
          return <li key={key} data-election-provision={key}>
            <Link className="underline" href={row.href[locale]}>{text(row.title,en)}</Link>
            {row.entry_into_force && <> · {en?"Entry into force":"生效"} {row.entry_into_force}</>}
            {row.attested_from && <> · {en?`In the official text by ${row.attested_from}. May have applied earlier.`:`截至 ${row.attested_from} 官方文本已载明，可能更早适用。`}</>}
            {connection?.first_application_of.includes(key) && <p className="font-semibold" data-first-application={key}>
              {en?"First application · derived from admitted elections":"首次适用 · 根据已收录选举推定"} · {connection.date}
            </p>}
          </li>;
        })}</ul>
      </section>
    )) : <p className="mt-2 text-sm">{en?"No additional dated provisions are linked to this election. The historical record is incomplete.":"未关联到本届选举的其他有日期条款。现有历史记录覆盖有限。"}</p>}
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
      <Link className="underline" href={data.hrefs.timeline[locale]}>{en?"Historical provisions and official sources":"历史条款与官方来源"}</Link>
      <Link className="underline" href={data.hrefs.comparison[locale]}>{en?"Compare institutions at a reference date":"按参考日比较制度"}</Link>
    </div>
    {election.country==="hungary" && <Link className="mt-2 mr-4 inline-block underline" href={changeHref("hungary","hungary-electoral-system-transition",en)}>{en?"Explore the 2010–2014 electoral reform":"查看 2010 至 2014 年的选制变迁"}</Link>}
    <Link className="mt-2 inline-block underline" href={changeHref(election.country,"history-"+election.country,en)}>{en?"Explore the institutional timeline":"查看制度沿革"}</Link>
  </details>;
}
