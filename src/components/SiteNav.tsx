"use client";

import Link from "next/link";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { primaryNavItems } from "@/lib/siteStructure";
import { useLocale } from "@/i18n/LocaleProvider";
import { localizedRoute, unlocalizedPath } from "@/i18n/config";
const englishLabels: Record<string, string> = { "/": "Home", "/countries": "Countries", "/data": "Data", "/politics": "Politics", "/workspaces": "Research", "/news": "Events", "/map": "Map", "/methodology": "Methodology" };

/** Header link that Next prefetches on hover, keyboard focus or touch rather than whenever it is in the viewport, so a
 * page visit does not download every navigation target. Uses Next's own router prefetch and cache. */
export function IntentLink({ href, onMouseEnter, onFocus, onTouchStart, ...props }: Omit<ComponentProps<typeof Link>, "href" | "prefetch"> & { href: string }) {
  const router = useRouter();
  return <Link {...props} href={href} prefetch={false}
    onMouseEnter={(event) => { router.prefetch(href); onMouseEnter?.(event); }}
    onFocus={(event) => { router.prefetch(href); onFocus?.(event); }}
    onTouchStart={(event) => { router.prefetch(href); onTouchStart?.(event); }} />;
}

// Primary navigation uses inline links at xl widths and an expandable menu below that.
// The list closes on navigation and on Escape. Links are rendered in both states, so crawlers see them.
export function SiteNav({ children }: { children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const locale = useLocale();
  const pathname = unlocalizedPath(usePathname() ?? "/");
  const path = pathname.replace(/\/$/, "") || "/";
  const section = path.split("/")[1] || "";
  const currentSection = ["models", "scenarios"].includes(section) ? "workspaces" : section;
  function currentState(href: string) {
    if ((href.replace(/\/$/, "") || "/") === path) return "page";
    return href.split("/")[1] === currentSection ? "location" : undefined;
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const links = (className: string) => primaryNavItems.map((item) => {
    const current = currentState(item.href);
    return <IntentLink key={item.href} href={localizedRoute(item.href, locale)} onClick={() => setOpen(false)} aria-current={current}
      className={`${className} ${current ? "text-[var(--foreground)] underline decoration-[var(--accent)] decoration-2 underline-offset-[6px]" : "hover:text-[var(--foreground)]"}`}>
      {locale === "en" ? englishLabels[item.href.replace(/\/$/, "") || "/"] : item.label}
    </IntentLink>;
  });

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="hidden gap-x-4 py-1 text-[13px] font-medium text-[var(--muted)] xl:flex">{links("whitespace-nowrap")}</div>
        <button type="button" className="rounded border border-[var(--line)] px-2.5 py-1 text-[13px] font-medium text-[var(--foreground)] xl:hidden" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((value) => !value)}>
          {locale === "en" ? (open ? "Close menu" : "Menu") : (open ? "关闭菜单" : "菜单")}
        </button>
        {children}
      </div>
      <div id="mobile-nav" hidden={!open} className="basis-full border-t border-[var(--line)] pt-2 xl:hidden">
        <div className="grid grid-cols-2 gap-1 text-sm font-medium text-[var(--muted)]">{links("rounded px-2 py-2")}</div>
      </div>
    </>
  );
}
