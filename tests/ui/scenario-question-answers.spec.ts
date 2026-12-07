import { expect, test } from "@playwright/test";

for (const prefix of ["", "/en"]) {
  const en = prefix === "/en";
  test(`Serbia's funding question opens the selected indicative allocation · ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(prefix + "/scenarios/?country=serbia&scenario=eu_funds_delay&shock=3&run=1");
    const gap = page.locator("[data-scenario-gap]");
    await gap.getByRole("link", { name: en ? "View pre-accession aid allocations" : "查看入盟前援助分配额", exact: true }).click();
    const funding = page.locator('[data-funding-research="explorer"]');
    await expect(funding.getByRole("heading", { name: en ? "View pre-accession aid allocations" : "查看入盟前援助分配额" })).toBeVisible();
    await expect(funding.locator("[data-answer-sentence]")).toContainText(/2020.*236\.9/);
    const chart = funding.locator('svg[data-chart="research-time-series"][role="group"]');
    await expect(chart).toBeVisible();
    await expect(chart.getByRole("button")).toHaveCount(7);
    await chart.getByRole("button", { name: /2019: 229\.4/ }).click();
    await expect(funding.locator("[data-interactive-series] [aria-live]")).toContainText(/2019: 229\.4/);
    await funding.getByRole("combobox", { name: en ? "Reporting period" : "报告期", exact: true }).selectOption("2019");
    await page.reload();
    await expect(funding.locator("[data-answer-sentence]")).toContainText(/2019.*229\.4/);
    await expect(funding.locator("[data-funding-value]")).toContainText("229.4");
    await expect(funding.getByRole("combobox", { name: en ? "Reporting period" : "报告期", exact: true })).toHaveValue("2019");
  });

  test(`German export question follows the actual foreign market, chart and download · ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(prefix + "/scenarios/?country=germany&scenario=germany_demand_slowdown&shock=-5&run=1");
    const gap = page.locator("[data-scenario-gap]");
    await gap.getByRole("link", { name: en ? /US purchases/ : /美国/ }).click();
    const form = page.locator("[data-atlas-german-exports]");
    const heading = form.getByRole("heading", { level: 2 });
    await expect(heading).toContainText(en ? "the United States" : "美国");
    await expect(form.locator("[data-answer-sentence]")).toContainText(/0\.46865%/);
    await form.getByLabel(en ? "Export destination" : "出口目的地").selectOption("france");
    await expect(heading).toContainText(en ? "France" : "法国");
    await expect(form.locator("[data-answer-sentence]")).toHaveCount(0);
    await form.getByLabel(en ? "Export year" : "出口年份").selectOption("2024");
    await form.getByRole("spinbutton").fill("-10");
    await form.getByRole("button", { name: en ? "Calculate" : "计算", exact: true }).click();
    await page.reload();
    await expect(form.getByRole("spinbutton")).toHaveValue("-10");
    await expect(heading).toContainText(en ? "France" : "法国");
    await expect(form.locator("[data-answer-sentence]")).toContainText(en ? "France" : "法国");
    await expect(form.locator("[data-alternative-result]")).toContainText("12,051,139,072.366");
    await expect(form.locator('[data-axis-title="x"]')).toContainText(en ? "France" : "法国");
    await expect(form.locator("a[download]")).toHaveAttribute("download", "german-export-exposure-2024-france.csv");
  });

  test(`the budget scenario identifies the pressure score before calculation · ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(prefix + "/scenarios/?country=poland&scenario=eu_funds_delay");
    const scenario = page.locator("[data-scenario-workbench]");
    await expect(scenario.locator("option:checked").last()).toContainText(en ? "fiscal pressure score" : "财政压力评分");
    await scenario.getByRole("button", {name: en ? "Run scenario analysis" : "运行情景分析"}).click();
    await expect(scenario.locator("[data-answer-sentence]")).toContainText(en ? "Poland" : "波兰");
    await expect(scenario.getByRole("img").first()).toBeVisible();
    const csv = decodeURIComponent((await scenario.locator("a[download]").getAttribute("href"))!);
    expect(csv).toContain("fiscal_pressure");
    expect(csv).toContain("fiscal_balance_gdp");
  });
}
