import Link from "next/link";
import { localizedRoute, type Locale } from "@/i18n/config";
import styles from "./ResearchSectionNav.module.css";

const sections = [
  { id: "overview", href: "/workspaces/", zh: "研究概览", en: "Overview" },
  { id: "analysis", href: "/models/?tab=run", zh: "模型分析", en: "Model analysis" },
  { id: "scenarios", href: "/scenarios/", zh: "情景分析", en: "Scenario analysis" },
] as const;

type Section = typeof sections[number]["id"];

export function ResearchSectionNav({ locale, active }: { locale: Locale; active: Section }) {
  const english = locale === "en";
  return (
    <nav data-research-sections aria-label={english ? "Research sections" : "研究栏目"} className={styles.nav}>
      {sections.map(section => (
        <Link key={section.id} href={localizedRoute(section.href, locale)} prefetch={false}
          aria-current={section.id === active ? "page" : undefined}>
          {english ? section.en : section.zh}
        </Link>
      ))}
    </nav>
  );
}
