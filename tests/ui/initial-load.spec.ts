import { test, expect, type Page } from "@playwright/test";

// Header links are prefetched on hover, keyboard focus or touch, not whenever they enter the viewport.
const routePrefetches = (page: Page) => {
  const seen: string[] = [];
  page.on("request", (r) => { const u = new URL(r.url()); if (u.searchParams.has("_rsc") || u.pathname.includes("/__next.")) seen.push(u.pathname); });
  return seen;
};
const isData = (path: string) => /^(\/en)?\/data\//.test(path);

for (const prefix of ["", "/en"]) {
  test(`header prefetch waits for intent and keeps the locale ${prefix || "zh"}`, async ({ page }, info) => {
    test.skip(info.project.name.includes("mobile"), "desktop header links");
    const seen = routePrefetches(page);
    await page.goto(`${prefix}/politics/poland/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);
    expect(seen.filter(isData)).toEqual([]);
    const data = page.locator(`header a[href="${prefix}/data/"]`).first();
    await data.hover();
    await expect.poll(() => seen.filter(isData).length).toBeGreaterThan(0);
    const models = page.locator(`header a[href="${prefix}/models/"]`).first();
    await models.focus();
    await expect.poll(() => seen.filter((p) => /^(\/en)?\/models\//.test(p)).length).toBeGreaterThan(0);
    await data.click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/data/$`));
    await expect(page.locator("main h1")).toBeVisible();
  });
}

test("mobile menu still opens, lists every section and navigates in the current locale", async ({ page }, info) => {
  test.skip(!info.project.name.includes("mobile"), "mobile menu");
  await page.goto("/en/politics/poland/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Menu" }).click();
  const menu = page.locator("#mobile-nav");
  await expect(menu).toBeVisible();
  await expect(menu.locator("a")).toHaveCount(10);
  await menu.locator('a[href="/en/data/"]').click();
  await expect(page).toHaveURL(/\/en\/data\/$/);
  await expect(menu).toBeHidden();
});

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
