"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { advanceResearchHeadlineVisit, selectResearchHeadlines, type ResearchHeadline } from "@/lib/researchHeadlineRotation";
import styles from "./ResearchDirectory.module.css";

export function ResearchHeadlines({ entries, locale }: { entries: ResearchHeadline[]; locale: Locale }) {
  const [visit, setVisit] = useState(0);
  const initialized = useRef(false);
  useLayoutEffect(() => {
    function advance() { setVisit(advanceResearchHeadlineVisit(entries.length)); }
    if (!initialized.current) {
      initialized.current = true;
      advance();
    }
    function restore(event: PageTransitionEvent) { if (event.persisted) advance(); }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [entries.length]);

  return <nav className={styles.headlines} data-research-headlines aria-label={locale === "en" ? "Featured questions" : "本次研究问题"}>
    {selectResearchHeadlines(entries, visit).map(entry =>
      <Link key={entry.href} href={entry.href} prefetch={false} data-country={entry.country} data-topic={entry.topic}>
        <span>{entry.title}</span>
      </Link>
    )}
  </nav>;
}
