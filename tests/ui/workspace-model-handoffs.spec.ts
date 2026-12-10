import { readFile } from "node:fs/promises";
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
    await expect(calculator).toContainText("65.70");

    await page.goto(prefix + "/workspaces/energy_dependency_transition/?countries=germany");
    await expect(link).toContainText(en ? "Germany" : "德国");
    await link.click();
    await expect(calculator.getByRole("combobox",{name: en ? "Country" : "国家", exact: true})).toHaveValue("germany");
    await calculator.getByLabel(en ? "Customer type" : "用户类型").selectOption("non_household");
    await calculator.getByLabel(en ? "Price change (%)" : "电价变动（%）").fill("35");
    await expect(calculator.locator("[data-cost-change]")).toContainText("98,560.00");
    await expect(calculator.locator("figure")).toContainText("380,160.00");
    const file = page.waitForEvent("download");
    await calculator.getByRole("button", {name:/JSON/}).click();
    const result = JSON.parse(await readFile((await (await file).path())!, "utf8")).result;
    expect(result).toMatchObject({ country:"germany", year:2024, shockPercent:35, sector:"non_household", annualKwh:1_000_000 });
    expect(result.annualCostEur.change).toBeCloseTo(98560, 6);
    await page.reload();
    await expect(calculator.locator("[data-cost-change]")).toContainText("98,560.00");
  });

  test(`regional and fiscal workspaces lead to the results they name ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(prefix + "/workspaces/regional_development/");
    await page.getByRole("link", { name: en ? "Compare regional disparities" : "比较区域发展差异", exact: true }).click();
    await expect(page).toHaveURL(/#convergence-title$/);
    await expect(page.locator('[data-regional-result="hungary"]')).toContainText(/2018: 0.512.*2020: 0.525/);
    await page.locator("[data-convergence-all-countries] > summary").click();
    await expect(page.locator("[data-workspace-convergence] table").first().locator("tbody tr").first()).toBeVisible();

    await page.goto(prefix + "/workspaces/fiscal_macro_conditions/?countries=hungary&from=2016&to=2025");
    const growth = page.getByRole("link", { name: en
      ? "Estimate the relationship between growth and unemployment across ten countries" : "估计十国经济增长与失业率变化的关系", exact: true });
    await growth.click();
    const model = page.locator("#growth-question");
    const result = model.locator("[data-atlas-growth-result]");
    await expect(model).toContainText(en ? "Topic country: Hungary" : "专题国家：匈牙利");
    await expect(result).toContainText("100");
    await expect(result.locator("[data-sample-countries]")).toContainText(en ? "Germany" : "德国");
    await model.locator("summary").click();
    await model.getByRole("checkbox", { name: en ? "Austria" : "奥地利", exact:true }).uncheck();
    await expect(result).toHaveCount(0);
    await model.getByRole("button", { name: en ? "Estimate association" : "估计关联", exact:true }).click();
    await expect(result).toContainText("90");
    expect(new URL(page.url()).searchParams.get("growth_countries")!.split(",")).toHaveLength(9);
    await page.reload();
    await expect(result.locator("[data-sample-countries]")).not.toContainText(en ? "Austria" : "奥地利");
    await expect(result).toContainText("90");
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
