import { expect, test } from "@playwright/test";

for (const en of [false, true]) {
  const base = en ? "/en/models/" : "/models/";
  test(`${en ? "English" : "Chinese"} model selection, calculation and validation`, async ({ page }) => {
    await page.goto(base + "?tab=run");
    const method = page.locator('select').filter({ has: page.locator('option[value="electricity-cost"]') });
    await method.selectOption("electricity-cost");
    const form = page.locator("[data-atlas-electricity]");
    await expect(form.locator("h2")).toContainText(en ? "household electricity bill in Serbia" : "塞尔维亚居民用户的全年电费");
    const answer = form.locator("[data-model-answer]");
    await expect(answer).toContainText("3,000 kWh");
    await expect(answer).toContainText("328.50");
    await expect(answer).toContainText("394.20");
    const change = form.locator("[data-cost-change]");
    await expect(change).toContainText("65.70");
    await expect(form).toContainText("328.50");
    await expect(form).toContainText("394.20");
    await expect(page.locator("[data-unavailable-methods]")).toHaveCount(0);

    await form.getByLabel(en ? "Customer type" : "用户类型").selectOption("non_household");
    await expect(change).toContainText("34,280.00");

    const use = form.getByLabel(en ? /Annual use/ : /年用电量/);
    await use.fill("");
    await expect(change).toContainText("34.28/MWh");
    await expect(form.locator("h2")).toContainText(en ? "one MWh of non-household electricity" : "非居民用电调价后每 MWh");
    await expect(answer).toContainText("171.40/MWh");
    await expect(answer).toContainText("205.68/MWh");
    await use.fill("1");
    await expect(form.getByRole("alert")).toBeVisible();
    await expect(change).toHaveCount(0);

    await method.selectOption("growth-unemployment");
    const estimate = page.getByRole("button", { name: en ? "Estimate association" : "估计关联" });
    const result = page.locator("[data-atlas-growth-result]");
    await expect(result).toContainText("−0.010");
    await expect(result).toContainText("−0.075");
    await expect(result).toContainText("+0.056");
    await expect(result).toContainText("100");
    await expect(result.locator("[data-model-answer]")).toContainText("−0.010");
    await expect(result.locator("[data-model-answer]")).toContainText(en ? "direction uncertain" : "关联方向尚不确定");
    await page.getByLabel(en ? "Start year" : "起始年份").selectOption("2017");
    await expect(result).toHaveCount(0);
    await estimate.click();
    await expect(result).toContainText("90");
    await expect(result).toContainText("−0.023");
    await expect(result).toContainText("[−0.103, +0.056]");
    await page.reload();
    await expect(result).toContainText("90");
    await page.goBack();
    await expect(result).toContainText("100");
    await expect(page.getByLabel(en ? "Start year" : "起始年份")).toHaveValue("2016");
    await page.goForward();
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
