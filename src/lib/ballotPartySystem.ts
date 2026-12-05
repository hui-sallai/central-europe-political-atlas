// Party-system indices for the ballot-based explorers (Austria, Croatia, Romania, Slovenia).
// Lists are never merged across ballots: where seats are allocated in separate constituencies whose
// lists differ, the indices are calculated inside each constituency and averaged, and the scope says so.

import type { BallotElection, ElectionBallot } from "./politicalBallots";
import { partySystemIndices, type PartySystemIndices } from "./partySystemIndices";

export type BallotPartySystemScope =
  /** One national list ballot that allocates every seat of the chamber. */
  | { kind: "whole_chamber"; seats: number }
  /** One national list ballot that allocates part of the chamber; the other seats are elected on separate ballots. */
  | { kind: "list_tier"; seats: number; chamberSeats: number }
  /** Seats allocated separately in several list constituencies; unweighted mean of the per-constituency indices. */
  | { kind: "constituency_mean"; constituencies: number; seats: number; chamberSeats: number };

export type BallotPartySystem = {
  scope: BallotPartySystemScope;
  indices: PartySystemIndices;
  /** Per-constituency indices behind a constituency mean. */
  constituencies: { geography: string; label: ElectionBallot["label"]; seats: number; indices: PartySystemIndices }[];
};

const countedBases: ElectionBallot["shareBasis"][] = ["valid_votes", "ballots_cast"];

function ballotIndices(ballot: ElectionBallot) {
  return partySystemIndices(ballot.results.map((result) => ({ votes: result.votes, seats: result.seats })), ballot.valid, ballot.totalSeats);
}

const keys = ["enpVotes", "enpSeats", "gallagher", "votesWithoutSeats", "seatLists"] as const;
function mean(rows: PartySystemIndices[]): PartySystemIndices {
  const result = {} as PartySystemIndices;
  for (const key of keys) {
    const values = rows.map((row) => row[key]);
    // One unusable constituency leaves the mean undefined rather than averaging a subset.
    result[key] = rows.length && values.every((value): value is number => value !== null) ? values.reduce((a, b) => a + b, 0) / values.length : null;
  }
  return result;
}

/** Returns null when no counted list ballot exists (for example, candidate or points ballots only). */
export function ballotPartySystem(election: BallotElection): BallotPartySystem | null {
  const national = election.ballots.filter((ballot) => ballot.category === "national" && countedBases.includes(ballot.shareBasis));
  if (national.length === 1) {
    const [ballot] = national;
    const scope: BallotPartySystemScope = ballot.totalSeats === election.totalSeats
      ? { kind: "whole_chamber", seats: ballot.totalSeats }
      : { kind: "list_tier", seats: ballot.totalSeats, chamberSeats: election.totalSeats };
    return { scope, indices: ballotIndices(ballot), constituencies: [] };
  }
  if (national.length > 1) return null;
  // Territorial and county list constituencies only: the constituency abroad and minority seats follow other rules.
  const districts = election.ballots.filter((ballot) => (ballot.category === "territorial" || ballot.category === "county") && ballot.shareBasis === "valid_votes");
  if (districts.length < 2) return null;
  const constituencies = districts.map((ballot) => ({ geography: ballot.geography, label: ballot.label, seats: ballot.totalSeats, indices: ballotIndices(ballot) }));
  return {
    scope: { kind: "constituency_mean", constituencies: districts.length, seats: districts.reduce((total, ballot) => total + ballot.totalSeats, 0), chamberSeats: election.totalSeats },
    indices: mean(constituencies.map((item) => item.indices)),
    constituencies,
  };
}
