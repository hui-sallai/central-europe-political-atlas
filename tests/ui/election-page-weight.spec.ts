import { test, expect, type Page } from "@playwright/test";

// Election pages keep their own results in the HTML. Other countries' complete election views (one shared file) and the
// page's economic-context inputs (one file per country) load on demand, and nothing that needs them runs on partial data.
const VIEWS = "/politics-country-views.json";
const track = (page: Page) => {
  const seen: string[] = [];
  page.on("request", (r) => { const p = new URL(r.url()).pathname; if (p === VIEWS || p.startsWith("/politics-context/")) seen.push(p); });
  return seen;
};

for (const prefix of ["", "/en"]) {
  test(`an ordinary visit downloads neither file; the comparison loads near the viewport ${prefix || "zh"}`, async ({ page, request }) => {
    const html = await (await request.get(`${prefix}/politics/poland/`)).text();
    expect(html.length).toBeLessThan(300_000);
    expect(html).toContain("KOMITET WYBORCZY PRAWO I SPRAWIEDLIWOŚĆ");
    const seen = track(page);
    await page.goto(`${prefix}/politics/poland/`, { waitUntil: "networkidle" });
    await expect(page.locator("[data-politics-explorer]")).toContainText("KOMITET WYBORCZY PRAWO I SPRAWIEDLIWOŚĆ");
    expect(seen).toEqual([]);
    const section = page.locator("[data-politics-cross-country]");
    await section.scrollIntoViewIfNeeded();
    await expect(section).toHaveAttribute("data-country-views", "ready");
    await expect(section.locator("[data-comparison-picker] select").first()).toHaveValue("germany");
    await expect(page.locator("[data-country-comparison]")).toBeVisible();
    await page.locator("[data-context-disclosure] > summary").click();
    await expect(page.locator("[data-election-macro]")).toBeVisible();
    expect(seen.filter((p) => p === VIEWS)).toHaveLength(1);
    expect(seen.filter((p) => p.startsWith("/politics-context/"))).toEqual(["/politics-context/poland.json"]);
  });
}

test("comparison deep links load the shared views without scrolling and keep the linked selection", async ({ page }) => {
  const seen = track(page);
  await page.goto("/en/politics/slovakia/?compare_country=hungary&compare_election=el-hu-ogy-2026-04-12", { waitUntil: "networkidle" });
  const section = page.locator("[data-politics-cross-country]");
  await expect(section).toHaveAttribute("data-country-views", "ready");
  expect(seen).toEqual([VIEWS]);
  await expect(section.locator("[data-comparison-picker] select").first()).toHaveValue("hungary");
  await expect(page.locator("[data-country-comparison] [data-country-lists='hungary']")).toContainText("141");
});

test("context deep link loads both files before the research workflow runs", async ({ page }) => {
  const seen = track(page);
  await page.goto("/politics/hungary/?context=1&research_q=D", { waitUntil: "networkidle" });
  await expect(page.locator("[data-comparative-research]")).toBeVisible({ timeout: 60000 });
  expect(new Set(seen)).toEqual(new Set([VIEWS, "/politics-context/hungary.json"]));
});

test("failed loads say so without implying missing data, and retry recovers", async ({ page }) => {
  await page.route(`**${VIEWS}`, (route) => route.abort());
  await page.route("**/politics-context/slovakia.json", (route) => route.abort());
  await page.goto("/en/politics/slovakia/?context=1", { waitUntil: "networkidle" });
  const context = page.locator("[data-context-disclosure]");
  await expect(context.locator('[role="alert"]')).toContainText("This does not mean there is no data.");
  await expect(page.locator("[data-context-events]")).toHaveCount(0);
  const cross = page.locator("[data-politics-cross-country]");
  await cross.scrollIntoViewIfNeeded();
  await expect(cross).toHaveAttribute("data-country-views", "error");
  await expect(cross.locator('[role="alert"]')).toContainText("Other countries’ election records could not be loaded.");
  await page.unrouteAll();
  await cross.locator("[data-retry-on-demand]").click();
  await expect(cross).toHaveAttribute("data-country-views", "ready");
  await context.locator("[data-retry-on-demand]").click();
  await expect(page.locator("[data-context-events]")).toBeVisible();
  await expect(context).toHaveAttribute("data-context-data", "ready");
});
