// Builds the institutional records one election explorer needs (its own elections, periods, changes and sources, and
// the dated provisions linked to those elections) from the institutional registry and development snapshots. Called at
// build time by the election pages, so the full ten-country registry is not shipped to the browser.
import { countrySources, electionInstitutionalContext, hungarianElectionTransition, institutionalCountry, institutionalPeriods, institutionalTimeline, type ElectionInstitutionalLink } from "./institutionalRegistry";
import { comparisonHref, electionConnection, timelineEntry, timelineHref } from "./institutionalDevelopment";
import type { ElectionConnection, ElectionInstitutions, LocalizedHref } from "./electionInstitutionsData";

const both = (href: (locale: "en" | "zh-CN") => string): LocalizedHref => ({ en: href("en"), "zh-CN": href("zh-CN") });

export function electionInstitutions(country: string, electionIds: readonly string[]): ElectionInstitutions {
  const links = electionIds.map((id) => electionInstitutionalContext(id)).filter((l): l is ElectionInstitutionalLink => !!l);
  const connections = electionIds.map((id) => electionConnection(id)).filter((c): c is ElectionConnection => !!c);
  const keysBySlug = new Map<string, Set<string>>();
  for (const c of connections) {
    const slug = links.find((l) => l.election_id === c.election_id)?.country ?? country;
    const keys = keysBySlug.get(slug) ?? new Set<string>();
    for (const key of [...c.research_in_force, ...c.research_attested_in_force, ...c.research_adopted_entry_date_unknown, ...c.research_in_force_not_yet_applied]) keys.add(key);
    keysBySlug.set(slug, keys);
  }
  const timeline = [...keysBySlug].flatMap(([slug, keys]) => [...keys].flatMap((key) => {
    const row = timelineEntry(slug, key);
    return row ? [{ id: row.id, title: row.title, entry_into_force: row.entry_into_force, attested_from: row.attested_from, href: both((l) => timelineHref(l, slug, key)) }] : [];
  }));
  const record = institutionalCountry(country);
  const transition = country === "hungary" ? hungarianElectionTransition() : null;
  return {
    country,
    links,
    periods: institutionalPeriods(country),
    changes: institutionalTimeline(country),
    sources: countrySources(country),
    formerConstitutions: (record?.previous_constitutions ?? []).map((c) => ({ id: c.id, name: c.name })),
    connections,
    timeline,
    hrefs: { timeline: both((l) => timelineHref(l, country)), comparison: both((l) => comparisonHref(l, country)) },
    transition,
  };
}
