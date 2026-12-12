import { test, expect } from "@playwright/test";

// The data page no longer inlines the source-provenance manifest or the monthly comparison payload;
// both are served as static JSON built from the same functions and loaded on demand.
for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  test(`data page HTML stays light and monthly comparison loads on demand ${prefix || "zh"}`, async ({ page, request }) => {
    const html = await (await request.get(`${prefix}/data/`)).text();
    expect(html.length).toBeLessThan(2_000_000);
    expect(html).not.toContain("refreshManifest");
    expect(html).not.toContain("comparisonPayload");

    const monthly = page.waitForResponse(r => r.url().endsWith("/monthly-comparison.json") && r.ok());
    await page.goto(`${prefix}/data/?compare_countries=poland,hungary&compare_frequency=monthly&comparison_indicator=monthly:hicp_annual_rate`, { waitUntil: "networkidle" });
    await monthly;
    const ws = page.locator("[data-national-comparison]");
    await expect(ws.locator("[data-load-failures]")).toHaveCount(0);
    await expect(ws.getByRole("combobox", { name: en ? "Indicator" : "指标", exact: true })).toHaveValue("monthly:hicp_annual_rate");
    await expect(ws.locator("[data-comparison-records]")).toBeVisible();
  });

  test(`source provenance loads only when the source-records section opens ${prefix || "zh"}`, async ({ page }) => {
    const requested: string[] = [];
    page.on("request", r => { if (r.url().endsWith("/source-provenance.json")) requested.push(r.url()); });
    await page.goto(`${prefix}/data/`, { waitUntil: "networkidle" });
    expect(requested).toHaveLength(0);
    await page.locator("details.mt-8 > summary").click();
    await expect(page.locator("[data-technical-provenance-export]")).toBeEnabled();
    expect(requested).toHaveLength(1);
    await expect(page.locator("[data-provenance-loading]")).toHaveCount(0);
  });

  test(`failed on-demand loads are reported without claiming missing records ${prefix || "zh"}`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop-1440", "Failure simulation runs under desktop-1440");
    await page.route("**/source-provenance.json", route => route.abort("failed"));
    await page.route("**/monthly-comparison.json", route => route.abort("failed"));
    await page.goto(`${prefix}/data/?compare_countries=poland,hungary`, { waitUntil: "networkidle" });
    const ws = page.locator("[data-national-comparison]");
    await expect(ws.locator("[data-comparison-records]")).toBeVisible();
    await expect(ws.locator("[data-load-failures]")).toHaveCount(0);
    const indicator = ws.getByRole("combobox",{name: en ? "Indicator" : "指标", exact:true});
    await indicator.selectOption("monthly:hicp_annual_rate");
    await expect(ws.locator("[data-load-failures]")).toHaveAttribute("data-load-failures", /monthly-comparison\.json/);
    await expect(ws.locator("#comparison-download .cta-dark")).toBeDisabled();
    await indicator.selectOption("annual:real_gdp_growth");
    await expect(ws.locator("[data-load-failures]")).toHaveCount(0);
    await expect(ws.locator("#comparison-download .cta-dark")).toBeEnabled();
    await page.locator("details.mt-8 > summary").click();
    await expect(page.locator("[data-provenance-load-failed]")).toContainText(en ? "not evidence that the records are missing" : "不表示来源记录不存在");
    await expect(page.locator("[data-technical-provenance-export]")).toBeDisabled();
  });
}
