// Party-system indices computed from one election's official list votes and seats.
// Descriptive arithmetic only: no party identity across elections is assumed.

export type ListOutcome = { votes: number | null; seats: number | null };

export type PartySystemIndices = {
  /** Effective number of parties by votes, 1 / Σ v², v = list votes ÷ valid votes. */
  enpVotes: number | null;
  /** Effective number of parties by seats, 1 / Σ s², s = list seats ÷ chamber seats. */
  enpSeats: number | null;
  /** Gallagher least-squares index, √(½ Σ (100v − 100s)²), in percentage points. */
  gallagher: number | null;
  /** Share of valid votes cast for lists that won no seat, in percent. */
  votesWithoutSeats: number | null;
  /** Lists that won at least one seat. */
  seatLists: number | null;
};

/** Valid votes recorded for individual lists must cover at least this share of the valid-vote total. */
export const VOTE_COVERAGE_FLOOR = 0.995;

const sumOf = (values: number[]) => values.reduce((total, value) => total + value, 0);
const effectiveNumber = (shares: number[]) => {
  const concentration = sumOf(shares.map((share) => share * share));
  return concentration > 0 ? 1 / concentration : null;
};

/**
 * Vote-based indices need every list's votes and list votes that add up to the valid-vote total
 * (within VOTE_COVERAGE_FLOOR). Seat-based indices need recorded seats that add up to the chamber size;
 * a list with no recorded seat count then has none. Indices combining both need both. Anything else returns null, never an estimate.
 */
export function partySystemIndices(lists: ListOutcome[], validVotes: number | null, totalSeats: number | null): PartySystemIndices {
  const votes = lists.map((list) => list.votes);
  const seats = lists.map((list) => list.seats);
  const recordedVotes = votes.every((value): value is number => value !== null && Number.isFinite(value) && value >= 0) ? votes as number[] : null;
  // A list without a recorded seat count has none when the recorded seats already fill the whole chamber.
  const knownSeats = seats.filter((value): value is number => value !== null);
  const seatsValid = knownSeats.every((value) => Number.isInteger(value) && value >= 0);
  const recordedSeats = seatsValid && totalSeats && sumOf(knownSeats) === totalSeats ? seats.map((value) => value ?? 0) : null;
  const votesComplete = Boolean(recordedVotes && validVotes && validVotes > 0 && lists.length > 0
    && sumOf(recordedVotes) <= validVotes && sumOf(recordedVotes) >= VOTE_COVERAGE_FLOOR * validVotes);
  const seatsComplete = Boolean(recordedSeats && totalSeats && totalSeats > 0 && sumOf(recordedSeats) === totalSeats);
  const voteShares = votesComplete ? (recordedVotes as number[]).map((value) => value / (validVotes as number)) : null;
  const seatShares = seatsComplete ? (recordedSeats as number[]).map((value) => value / (totalSeats as number)) : null;
  return {
    enpVotes: voteShares ? effectiveNumber(voteShares) : null,
    enpSeats: seatShares ? effectiveNumber(seatShares) : null,
    gallagher: voteShares && seatShares
      ? Math.sqrt(0.5 * sumOf(voteShares.map((share, index) => (100 * share - 100 * seatShares[index]) ** 2)))
      : null,
    votesWithoutSeats: voteShares && seatShares
      ? 100 * sumOf(voteShares.filter((_, index) => (recordedSeats as number[])[index] === 0))
      : null,
    seatLists: seatsComplete ? (recordedSeats as number[]).filter((value) => value > 0).length : null,
  };
}
