import { expect, test } from "@playwright/test";

const theme = "fdi_production_networks";
const review = "rs-2026-09-30-ofac-extends-nis-operating-license";

for (const en of [true, false]) {
  const prefix = en ? "/en" : "";
  test(`FDI workspace uses selected countries and the reviewed event register (${en ? "en" : "zh"})`, async ({ page }) => {
    await page.goto(`${prefix}/workspaces/${theme}/?countries=hungary,poland`);
    const coverage = page.locator("[data-fdi-theme-coverage]");
    await expect(coverage.locator("[data-fdi-theme-common]")).toContainText("2017");
    await expect(coverage.locator("[data-fdi-attribution]")).toContainText(en ? "Eurostat bears no responsibility" : "欧盟统计局对此不承担责任");
    await coverage.getByLabel(en ? "Reference year" : "参照年份").selectOption("2017");
    const route = new URL((await coverage.locator("[data-fdi-theme-explorer]").getAttribute("href"))!, page.url());
    expect(route.pathname).toBe(prefix + "/data/");
    expect(route.searchParams.get("fdi_countries")!.split(",").sort()).toEqual(["hungary","poland"]);
    expect(Object.fromEntries(route.searchParams)).toMatchObject({tab:"fdi", fdi_series:"fdi_inward_position", fdi_from:"2017", fdi_to:"2017"});
    await coverage.locator("summary").click();
    await expect(coverage.locator("[data-fdi-theme-country]")).toHaveCount(2);
    await expect(coverage.locator('[data-fdi-theme-country="hungary"] a').last()).toHaveAttribute("href", prefix + "/countries/hungary/#fdi-structure");
    expect(await coverage.evaluate(el => el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
    await coverage.locator("[data-fdi-theme-explorer]").click();
    await expect(page.locator("[data-fdi-explorer]")).toBeVisible();
    const values = page.getByRole("list", {name: en ? "Comparison values" : "对照数值", exact: true});
    await expect(values).toContainText("207,218.3");
    await expect(values).toContainText("203,527");
    await page.goto(`${prefix}/workspaces/${theme}/?country=serbia&event=${review}`);
    const event = page.locator(`[data-theme-event="${review}"]`);
    await expect(event).toHaveAttribute("open", "");
    await expect(event.locator('[data-evidence-class="B"]')).toBeVisible();
    await expect(event.locator('a[href^="https://"]').first()).toHaveAttribute("href", /^https:\/\//);
    await expect(page.locator('[href$="event_indicator_mappings.csv"]')).toHaveAttribute("href", /e3d5da237deaa691c8542843be90a69e1a5e8cf8/);
  });
}


test("the archive preserves the acquisition review and dates its Slovenia coverage update", async ({ page }) => {
  const id = "si-2026-11-06-major-tech-retailer-sold-to-slovenian-big-bang";
  await page.goto(`/en/workspaces/${theme}/?country=slovenia&event=${id}`);
  const event = page.locator(`[data-theme-event="${id}"]`);
  await expect(event.locator('[data-evidence-class="C"]')).toBeVisible();
  await expect(event.locator("summary").first()).toContainText("awaited competition approval");
  await expect(event).toContainText("28 November 2026");
  await expect(event.getByRole("link", {name: /Slovenian outward FDI/})).toHaveAttribute("href", /fdi_series=fdi_outward_flow&fdi_from=2013&fdi_to=2025/);
  await event.getByText("Original review at the earlier data vintage").click();
  await expect(event.getByText(/outward FDI from Slovenia is not held/)).toBeVisible();
});
