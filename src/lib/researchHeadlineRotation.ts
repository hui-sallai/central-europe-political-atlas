export type ResearchHeadline = {
  country: string;
  topic: string;
  title: string;
  href: string;
};

export function selectResearchHeadlines(entries: ResearchHeadline[], visit: number): ResearchHeadline[] {
  const groups = new Map<string, ResearchHeadline[]>();
  for (const entry of entries) {
    const group = groups.get(entry.country);
    if (group) group.push(entry);
    else groups.set(entry.country, [entry]);
  }
  const countries = [...groups.values()];
  if (countries.length < 2) return countries.flat().slice(0, 1);

  const position = visit * 2;
  const round = Math.floor(position / countries.length);
  const left = countries[position % countries.length];
  const right = countries[(position + 1) % countries.length];
  const pairs = left.flatMap(a => right.map(b => [a, b]));
  const mixed = pairs.filter(([a, b]) => a.topic !== b.topic);
  const choices = mixed.length ? mixed : pairs;
  return choices[round % choices.length];
}

let currentVisit: number | undefined;

function recordedVisit(state: unknown): number {
  if (!state || typeof state !== "object" || !("researchHeadlineVisit" in state)) return -1;
  const visit = state.researchHeadlineVisit;
  return typeof visit === "number" && Number.isSafeInteger(visit) && visit >= 0 ? visit : -1;
}

export function advanceResearchHeadlineVisit(entryCount: number): number {
  const state = window.history.state;
  const navigation = window.navigation;
  let last = Math.max(currentVisit ?? -1, recordedVisit(state));
  // The Navigation API exposes same-origin entries from earlier documents in this tab.
  // Older browsers can continue across a reload or an in-page visit, but a fresh document may restart.
  for (const entry of navigation?.entries() ?? []) {
    last = Math.max(last, recordedVisit(entry.getState()));
  }
  const navigationState = navigation?.currentEntry?.getState();
  currentVisit = last >= 0 ? last + 1 : Math.floor(Math.random() * Math.max(1, entryCount));
  try { window.history.replaceState({ ...state, researchHeadlineVisit: currentVisit }, ""); }
  catch { /* Restricted previews can still advance during in-page navigation. */ }
  if (navigation?.currentEntry) {
    navigation.updateCurrentEntry({ state: { ...navigationState, researchHeadlineVisit: currentVisit } });
  }
  return currentVisit;
}
