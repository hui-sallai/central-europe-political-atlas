/* eslint-disable @next/next/no-head-element -- This shared component is the document root of both App Router root layouts, not a nested page head. */
import type { Metadata } from "next";
import { PLATFORM_BASE_URL, PLATFORM_NAME, PLATFORM_VERSION } from "@/lib/releaseMetadata";
import { IntentLink, SiteNav } from "@/components/SiteNav";
import { Geist_Mono, IBM_Plex_Sans } from "next/font/google";
import { ThemeToggle } from "@/components/ThemeToggle";
import { themeBootScript } from "@/lib/themeBoot";
import "@/app/globals.css";
import { LocaleProvider } from "@/i18n/LocaleProvider";
import { LanguageSwitcher } from "@/i18n/LanguageSwitcher";
import { localizedRoute, type Locale } from "@/i18n/config";
import { ResearchNotebookProvider } from "./ResearchNotebookProvider";
import { NotebookEntry } from "./NotebookCollect";

// Monospace for codes and identifiers; self-hosted by next/font at build time (fills --font-geist-mono in globals.css).
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });
// One text face for headings and body; latin-ext covers Polish, Czech, Slovak, Hungarian, Romanian and Croatian names.
const plexSans = IBM_Plex_Sans({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(PLATFORM_BASE_URL),
  title: {
    default: `${PLATFORM_NAME} | 中欧政治经济研究平台`,
    template: `%s | ${PLATFORM_NAME}`,
  },
  description: "面向十个中欧国家的政治经济数据、区域事实比较、透明模型与条件式情景分析平台。",
  openGraph: {
    type: "website",
    siteName: PLATFORM_NAME,
    title: `${PLATFORM_NAME} | 中欧政治经济研究平台`,
    description: "Political economy data, spatial comparison and transparent scenario analysis across ten Central European countries.",
    url: PLATFORM_BASE_URL,
    images: [{ url: "/og/site.png", width: 1200, height: 630, alt: PLATFORM_NAME, type: "image/png" }],
  },
  twitter: { card: "summary_large_image", images: ["/og/site.png"] },
};

export default function LocaleDocument({
  children, locale, showLanguageSwitcher = true,
}: Readonly<{
  children: React.ReactNode;
  locale: Locale;
  showLanguageSwitcher?: boolean;
}>) {
  const en = locale === "en";
  return (
    <html lang={locale} className={`${geistMono.variable} ${plexSans.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>
        <LocaleProvider locale={locale}>
        <ResearchNotebookProvider>
        <a href="#main-content" className="skip-link">{en ? "Skip to main content" : "跳到主要内容"}</a>
        <header className="site-header sticky top-0 z-50 border-b border-[var(--line)]">
          <nav className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3.5 sm:px-6" aria-label={en ? "Main navigation" : "主导航"}>
            <IntentLink href={localizedRoute("/", locale)} className="editorial-headline text-[15px] font-semibold text-[var(--foreground)]">
              Central Europe Political Atlas
            </IntentLink>
            <SiteNav>
              <NotebookEntry />
              <ThemeToggle />
              {showLanguageSwitcher && <LanguageSwitcher />}
            </SiteNav>
          </nav>
        </header>
        <div id="main-content" tabIndex={-1}>{children}</div>
        <footer className="mt-12 border-t border-[var(--line)]">
          <div className="mx-auto grid max-w-[1240px] gap-3 px-6 py-8 text-xs leading-5 text-[var(--muted)] md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p>{PLATFORM_NAME} {PLATFORM_VERSION.split(" ")[0]}</p>
              <p>{en ? "An independent, non-commercial research project. Not affiliated with or endorsed by the EU, governments, political parties, companies or data providers." : "独立非商业研究项目，与欧盟、各国政府、政党、企业及数据提供方无隶属或背书关系。"}</p>
            </div>
            <nav className="flex flex-wrap gap-x-4 gap-y-2 md:justify-end" aria-label={en ? "Footer navigation" : "页脚导航"}>
              <IntentLink href="/portfolio/" className="hover:text-[var(--foreground)]">{en ? "Portfolio" : "作品集"}</IntentLink>
              <IntentLink href={localizedRoute("/legal/", locale)} className="hover:text-[var(--foreground)]">{en ? "Legal and copyright" : "法律与版权"}</IntentLink>
              <IntentLink href={localizedRoute("/privacy/", locale)} className="hover:text-[var(--foreground)]">{en ? "Privacy" : "隐私说明"}</IntentLink>
              <IntentLink href={localizedRoute("/methodology/", locale)} className="hover:text-[var(--foreground)]">{en ? "Methodology" : "方法论"}</IntentLink>
            </nav>
          </div>
        </footer>
        </ResearchNotebookProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
