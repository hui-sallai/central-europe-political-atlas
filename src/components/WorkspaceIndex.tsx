import { ResearchQuestionEntry } from "./ResearchQuestionEntry";
import { researchThemes } from "@/lib/thematicResearch";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { localizedRoute } from "@/i18n/config";
import { workspaceMessages } from "@/content/workspaceMessages";
import { workspaceSummaries } from "@/components/workspaceEvidence";
export function WorkspaceIndex({ locale, children }: { locale: Locale; children?: import("react").ReactNode }) {
  const en = locale === "en";
  const topics = [
    ...workspaceSummaries(locale).map(entry => ({id:entry.id, title:entry.title})),
    ...researchThemes.map(entry => ({id:entry.theme_id, title:entry.title[en ? "en" : "zh"]})),
  ];
  return <main className="page-shell">
    <h1 className="text-3xl font-semibold sm:text-4xl">{workspaceMessages[locale].title}</h1>
    <ResearchQuestionEntry surface="research"/>
    <nav id="thematic-research-heading" aria-labelledby="question-first-title" className="mt-7 border-t border-[var(--line)] pt-4">
      <h2 id="question-first-title" className="text-lg font-semibold">{en ? "Browse research topics" : "按专题浏览"}</h2>
      <ul className="mt-2 grid gap-x-6 sm:grid-cols-2 lg:grid-cols-4">
        {topics.map(topic => <li key={topic.id}>
          <Link className="group flex items-baseline justify-between gap-2 py-2 text-[var(--accent)]" href={localizedRoute(`/workspaces/${topic.id}/`, locale)}>
            <span className="group-hover:underline group-focus-visible:underline">{topic.title}</span>
            <span aria-hidden="true" className="shrink-0">→</span>
          </Link>
        </li>)}
      </ul>
    </nav>
    {children}
  </main>;
}
