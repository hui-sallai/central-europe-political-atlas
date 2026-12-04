import { pageMetadata } from "@/lib/seo";
import { eventThemeNavigation } from "@/components/thematicNavigation";
import { NewsExplorer } from "@/components/NewsExplorer";
export const metadata = pageMetadata({ locale: "en", path: "/en/news/", title: "Political economy events", description: "Verified event records, research coding, original sources and descriptive event-window links." });
export default function EnglishEvents() {
  return <main className="page-shell"><header className="max-w-4xl border-b border-[var(--line)] pb-8"><p className="editorial-kicker">Political Economy Event Library</p><h1 className="mt-4 text-5xl font-semibold">Political economy events</h1><p className="mt-5 leading-8 text-[var(--muted)]">Official announcements and verifiable reporting, coded by country, topic, indicator and project. Coding is an index, not a prediction or causal judgement.</p><p className="mt-3 text-sm leading-7 text-[var(--muted)]" data-event-language-note>English coverage varies across the archive and by field: where no approved translation exists, the original text is shown and labelled. Search may need original-language terms.</p></header><NewsExplorer thematic={eventThemeNavigation("en")} /></main>;
}
