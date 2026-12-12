import { expect, test } from "@playwright/test";

for (const prefix of ["", "/en"]) {
  const en = prefix === "/en";
  for (const [question, route] of [
    ["growth", "/models/?tab=run&skill=growth-unemployment&growth_from=2017&run=1"],
    ["electricity", "/models/?tab=run&skill=electricity-cost&country=germany&shock=35&run=1"],
    ["elections", "/politics/?election=el-de-bt-2002-09-22&compare=el-de-bt-2021-09-26&comparison_mode=verified"],
  ]) {
    test(`sticky header clears the focused question · ${question} · ${prefix || "zh"}`, async ({ page }) => {
      await page.goto(prefix + "/models/");
      await page.goto(`${prefix}${route}&question=${question}#${question}-question`);
      const target = page.locator("#" + question + "-question");
      await expect(target).toBeFocused();
      const heading = target.getByRole("heading").first();
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect.poll(() => heading.evaluate(h =>
        h.getBoundingClientRect().top >= document.querySelector(".site-header")!.getBoundingClientRect().bottom
      )).toBe(true);
      await page.goBack();
      await expect(page.locator(".analysis-mode-tabs [role=tab]").first()).toHaveAttribute("aria-selected", "true");
      await expect(page).toHaveURL(url => !url.searchParams.has("question"));
    });
  }

  test(`regional history keeps individual years and reports overlap · ${prefix || "zh"}`, async ({page}) => {
    await page.goto(prefix + "/workspaces/regional_development/?countries=hungary,poland&from=2018&to=2025");
    const coverage = page.locator("[data-regional-coverage]");
    await expect(coverage).toContainText(en ? "No shared years" : "没有共同年份");
    await expect(page.locator('[data-regional-result="hungary"]')).toContainText(/2018: 0.512.*2020: 0.525/);
    await page.getByRole("combobox", { name: en ? "Compare with (optional)" : "对比国家（可选）", exact: true }).selectOption("austria");
    await expect(coverage).toContainText(en ? "Shared years in this period" : "所选期间共同年份");
    await expect(coverage).toContainText("2018");
    await expect(page).toHaveURL(url => url.searchParams.get("countries") === "hungary,austria");
    await page.reload();
    await expect(coverage).toContainText(en ? "Austria" : "奥地利");
  });

  test(`map selection and accessible election table · ${prefix || "zh"}`, async ({page, isMobile}) => {
    await page.goto(prefix + "/");
    const de = page.locator(".home-country-selector button").filter({hasText:"DE"});
    await de.focus();
    await de.press("Enter");
    await expect(de).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".home-country-panel h3")).toHaveText(en ? "Germany" : "德国");
    if (isMobile) {
      await page.locator(".home-map-selection").click();
      await expect(page.locator(".home-country-panel h3")).toBeInViewport({ratio:1});
    }
    await page.locator('.home-map-actions a[href*="/politics/germany/"]').click();
    const table = page.locator(".election-history");
    await expect(table.getByRole("columnheader").first()).toHaveCSS("position", "sticky");
    await table.getByRole("button").filter({hasText:"2021"}).first().click();
    await expect(table.locator('button[aria-pressed="true"]')).toContainText("2021");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  });
}
