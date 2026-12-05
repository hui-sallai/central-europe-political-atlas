"use client";

import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { localeNumber } from "@/i18n/config";
import { chamberSeats, seatMeasureScope, voteDenominator, type PoliticalElectionView } from "@/lib/politicalExplorer";
import { partySystemIndices, type PartySystemIndices as Indices } from "@/lib/partySystemIndices";

/** Indices from the election's default ballot; seat indices only where every chamber seat is attributed to a list. */
export function electionPartySystem(election: PoliticalElectionView) {
  const scope = seatMeasureScope(election);
  const validVotes = !election.national || election.national.activeVote.denominator === "valid_votes" ? voteDenominator(election) : null;
  return partySystemIndices(
    election.results.map((result) => ({ votes: result.secondVotes, seats: scope === "whole_chamber" ? chamberSeats(result, election) : null })),
    validVotes,
    scope === "whole_chamber" ? election.totalSeats : null,
  );
}

export type PartySystemRow = { id: string; label: ReactNode; scope?: ReactNode; indices: Indices };

/** The fragmentation and disproportionality table shared by both election explorers. */
export function PartySystemTable({ rows, selected, locale, label, scrollLabel, rowKey = "data-party-system-row" }: { rows: PartySystemRow[]; selected?: string; locale: Locale; label: ReactNode; scrollLabel: string; rowKey?: string }) {
  const en = locale === "en";
  const scoped = rows.some((row) => row.scope);
  const decimal = (value: number | null) => localeNumber(value, locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const percent = (value: number | null) => value === null ? "—" : `${localeNumber(value, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  return (
    <div className="mt-4 overflow-x-auto" role="region" tabIndex={0} aria-label={scrollLabel}>
      <table className={`w-full ${scoped ? "min-w-[760px]" : "min-w-[640px]"} text-left text-sm`}>
        <thead><tr>
          <th scope="col" className={scoped ? "py-2 pr-4" : "py-2"}>{label}</th>
          {scoped ? <th scope="col" className="py-2 pr-4">{en ? "Scope" : "计算范围"}</th> : null}
          <th scope="col" className="py-2 text-right">{en ? "Effective parties (votes)" : "有效政党数（得票）"}</th>
          <th scope="col" className="py-2 text-right">{en ? "Effective parties (seats)" : "有效政党数（席位）"}</th>
          <th scope="col" className="py-2 text-right">{en ? "Gallagher index" : "Gallagher 指数"}</th>
          <th scope="col" className="py-2 text-right">{en ? "Votes for lists without seats" : "未获席位名单得票"}</th>
        </tr></thead>
        <tbody>{rows.map(({ id, label: rowLabel, scope, indices }) => (
          <tr key={id} className={`border-t border-[var(--line)] ${id === selected ? "bg-[var(--surface)]" : ""}`} aria-current={id === selected ? "true" : undefined} {...{ [rowKey]: id }}>
            <th scope="row" className={scoped ? "py-2 pr-4 font-normal" : "py-2 font-normal"}>{rowLabel}</th>
            {scoped ? <td className="py-2 pr-4 text-[var(--muted)]">{scope}</td> : null}
            <td className="metric-number py-2 text-right">{decimal(indices.enpVotes)}</td>
            <td className="metric-number py-2 text-right">{decimal(indices.enpSeats)}</td>
            <td className="metric-number py-2 text-right">{decimal(indices.gallagher)}</td>
            <td className="metric-number py-2 text-right">{percent(indices.votesWithoutSeats)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function PartySystemMethods({ locale, children }: { locale: Locale; children?: ReactNode }) {
  const en = locale === "en";
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-semibold">{en ? "How these are calculated" : "计算方法"}</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--muted)]">
        <li>{en ? "Effective number of parties (Laakso–Taagepera): 1 / Σ share², over every list on the ballot." : "有效政党数（Laakso–Taagepera）：1 / Σ 份额²，计入选票上的全部名单。"}</li>
        <li>{en ? "Gallagher index: √(½ Σ (vote % − seat %)²), in percentage points; 0 means seats mirror votes." : "Gallagher 指数：√(½ Σ (得票% − 席位%)²)，单位为百分点；0 表示席位完全对应得票。"}</li>
        <li>{en ? "Each list is counted as recorded; coalitions are one list. A dash means the list votes do not cover the valid votes or not every seat is attributed to a list." : "每个名单按记录计算，联盟算作一个名单。“—”表示名单得票未覆盖全部有效票，或并非每个席位都归属到名单。"}</li>
        {children}
      </ul>
    </details>
  );
}

export function PartySystemIndices({ elections, selected, locale }: { elections: PoliticalElectionView[]; selected?: string; locale: Locale }) {
  const en = locale === "en";
  const rows = elections.map((election) => ({ id: election.electionId, label: election.year, indices: electionPartySystem(election) }));
  if (!rows.some(({ indices }) => indices.enpVotes !== null || indices.enpSeats !== null)) return null;
  return (
    <section className="card p-5" aria-labelledby="party-system-title" data-party-system>
      <h2 id="party-system-title" className="text-xl font-semibold">{en ? "Party-system indices" : "政党体系指标"}</h2>
      <p className="mt-2 text-sm text-[var(--muted)]">{en ? "Fragmentation and disproportionality of each election, computed from the official list votes and seats." : "按官方名单得票与席位计算的每届碎片化与比例偏差。"}</p>
      <PartySystemTable rows={rows} selected={selected} locale={locale} label={en ? "Election" : "选举"} scrollLabel={en ? "Party-system indices (scrollable)" : "政党体系指标（可横向滚动）"} />
      <PartySystemMethods locale={locale} />
    </section>
  );
}
