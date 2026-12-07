"use client";

import { useEffect, useState } from "react";
import type { PoliticalCountryView } from "@/lib/politicalExplorer";
import type { PoliticalContextInputs } from "./PoliticalEconomicContext";

// Static JSON built from the same functions the election pages used to inline. One request per file per page view;
// a failed request is forgotten so that "Try again" fetches it afresh.
const cache = new Map<string, Promise<unknown>>();
function load<T>(path: string): Promise<T> {
  let request = cache.get(path);
  if (!request) {
    request = fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${path}`).then((r) => { if (!r.ok) throw new Error(path); return r.json(); });
    request.catch(() => cache.delete(path));
    cache.set(path, request);
  }
  return request as Promise<T>;
}

/** Loads `path` once it is non-null; data is complete or absent, never partial. */
function useStaticJson<T>(path: string | null) {
  const [result, setResult] = useState<{ path: string; data?: T; failed?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path) return;
    let active = true;
    load<T>(path).then((data) => { if (active) setResult({ path, data }); }, () => { if (active) setResult({ path, failed: true }); });
    return () => { active = false; };
  }, [path, attempt]);
  const current = path && result?.path === path ? result : null;
  const state = !path ? "idle" : current?.data ? "ready" : current?.failed ? "error" : "loading";
  return { state, data: current?.data ?? null, retry: () => { setResult(null); setAttempt((n) => n + 1); } } as const;
}

/** Complete election views of the six explorer countries, minus the page's own country, in the order the pages used. */
export function useComparisonCountries(country: string, enabled: boolean) {
  const r = useStaticJson<{ countries: PoliticalCountryView[] }>(enabled ? "/politics-country-views.json" : null);
  return { ...r, data: r.data ? r.data.countries.filter((c) => c.slug !== country) : null };
}

/** Economic-context inputs of one election page. */
export function useContextInputs(country: string, enabled: boolean) {
  return useStaticJson<PoliticalContextInputs>(enabled ? `/politics-context/${country}.json` : null);
}
