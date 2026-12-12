import { latestAvailable } from "./freshness";
import { electionDirectory } from "./politicalElectionDirectory.server";
import { researchCountries } from "./researchData";

// Keep observation records and ballots on the server. Each annual series has its own date.
export function homeMapCountries() {
  const elections = electionDirectory();
  return researchCountries.map(({slug, name_zh, name, iso2, capital, currency}) => {
    const latest = elections.find(country => country.slug === slug)?.latest;
    const indicators = (["real_gdp_growth", "hicp_inflation"] as const).map(id => {
      const row = latestAvailable(slug, id);
      return {id, year: row?.year, value: row?.value, unit: row?.unit, source: row?.source};
    });
    // The directory groups chambers that held elections on the same date.
    const election = latest?.length ? {
      date: latest[0].date,
      endDate: latest.find(entry => entry.endDate)?.endDate,
      awaitingConfirmation: latest.some(entry => entry.dateNeedsCheck),
    } : null;
    return {slug, nameZh: name_zh, nameEn: name, iso2, capital, currency, indicators, election};
  });
}

export type HomeMapCountry = ReturnType<typeof homeMapCountries>[number];
