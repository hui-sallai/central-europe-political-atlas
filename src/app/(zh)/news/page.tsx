import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { eventThemeNavigation } from "@/components/thematicNavigation";
import { NewsExplorer } from "@/components/NewsExplorer";

export const metadata: Metadata = pageMetadata({ title: "政治经济事件库", description: "经核验事件、编码字段、相关指标、项目和情景解释链。", path: "/news/" });

export default function NewsPage() {
  return (
    <main className="page-shell">
      <header className="max-w-4xl border-b border-[var(--line)] pb-8">
        <p className="editorial-kicker">Political Economy Event Library</p>
        <h1 className="mt-4 text-5xl font-semibold tracking-[-0.04em]">政治经济事件库</h1>
        <p className="mt-5 text-base leading-8 text-[var(--muted)]">官方公告与可核验报道，按国家、主题、指标和项目编码。编码仅作索引，不等于预测或因果判断。</p>
      </header>
      <NewsExplorer thematic={eventThemeNavigation("zh-CN")} />
    </main>
  );
}
