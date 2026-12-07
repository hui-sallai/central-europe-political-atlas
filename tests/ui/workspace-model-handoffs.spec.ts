import { expect, test } from "@playwright/test";

for (const prefix of ["", "/en"]) {
  const en = prefix === "/en";
  test(`energy research opens the electricity calculation for its named country ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(prefix + "/workspaces/energy_dependency_transition/?countries=poland,serbia");
    const link = page.locator("[data-theme-electricity-model]");
    await expect(link).toContainText(en ? "Poland" : "波兰");
    await expect(link).toHaveAttribute("href", /skill=electricity-cost&country=poland/);
    await page.getByRole("checkbox", { name: en ? "Poland" : "波兰", exact: true }).uncheck();
    await expect(link).toContainText(en ? "Serbia" : "塞尔维亚");
    await link.click();
    const calculator = page.locator("[data-atlas-electricity]");
    await expect(calculator.getByRole("combobox", { name: en ? "Country" : "国家", exact: true })).toHaveValue("serbia");
    await calculator.locator('button[type="submit"]').click();
    await expect(calculator).toContainText("65.70");
  });

  test(`regional and fiscal workspaces lead to the results they name ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(prefix + "/workspaces/regional_development/");
    await page.getByRole("link", { name: en ? "Compare regional disparities" : "比较区域发展差异", exact: true }).click();
    await expect(page).toHaveURL(/#convergence-title$/);
    await expect(page.locator("[data-workspace-convergence] table").first().locator("tbody tr").first()).toBeVisible();

    await page.goto(prefix + "/workspaces/fiscal_macro_conditions/");
    const growth = page.getByRole("link", { name: en
      ? "Estimate the relationship between growth and unemployment across ten countries" : "估计十国经济增长与失业率变化的关系", exact: true });
    await growth.click();
    await page.getByRole("button", { name: en ? "Estimate association" : "估计关联", exact: true }).click();
    await expect(page.locator("[data-atlas-growth-result]")).toContainText("100");
  });
}

test("English comparison sorts shown names and keeps missing scores below observed scores", async ({ page }) => {
  await page.goto("/en/models/?tab=compare");
  const summary = page.getByText("Compare published model scores and methods", { exact: true });
  await summary.click();
  const board = summary.locator("..");
  const tabs = board.getByRole("tab");
  await expect(tabs).toHaveCount(4);
  for (const tab of await tabs.all()) {
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(board.getByRole("heading", { name: "Model overview" }).locator("..")).not.toHaveText(/\p{Script=Han}/u, { useInnerText: true });
  }
  const table = board.locator("table.research-data-table");
  const industrial = table.locator("thead button").last();
  for (let i = 0; i < 2; i++) {
    await industrial.click();
    await expect(table.locator("tbody tr").last().locator("td").last()).toHaveText("—");
    await expect(table.locator("tbody tr").first().locator("td").last()).not.toHaveText("—");
  }
  const names = table.locator("thead button").first();
  await names.click();
  await names.click();
  await expect(table.locator("tbody tr").first().locator("td").first()).toHaveText("Austria");
  await board.locator("select").selectOption("name");
  await expect(board.locator("ol li").first().locator("p").first()).toHaveText("Austria");
});
