import { expect, test } from "@playwright/test";

for (const en of [false, true]) {
  const base = en ? "/en/models/" : "/models/";
  test(`${en ? "English" : "Chinese"} model selection, calculation and validation`, async ({ page }) => {
    await page.goto(base + "?tab=run");
    const method = page.locator('select').filter({ has: page.locator('option[value="electricity-cost"]') });
    await method.selectOption("electricity-cost");
    const form = page.locator("[data-atlas-electricity]");
    const calculate = form.getByRole("button", { name: en ? "Calculate" : "计算", exact: true });
    await calculate.click();
    const change = form.locator("[data-cost-change]");
    await expect(change).toContainText("65.70");
    await expect(form).toContainText("328.50");
    await expect(form).toContainText("394.20");
    await expect(page.locator("[data-unavailable-methods]")).toHaveCount(0);

    await form.getByLabel(en ? "Customer type" : "用户类型").selectOption("non_household");
    await expect(change).toHaveCount(0);
    await calculate.click();
    await expect(change).toContainText("34,280.00");

    const use = form.getByLabel(en ? /Annual use/ : /年用电量/);
    await use.fill("");
    await calculate.click();
    await expect(change).toContainText("34.28/MWh");
    await use.fill("1");
    await calculate.click();
    await expect(form.getByRole("alert")).toBeVisible();
    await expect(change).toHaveCount(0);

    await method.selectOption("growth-unemployment");
    const estimate = page.getByRole("button", { name: en ? "Estimate association" : "估计关联" });
    await estimate.click();
    const result = page.locator("[data-atlas-growth-result]");
    await expect(result).toContainText("−0.010");
    await expect(result).toContainText("−0.075");
    await expect(result).toContainText("+0.056");
    await expect(result).toContainText("100");
    await page.getByLabel(en ? "Start year" : "起始年份").selectOption("2017");
    await expect(result).toHaveCount(0);
    await estimate.click();
    await expect(result).toContainText("90");
    await page.getByLabel(en ? "Start year" : "起始年份").selectOption("2024");
    await estimate.click();
    await expect(page.getByRole("alert").filter({ hasText: "8" })).toBeVisible();
    await expect(result).toHaveCount(0);

    await method.selectOption("composite_indicators");
    await expect(estimate).toHaveCount(0);
    await expect(page).toHaveURL(/skill=composite_indicators/);
  });
}

test("direct link preserves country and recovers after an unavailable input file", async ({ page }) => {
  const path = "**/atlas-model-data/electricity-cost.json";
  await page.route(path, route => route.abort());
  await page.goto("/en/models/?tab=run&skill=electricity-cost&country=poland");
  await expect(page.getByRole("button", { name: "Retry", exact: true })).toBeVisible();
  await page.unroute(path);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator("[data-atlas-electricity]").getByLabel("Country")).toHaveValue("poland");
  await page.reload();
  await expect(page.locator("[data-atlas-electricity]").getByLabel("Country")).toHaveValue("poland");
});
