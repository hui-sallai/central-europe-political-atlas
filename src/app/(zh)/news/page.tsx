import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { eventThemeNavigation } from "@/components/thematicNavigation";
import { NewsExplorer } from "@/components/NewsExplorer";

export const metadata: Metadata = pageMetadata({ title: "政治经济事件库", description: "经核验事件、编码字段、相关指标、项目和情景解释链。", path: "/news/" });

export default function NewsPage() {
  return (
    <main className="page-shell">
      <header className="max-w-4xl pb-6">
        <h1 className="text-3xl sm:text-4xl font-semibold">政治经济事件库</h1>
        <p className="mt-5 text-base leading-8 text-[var(--muted)]">官方公告与可核验报道，按国家与主题整理。</p>
      </header>
      <NewsExplorer thematic={eventThemeNavigation("zh-CN")} />
    </main>
  );
}
