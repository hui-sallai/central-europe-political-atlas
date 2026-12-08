"use client";

import { useSearchParams } from "next/navigation";

export function usePublishedResultFilters() {
  const params = useSearchParams() ?? new URLSearchParams();
  function update(filters: Record<string, string>) {
    const url = new URL(window.location.href);
    for (const [name, value] of Object.entries(filters)) url.searchParams.set(name, value);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }
  return { params, update };
}
