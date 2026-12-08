"use client";

import Link from "next/link";
import {useEffect, useState} from "react";
import {localizedRoute, type Locale} from "@/i18n/config";
import {loadElectionHistoryIndex, type ArchiveElection, type ElectionHistoryIndex} from "@/lib/electionHistoryComparison";
import type {ElectionDirectoryCountry} from "@/lib/politicalElectionDirectory.server";
import {electionHref} from "./ElectionDirectoryDetails";

function update(fields: Record<string, string>) {
  const url = new URL(location.href);
  if ("scope" in fields) {
    url.searchParams.delete("vote_type");
    url.searchParams.delete("ballot");
  }
  if ("peer_scope" in fields) {
    url.searchParams.delete("compare_vote_type");
    url.searchParams.delete("compare_ballot");
  }
  for (const [key, value] of Object.entries(fields)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  history.replaceState(history.state, "", url);
  window.dispatchEvent(new Event("electionmethodselection"));
}

const chamberKey = (e: ArchiveElection) => e.history.chamberId ?? e.chamber;

function ballotFor(election: ArchiveElection, chosen: string | null, preferred?: string) {
  const defaultId = election.ballots.find(b => b.id === preferred)?.id ?? election.history.primaryBallot;
  return election.ballots.find(b => b.id === (chosen ?? defaultId));
}

function ballotLabel(ballot: ArchiveElection["ballots"][number], locale: Locale) {
  const scope = ballot.label[locale], vote = ballot.voteLabel[locale];
  return scope === vote ? vote : scope + " · " + vote;
}

function BallotField({election, value, label, locale, onChange}: {
  election: ArchiveElection; value?: string; label: string; locale: Locale; onChange: (id:string) => void;
}) {
  if (election.ballots.length === 1 && value === election.ballots[0].id) return <p className="self-end text-sm">{label} · {ballotLabel(election.ballots[0], locale)}</p>;
  return <label>{label}<select className="field-control mt-1 block w-full" value={value ?? ""} onChange={e => onChange(e.target.value)}>
    <option value="">{locale === "en" ? "Choose a ballot" : "选择选票"}</option>
    {election.ballots.map(b => <option key={b.id} value={b.id}>{ballotLabel(b, locale)}</option>)}
  </select></label>;
}

export function ElectionComparisonEntry({countries, locale, params}: {
  countries: ElectionDirectoryCountry[]; locale: Locale; params: URLSearchParams;
}) {
  const en = locale === "en";
  const country = countries.find(c => c.slug === params.get("country"));
  const [index, setIndex] = useState<ElectionHistoryIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!country || index) return;
    let active = true;
    loadElectionHistoryIndex().then(value => { if (active) setIndex(value); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [country, index, attempt]);

  const records = country && index ? (index[country.slug] ?? []).toSorted((a,b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)) : [];
  const selectedElection = records.find(e => e.id === params.get("election"));
  const chambers = new Map(records.map(e => [chamberKey(e), e.chamber]));
  const latest = records.at(-1);
  const chamber = params.get("chamber") ?? (selectedElection ? chamberKey(selectedElection) : latest ? chamberKey(latest) : "");
  const chamberRecords = records.filter(e => chamberKey(e) === chamber);
  const a = params.has("election") ? chamberRecords.find(e => e.id === params.get("election")) : chamberRecords.at(-2) ?? chamberRecords.at(-1);
  const peers = a ? chamberRecords.filter(e => e.id !== a.id) : [];
  const b = params.has("compare") ? peers.find(e => e.id === params.get("compare")) : peers.at(-1);
  const ballotA = a && ballotFor(a, params.get("scope") ?? params.get("vote_type") ?? params.get("ballot"));
  const ballotB = b && ballotFor(b, params.get("peer_scope") ?? params.get("compare_vote_type") ?? params.get("compare_ballot"), ballotA?.id);
  const fixedScope = a?.ballots.length === 1 && b?.ballots.length === 1 && ballotA && ballotB && ballotA.id === ballotB.id && ballotA.voteType === ballotB.voteType;
  const germanPair = country?.slug === "germany" && ballotA && ballotB;
  const differentGermanVotes = germanPair && ballotA.id !== ballotB.id;
  let href = "";
  if (country && a && b && ballotA && ballotB && !differentGermanVotes) {
    const query = new URLSearchParams({election: a.id});
    const national = ballotA.geographyKey === "vote_type";
    const verifiedGermanShares = germanPair && ballotA.id === "second_vote" && ballotB.id === "second_vote";
    if (national) {
      query.set("compare", b.id);
      if (verifiedGermanShares) {
        query.set("question", "elections");
        query.set("comparison_mode", "verified");
      } else if (germanPair) query.set("comparison_mode", "labels");
      if (a.ballots.length > 1) query.set("vote_type", ballotA.id);
      if (b.ballots.length > 1) query.set("compare_vote_type", ballotB.id);
    } else {
      query.set("ballot", ballotA.id);
      query.set("compare_country", country.slug);
      query.set("compare_election", b.id);
      query.set("compare_ballot", ballotB.id);
    }
    href = electionHref(country.slug, locale) + "?" + query + (verifiedGermanShares ? "#elections-question" : national ? "#politics-compare-title" : "#election-ballot-comparison");
  }
  let singleHref = "";
  if (country && a && !peers.length && ballotA) {
    const query = new URLSearchParams({election:a.id});
    if (ballotA.geographyKey !== "vote_type") query.set("ballot", ballotA.id);
    else if (a.ballots.length > 1) query.set("vote_type", ballotA.id);
    singleHref = electionHref(country.slug, locale) + "?" + query;
  }
  const option = (e:ArchiveElection) => <option key={e.id} value={e.id}>{e.date} · {e.chamber}</option>;
  return <section data-election-comparison-entry className="max-w-4xl">
    <Link className="text-sm text-[var(--accent)]" href={localizedRoute("/workspaces/",locale)}>← {en ? "Research" : "研究"}</Link>
    <h1 className="my-6 text-3xl font-semibold sm:text-4xl">{en ? "Parliamentary election results across electoral cycles" : "历届议会选举结果比较"}</h1>
    <div className="grid max-w-3xl gap-4 text-sm sm:grid-cols-2">
      <label className="sm:col-span-2">{en ? "Country" : "国家"}<select className="field-control mt-1 block w-full sm:max-w-80" value={country?.slug ?? ""} onChange={e => update({country:e.target.value, chamber:"", election:"", compare:"", scope:"", peer_scope:""})}>
        <option value="">{en ? "Choose a country" : "选择国家"}</option>
        {countries.map(c => <option key={c.slug} value={c.slug}>{c.name[locale]}</option>)}
      </select></label>
      {chambers.size > 1 && <label className="sm:col-span-2">{en ? "Chamber" : "议院"}<select className="field-control mt-1 block w-full sm:max-w-80" value={chambers.has(chamber) ? chamber : ""} onChange={e => update({ chamber:e.target.value, election:"", compare:"", scope:"", peer_scope:"" })}>
        {!chambers.has(chamber) && <option value="">{en ? "Choose a chamber" : "选择议院"}</option>}
        {Array.from(chambers, ([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>}
      {chamberRecords.length > 0 && <label>{en ? "Baseline election" : "基准届次"}<select className="field-control mt-1 block w-full" value={a?.id ?? ""} onChange={e=>update({election:e.target.value,compare:"",scope:"",peer_scope:""})}>{!a && <option value="">{en ? "Choose an election" : "选择届次"}</option>}{chamberRecords.map(option)}</select></label>}
      {peers.length > 0 && <label>{en ? "Comparison election" : "比较届次"}<select className="field-control mt-1 block w-full" value={b?.id ?? ""} onChange={e=>update({compare:e.target.value,peer_scope:""})}>{!b && <option value="">{en ? "Choose an election" : "选择届次"}</option>}{peers.map(option)}</select></label>}
      {fixedScope && <p className="sm:col-span-2">{en ? "Ballot" : "选票口径"} · {ballotLabel(ballotA, locale)}</p>}
      {a && !fixedScope && <><BallotField election={a} value={ballotA?.id} locale={locale} label={en ? "Baseline ballot" : "基准选票"} onChange={id=>update({scope:id,peer_scope:""})}/>
        {b && <BallotField election={b} value={ballotB?.id} locale={locale} label={en ? "Comparison ballot" : "比较选票"} onChange={id=>update({peer_scope:id})}/>}</>}
    </div>
    {differentGermanVotes && <p className="mt-4 text-sm" role="status">{en ? "Choose the same vote type for both elections to compare shares." : "请选择两届均收录的同一票种以比较得票率。"}</p>}
    {params.get("country") && !country && <p className="mt-4 text-sm" role="status">{en ? "Select a country from the published archive." : "请选择档案中已收录的国家。"}</p>}
    {country && !index && <div className="mt-4 text-sm" role="status">{failed ? <button onClick={()=>{setFailed(false);setAttempt(n=>n+1);}}>{en ? "Retry loading elections" : "重新加载选举"}</button> : (en ? "Loading elections…" : "正在加载选举…")}</div>}
    {country && index && (!a || (!b && peers.length > 0) || (a.ballots.length === 1 && !ballotA) || (b?.ballots.length === 1 && !ballotB)) && <p className="mt-4 text-sm" role="status">
      {en ? "This election or ballot is unavailable." : "所选届次或选票未收录。"}{" "}<button className="text-[var(--accent)]" onClick={() => update({chamber:"",election:"",compare:"",scope:"",peer_scope:""})}>{en ? "Reset selection" : "重新选择"}</button>
    </p>}
    {country && a && !peers.length && <p className="mt-4 text-sm">{en ? "Only one election for this chamber is available." : "该议院目前只收录一届选举。"}{" "}{singleHref && <Link className="text-[var(--accent)]" href={singleHref}>{en ? "View results" : "查看当届结果"}</Link>}</p>}
    {href && <Link className="cta-dark mt-5 inline-flex px-4 py-2" href={href}>{en ? "Compare results" : "比较结果"}</Link>}
  </section>;
}
