import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { ResearchHeadline } from "@/lib/researchHeadlineRotation";
import { ResearchSectionNav } from "./ResearchSectionNav";
import { ResearchHeadlines } from "./ResearchHeadlines";
import { ResearchQuestionEntry } from "./ResearchQuestionEntry";
import styles from "./ResearchDirectory.module.css";

export interface ResearchLink {
  href: string;
  title: string;
  caseId?: string;
}

interface ResearchDirectoryProps {
  locale: Locale;
  headlines: ResearchHeadline[];
  tools: ResearchLink[];
  topics: ResearchLink[];
  cases: ResearchLink[];
  related: ResearchLink[];
  countries: ResearchLink[];
}

function DirectoryGroup({ title, links, group }: {
  title: string; links: ResearchLink[]; group: "tools" | "countries" | "topics" | "cases";
}) {
  const heading = group === "cases" ? "featured-research-title" : group === "topics" ? "question-first-title" : `research-${group}-heading`;
  return <nav id={group === "topics" ? "thematic-research-heading" : undefined} aria-labelledby={heading} data-research-group={group} className={styles[group]}>
    <h2 id={heading}>{title}</h2>
    <ul>{links.map(link => {
      const anchor = <Link href={link.href} prefetch={false}>{link.title}</Link>;
      return <li key={link.href} data-home-case={link.caseId}>{link.caseId ? <h3>{anchor}</h3> : anchor}</li>;
    })}</ul>
  </nav>;
}

export function ResearchDirectory({ locale, headlines, tools, countries, topics, cases, related }: ResearchDirectoryProps) {
  const en = locale === "en";
  return <main className={`page-shell ${styles.directory}`}>
    <h1>{en ? "Research" : "研究"}</h1>
    <ResearchSectionNav locale={locale} active="overview" />
    <ResearchHeadlines entries={headlines} locale={locale} />
    <div className={styles.functions}>
      <DirectoryGroup title={en ? "Methods and indicators" : "方法与指标"} links={tools} group="tools" />
      <DirectoryGroup title={en ? "Countries" : "按国家浏览"} links={countries} group="countries" />
    </div>
    <div className={styles.further}>
      <DirectoryGroup title={en ? "Topics" : "专题"} links={topics} group="topics" />
      <DirectoryGroup title={en ? "Case studies" : "案例"} links={cases} group="cases" />
    </div>
    <div className={styles.further}>
      <ResearchQuestionEntry surface="research" />
      <details className="self-end" data-related-case-links>
        <summary>{en ? "Related case evidence" : "案例关联资料"}</summary>
        <ul>{related.map(link => <li key={link.href}><Link href={link.href} prefetch={false}>{link.title}</Link></li>)}</ul>
      </details>
    </div>
  </main>;
}
