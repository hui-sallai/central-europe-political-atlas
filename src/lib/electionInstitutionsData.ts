// Serializable institutional records for one election explorer page, and pure accessors over them. This module imports
// types only, so client components that use it do not bundle the institutional registry or the development snapshots.
import type { Bilingual, ElectionInstitutionalLink, InstitutionalChange, InstitutionalPeriod, InstitutionalSource } from "./institutionalRegistry";
import type { TimelineEntry, electionConnection } from "./institutionalDevelopment";

export type LocalizedHref = { en: string; "zh-CN": string };
export type ElectionConnection = NonNullable<ReturnType<typeof electionConnection>>;
export type ElectionInstitutions = {
  country: string;
  links: ElectionInstitutionalLink[];
  periods: InstitutionalPeriod[];
  changes: InstitutionalChange[];
  sources: InstitutionalSource[];
  formerConstitutions: { id: string; name: Bilingual }[];
  connections: ElectionConnection[];
  timeline: (Pick<TimelineEntry, "id" | "title" | "entry_into_force" | "attested_from"> & { href: LocalizedHref })[];
  hrefs: { timeline: LocalizedHref; comparison: LocalizedHref };
  transition: { before: ElectionInstitutionalLink; after: ElectionInstitutionalLink } | null;
};

export const institutionalLink = (data: ElectionInstitutions, electionId: string) => data.links.find((l) => l.election_id === electionId);
export const institutionalPeriod = (data: ElectionInstitutions, link: ElectionInstitutionalLink | undefined) => link ? data.periods.find((p) => p.period_id === link.institutional_period_id) : undefined;
export const institutionalChange = (data: ElectionInstitutions, changeId: string) => data.changes.find((c) => c.change_id === changeId);
export const institutionalSources = (data: ElectionInstitutions, ids: readonly string[]) => data.sources.filter((s) => ids.includes(s.source_id));
