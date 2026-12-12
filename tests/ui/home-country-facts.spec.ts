import { expect, test } from "@playwright/test";

for (const prefix of ["", "/en"]) {
  test(`home map updates dated annual figures and election coverage ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(`${prefix}/?country=germany`);
    const panel = page.locator("#selected-country");
    const gdp = panel.locator('[data-home-indicator="real_gdp_growth"]');
    const prices = panel.locator('[data-home-indicator="hicp_inflation"]');
    const election = panel.locator("[data-home-election]");
    const select = (code: string) => page.locator(".home-country-selector")
      .getByRole("button", { name: code, exact: true }).press("Enter");

    await expect(gdp.locator("dd")).toHaveText(["2025", "0.2%"]);
    await expect(prices.locator("dt")).toContainText("HICP");
    await expect(prices.locator("dd")).toHaveText(["2025", "2.3%"]);
    await expect(panel).toContainText(prefix ? "Eurostat" : "欧盟统计局");
    await expect(election.locator("time")).toHaveText(["2025-02-23"]);

    await select("RS");
    await expect(gdp.locator("dd")).toHaveText(["2025", "2.0%"]);
    await expect(prices.locator("dd")).toHaveText([prefix ? "No annual data" : "暂无年度数据"]);
    await expect(prices.locator("time")).toHaveCount(0);
    await select("CZ");
    await expect(election.locator("time")).toHaveText(["2025-10-03", "2025-10-04"]);
    await select("RO");
    await expect(page).toHaveURL(/country=romania/);
    await page.reload();
    await expect(election).toContainText(prefix ? "Registry date awaiting confirmation" : "登记日期待核实");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
