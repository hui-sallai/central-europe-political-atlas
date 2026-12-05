"use client";

import type { Locale } from "@/i18n/config";
import { ballotPartySystem, type BallotPartySystemScope } from "@/lib/ballotPartySystem";
import type { BallotElection } from "@/lib/politicalBallots";
import { PartySystemMethods, PartySystemTable } from "./PartySystemIndices";

const empty = { enpVotes: null, enpSeats: null, gallagher: null, votesWithoutSeats: null, seatLists: null };

function scopeText(scope: BallotPartySystemScope | undefined, en: boolean) {
  if (!scope) return en ? "No counted list ballot" : "无可计算的名单投票";
  if (scope.kind === "whole_chamber") return en ? `All ${scope.seats} seats` : `全部 ${scope.seats} 席`;
  const seats = scope.seats === scope.chamberSeats ? (en ? `all ${scope.seats} seats` : `全部 ${scope.seats} 席`) : (en ? `${scope.seats} of ${scope.chamberSeats} seats` : `${scope.chamberSeats} 席中的 ${scope.seats} 席`);
  return scope.kind === "list_tier"
    ? (en ? `List tier · ${seats}` : `名单层级 · ${seats}`)
    : (en ? `Mean of ${scope.constituencies} constituencies · ${seats}` : `${scope.constituencies} 个选区的平均值 · ${seats}`);
}

/** Party-system indices for one chamber's elections in the ballot explorers; every row states its scope. */
export function BallotPartySystemIndices({ elections, selected, locale }: { elections: BallotElection[]; selected: BallotElection; locale: Locale }) {
  const en = locale === "en";
  const results = elections.map((election) => ({ election, result: ballotPartySystem(election) }));
  if (!results.some(({ result }) => result && (result.indices.enpVotes !== null || result.indices.enpSeats !== null))) return null;
  const rows = results.map(({ election, result }) => ({ id: election.id, label: election.year, scope: scopeText(result?.scope, en), indices: result?.indices ?? empty }));
  const kinds = new Set(results.map(({ result }) => result?.scope.kind));
  const current = results.find(({ election }) => election.id === selected.id)?.result;
  const breakdown = current?.scope.kind === "constituency_mean" ? current.constituencies : [];
  return (
    <section className="editorial-panel p-4" aria-labelledby="ballot-party-system-title" data-party-system>
      <h2 id="ballot-party-system-title" className="text-xl font-semibold">{en ? "Party-system indices" : "政党体系指标"} · {selected.chamber}</h2>
      <p className="mt-2 text-sm text-[var(--muted)]">{en ? "Fragmentation and disproportionality of each election, computed from the official list votes and seats. The scope column says which seats each row covers." : "按官方名单得票与席位计算的每届碎片化与比例偏差。“计算范围”一栏说明每行涵盖哪些席位。"}</p>
      <PartySystemTable rows={rows} selected={selected.id} locale={locale} label={en ? "Election" : "选举"} scrollLabel={en ? "Party-system indices (scrollable)" : "政党体系指标（可横向滚动）"} />
      {breakdown.length ? (
        <details className="mt-3 text-sm" data-party-system-constituencies>
          <summary className="cursor-pointer font-semibold">{en ? `By constituency, ${selected.year}` : `${selected.year} 年各选区数值`}</summary>
          <PartySystemTable rows={breakdown.map((item) => ({ id: item.geography, label: item.label[locale], indices: item.indices }))} locale={locale} label={en ? "Constituency" : "选区"} scrollLabel={en ? "Indices by constituency (scrollable)" : "各选区指标（可横向滚动）"} rowKey="data-party-system-constituency" />
        </details>
      ) : null}
      <PartySystemMethods locale={locale}>
        {kinds.has("list_tier") ? <li>{en ? "List tier: part of the chamber is elected on separate ballots (single-member, abroad, minority or national-community seats). Only the national list ballot and the seats it allocates are counted." : "名单层级：议院部分席位由其他选票产生（单一议席、境外、少数民族或民族共同体席位）。只计算全国名单投票及其分配的席位。"}</li> : null}
        {kinds.has("constituency_mean") ? <li>{en ? "Mean of constituencies: lists stand separately in each constituency, and coalition line-ups differ between them, so lists are not merged across constituencies. The indices are calculated within each territorial constituency and averaged without weights; the constituency abroad and minority seats are left out. These values describe competition inside constituencies and are not comparable with nationwide figures." : "选区平均值：各选区分别提出名单，且各选区的联盟组成不同，因此不跨选区合并名单。指标在每个境内选区内分别计算，再取不加权平均；境外选区与少数民族席位不计入。这些数值描述选区内部的竞争，不能与全国口径的数值比较。"}</li> : null}
        {kinds.size > 1 ? <li>{en ? "Rows with different scopes are not comparable with each other." : "计算范围不同的行之间不可比较。"}</li> : null}
        {selected.composition.some((item) => item.key === "national_minority_organisations") ? <li>{en ? "National-minority organisations appear on the national ballot and are counted as lists, including those that receive a seat under the separate minority rule." : "少数民族组织列在全国选票上，按名单计入，包括依照少数民族专门规则获得席位的组织。"}</li> : null}
      </PartySystemMethods>
    </section>
  );
}
