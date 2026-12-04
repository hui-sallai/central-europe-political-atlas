import { pageMetadata } from "@/lib/seo";
import { eventThemeNavigation } from "@/components/thematicNavigation";
import { NewsExplorer } from "@/components/NewsExplorer";
export const metadata = pageMetadata({ locale: "en", path: "/en/news/", title: "Political economy events", description: "Verified event records, research coding, original sources and descriptive event-window links." });
export default function EnglishEvents() {
  return <main className="page-shell"><header className="max-w-4xl pb-6"><h1 className="text-3xl sm:text-4xl font-semibold">Political economy events</h1><p className="mt-5 leading-8 text-[var(--muted)]">Official announcements and verifiable reporting, by country and topic.</p></header><NewsExplorer thematic={eventThemeNavigation("en")} /></main>;
}
