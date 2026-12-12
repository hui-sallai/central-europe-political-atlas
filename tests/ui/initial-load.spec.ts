import { test, expect, type Page } from "@playwright/test";

// Header links are prefetched on hover, keyboard focus or touch, not whenever they enter the viewport.
const routePrefetches = (page: Page) => {
  const seen: string[] = [];
  page.on("request", (r) => { const u = new URL(r.url()); if (u.searchParams.has("_rsc") || u.pathname.includes("/__next.")) seen.push(u.pathname); });
  return seen;
};
const sections = ["/", "/countries/", "/data/", "/politics/", "/workspaces/", "/news/", "/map/", "/methodology/"];

for (const prefix of ["", "/en"]) {
  test(`map and home links wait for intent · ${prefix || "zh"}`, async ({ page }, info) => {
    const seen = routePrefetches(page);
    await page.goto(prefix + "/", { waitUntil: "networkidle" });
    const germany = page.locator(".home-country-selector").getByRole("button", { name: "DE", exact: true });
    await germany.focus();
    await germany.press("Enter");
    const profile = page.locator(".home-map-actions a").first();
    await expect(profile).toHaveAttribute("href", prefix + "/countries/germany/");
    expect(seen.filter(path => /^(\/en)?\/(data|models|map|countries|workspaces|politics|legal|privacy|methodology)\//.test(path))).toEqual([]);
    if (info.project.name.includes("mobile")) {
      await profile.tap();
    } else {
      await profile.focus();
      await expect.poll(() => seen.some(path => path.startsWith(prefix + "/countries/germany/"))).toBe(true);
      await profile.press("Enter");
    }
    await expect(page).toHaveURL(url => url.pathname === prefix + "/countries/germany/");
  });

  test(`header prefetch waits for intent and keeps the locale ${prefix || "zh"}`, async ({ page }, info) => {
    test.skip(info.project.name.includes("mobile"), "desktop header links");
    const seen = routePrefetches(page);
    await page.goto(`${prefix}/politics/poland/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);
    const header = page.locator("header.site-header");
    const data = header.getByRole("link", { name: prefix ? "Data" : "数据", exact: true });
    const research = header.getByRole("link", { name: prefix ? "Research" : "研究", exact: true });
    await expect(research).toHaveAttribute("href", prefix + "/workspaces/");
    expect(seen.filter(path => /^(\/en)?\/(data|workspaces)\//.test(path))).toEqual([]);
    await data.hover();
    await expect.poll(() => seen.some(path => path.startsWith(prefix + "/data/"))).toBe(true);
    expect(seen.some(path => path.startsWith(prefix + "/workspaces/"))).toBe(false);
    await research.focus();
    await expect(research).toBeFocused();
    await expect.poll(() => seen.some(path => path.startsWith(prefix + "/workspaces/"))).toBe(true);
    await data.click();
    await expect(page).toHaveURL(url => url.pathname === prefix + "/data/");
    await expect(page.locator("main h1")).toBeVisible();
  });

  test(`mobile menu exposes eight sections and closes on Escape or navigation ${prefix || "zh"}`, async ({ page }, info) => {
    test.skip(!info.project.name.includes("mobile"), "mobile menu");
    await page.goto(`${prefix}/politics/poland/`, { waitUntil: "networkidle" });
    const toggle = page.locator('header.site-header button[aria-controls="mobile-nav"]');
    const menu = page.locator("#mobile-nav");
    await toggle.tap();
    await expect(menu).toBeVisible();
    const links = menu.getByRole("link");
    await expect(links).toHaveCount(8);
    expect(await links.evaluateAll(items => items.map(item => item.getAttribute("href")))).toEqual(sections.map(path => prefix + path));
    await expect(menu.getByRole("link", { name: prefix ? "Research" : "研究", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeHidden();
    await toggle.tap();
    await menu.locator(`a[href="${prefix}/data/"]`).tap();
    await expect(page).toHaveURL(url => url.pathname === prefix + "/data/");
    await expect(menu).toBeHidden();
  });
}

test("election page: institutional period from build-time records, context and chart still load on demand", async ({ page }) => {
  await page.goto("/en/politics/hungary/?election=el-hu-ogy-2014-04-06", { waitUntil: "networkidle" });
  const period = page.locator('[data-election-period="el-hu-ogy-2014-04-06"]');
  await period.locator("summary").click();
  await expect(period).toContainText("Election reference date");
  await expect(period).toContainText("2014-04-06");
  await expect(period.locator('a[href="/en/politics/?institution_countries=hungary#institution-history-comparison"]')).toBeVisible();
  await page.locator("[data-context-disclosure] > summary").click();
  await expect(page.locator("[data-election-macro]")).toBeVisible({ timeout: 60000 });
});
