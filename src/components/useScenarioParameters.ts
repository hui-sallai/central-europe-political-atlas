"use client";

import { useCallback, useSyncExternalStore } from "react";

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
const serverSearch = () => null;

export function useScenarioParameters() {
  const search = useSyncExternalStore(subscribe, browserSearch, serverSearch);
  const update = useCallback((fields: Record<string, string | null>, mode: "push" | "replace" = "replace", hash?: string) => {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(fields)) {
      if (value === null) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    if (hash !== undefined) url.hash = hash;
    const href = url.pathname + url.search + url.hash;
    if (mode === "push") window.history.pushState(null, "", href);
    else window.history.replaceState(window.history.state, "", href);
    window.dispatchEvent(new Event(changeEvent));
  }, []);
  return { query: new URLSearchParams(search ?? ""), ready: search !== null, update };
}
