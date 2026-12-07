"use client";

import { useCallback } from "react";

/** Data-backed question forms may mount after the browser resolves the initial fragment. */
export function useQuestionAnchor(id: string) {
  return useCallback((element: HTMLElement | null) => {
    if (element?.id === id && window.location.hash === "#" + id) {
      element.focus({preventScroll: true});
      element.scrollIntoView({block: "start"});
    }
  }, [id]);
}
