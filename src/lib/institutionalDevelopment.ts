import { localizedRoute, type Locale } from "@/i18n/config";
import type { Bilingual } from "./institutionalRegistry";
import snapshots from "./institutions/development_derived.json";
export { default as development } from "./institutions/development.json";

export type TimelineEntry = {
  id: string;
  origin: string;
  dimension: string;
  registry_dimension: string | null;
  title: Bilingual;
  adopted: string | null;
  promulgated: string | null;
  entry_into_force: string | null;
  attested_from: string | null;
  in_force_to_exclusive: string | null;
  status: string;
  first_implementation: {
    status: string;
    date: string | null;
    event: Bilingual | null;
    note: Bilingual | null;
    election_id?: string;
  } | null;
};

type DimensionState = {
  coverage: string;
  latest_in_force: string | null;
  in_force: string[];
  attested_in_force: string[];
  in_force_not_yet_applied: string[];
  adopted_entry_date_unknown: string[];
  unknown_before_attestation: string[];
};
type CountryState = {
  constitution_in_force: {id:string; basis:string} | null;
  last_admitted_election: {election_id:string; date:string; electoral_system_id:string | null} | null;
  dimensions: Record<string,DimensionState>;
};
type Coverage = typeof snapshots.coverage[keyof typeof snapshots.coverage];
type ElectionConnection = Omit<typeof snapshots.election_connections[number], "first_application_of"> & {
  first_application_of: string[];
};

export const derived: {
  dimensions: Record<string,Bilingual>;
  comparison_dates: string[];
  comparison: {date:string; countries:Record<string,CountryState>}[];
  timelines: Record<string,TimelineEntry[]>;
  coverage: Record<string,Coverage>;
  election_connections: ElectionConnection[];
} = snapshots;

export function timelineEntry(slug:string, id:string) {
  return derived.timelines[slug]?.find(record => record.id === id);
}

export function comparisonOn(date:string) {
  return derived.comparison.find(snapshot => snapshot.date === date);
}

export function electionConnection(id:string) {
  return derived.election_connections.find(election => election.election_id === id);
}

export function timelineHref(locale:Locale, slug:string, id?:string) {
  return localizedRoute("/countries/" + slug + "/",locale) + "#institution-" + encodeURIComponent(id ?? "history");
}

export function electionHistoryHref(locale:Locale, slug:string, electionId:string) {
  return localizedRoute("/politics/" + slug + "/",locale) + "?election=" + encodeURIComponent(electionId) + "#institution-election";
}

export function comparisonHref(locale:Locale, slug:string, date?:string) {
  const params = new URLSearchParams({institution_countries:slug});
  if (date) params.set("institution_date",date);
  return localizedRoute("/politics/",locale) + "?" + params + "#institution-history-comparison";
}
