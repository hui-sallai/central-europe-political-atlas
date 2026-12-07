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
    const chart = funding.locator('svg[data-chart="research-time-series"]');
    await expect(chart).toBeVisible();
    await expect(chart.getByRole("button")).toHaveCount(7);
    await expect(chart.getByRole("button", {name:/2020: 236.9/})).toHaveAttribute("r", "7");
    await chart.getByRole("button", { name: /2019: 229.4/ }).click();
    await expect(funding.locator("[data-answer-sentence]")).toContainText(/2019.*229.4/);
    await chart.getByRole("button", { name: /2019: 229.4/ }).press("ArrowRight");
    await expect(funding.locator("[data-answer-sentence]")).toContainText(/2020.*236.9/);
    await funding.getByRole("combobox", { name: en ? "Reporting period" : "报告期", exact: true }).selectOption("2019");
    await expect(chart.getByRole("button", {name:/2019: 229.4/})).toHaveAttribute("r", "7");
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
    await expect(form.locator("[data-answer-sentence]")).toContainText(en ? "France" : "法国");
    await form.getByLabel(en ? "Export year" : "出口年份").selectOption("2024");
    await form.getByRole("spinbutton").fill("-10");
    await expect(form.locator("[data-alternative-result]")).toContainText("12,051,139,072.366");
    await page.reload();
    await expect(form.getByRole("spinbutton")).toHaveValue("-10");
    await expect(heading).toContainText(en ? "France" : "法国");
    await expect(form.locator("[data-answer-sentence]")).toContainText(en ? "France" : "法国");
    await expect(form.locator("[data-alternative-result]")).toContainText("12,051,139,072.366");
    await expect(form.locator('[data-axis-title="x"]')).toContainText(en ? "France" : "法国");
    await expect(form.locator("a[download]")).toHaveAttribute("download", "german-export-exposure-2024-france.csv");
  });

  test(`focused HICP and industry assumptions update the displayed point and CSV · ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(prefix + "/models/?tab=run&skill=serbia-hicp-index&country=serbia&question=prices&period=2026-08&shock=1#prices-question");
    const hicp = page.locator("#prices-question");
    await hicp.getByRole("spinbutton").fill("1.5");
    await expect(hicp.locator("[data-answer-sentence]")).toContainText("165.82205");
    await expect(hicp.locator("circle title")).toContainText("1.5：165.822");
    expect(decodeURIComponent((await hicp.locator("a[download]").getAttribute("href"))!)).toContain("165.82205");
    await page.goto(prefix + "/scenarios/?scenario=energy_price_shock&country=poland&question=industry&shock=30#industry-question");
    const industry = page.locator("[data-scenario-workbench]");
    await industry.getByRole("spinbutton").fill("0");
    await expect(industry.locator("[data-answer-sentence]")).toContainText(en ? "matches the 2024 baseline" : "与2024 年基线相同");
    const score = await industry.locator("[data-scenario-result] .metric-number").innerText();
    expect(score.split(" → ")[0]).toBe(score.split(" → ")[1].split(" /")[0]);
    await expect(industry.locator('circle title')).toContainText("0：" + score.split(" → ")[0]);
    expect(decodeURIComponent((await industry.locator("a[download]").getAttribute("href"))!)).toContain("industrial_electricity_price");
  });

  test(`unfocused saved run=0 links still wait for manual calculation · ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(prefix + "/models/?skill=german-export-exposure&partner=france&shock=-10&year=2024&run=0");
    const form = page.locator("[data-atlas-german-exports]");
    await expect(form.getByRole("spinbutton")).toHaveValue("-10");
    await expect(form.locator("[data-alternative-result]")).toHaveCount(0);
    await form.getByRole("button", { name: en ? "Calculate" : "计算", exact: true }).click();
    await expect(form.locator("[data-alternative-result]")).toContainText("12,051,139,072.366");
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
