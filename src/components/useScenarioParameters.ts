"use client";

import { useSyncExternalStore } from "react";

const changeEvent = "atlas-scenario-parameters";
function subscribe(notify: () => void) {
  window.addEventListener("popstate", notify);
  window.addEventListener(changeEvent, notify);
  return () => {
    window.removeEventListener("popstate", notify);
    window.removeEventListener(changeEvent, notify);
  };
}
const browserSearch = () => window.location.search;
const serverSearch = () => "";

export function useScenarioParameters() {
  const search = useSyncExternalStore(subscribe, browserSearch, serverSearch);
  function update(fields: Record<string, string | null>) {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(fields)) {
      if (value === null) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    window.dispatchEvent(new Event(changeEvent));
  }
  return { query: new URLSearchParams(search), update };
}
