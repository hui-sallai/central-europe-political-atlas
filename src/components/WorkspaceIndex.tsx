import { ResearchQuestionEntry } from "./ResearchQuestionEntry";
import { ThematicEntryLinks } from "./ThematicEntryLinks";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { localizedRoute } from "@/i18n/config";
import { workspaceMessages } from "@/content/workspaceMessages";
import { workspaceSummaries } from "@/components/workspaceEvidence";
function WorkspaceEntrySection({ locale }: { locale: Locale }) {
  const m = workspaceMessages[locale];
  return <section className="mt-10" aria-labelledby="question-first-title"><h2 id="question-first-title" className="text-2xl font-semibold">{m.questionFirst}</h2><ul className="mt-4 grid gap-x-8 gap-y-5 md:grid-cols-2">{workspaceSummaries(locale).map(workspace => <li key={workspace.id}><Link className="font-semibold text-[var(--accent)] underline" href={localizedRoute(`/workspaces/${workspace.id}/`, locale)}>{workspace.title}</Link> <span className="metric-number text-xs text-[var(--muted)]">{workspace.from}–{workspace.to}</span><p className="mt-1 text-sm leading-6 text-[var(--muted)]">{workspace.introduction}</p></li>)}</ul></section>;
}
export function WorkspaceIndex({ locale, children }: { locale: Locale; children?: import("react").ReactNode }) {
  const m = workspaceMessages[locale];
  return <main className="page-shell"><h1 className="text-3xl sm:text-4xl font-semibold">{m.title}</h1><p className="mt-5 max-w-4xl leading-8 text-[var(--muted)]">{m.intro}</p><ResearchQuestionEntry surface="research" /><ThematicEntryLinks locale={locale} /><WorkspaceEntrySection locale={locale} />{children}</main>;
}
