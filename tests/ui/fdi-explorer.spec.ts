import { test, expect, type Locator } from "@playwright/test";

async function commonYears(panel: Locator, expected: number[]) {
  const options = panel.locator("[data-fdi-reference-year] option");
  await expect(options).toHaveText(expected.map(String));
}

for (const en of [true, false]) {
  const path = en ? "/en/data/" : "/data/";
  const language = en ? "English" : "Chinese";
  test(language + " FDI entry, common years and individual histories", async ({ page }) => {
    const fdiRequests: string[] = [];
    page.on("request", request => {
      if (request.url().endsWith("/research-data/fdi_observations.json")) fdiRequests.push(request.url());
    });
    await page.goto(path);
    const nav = page.getByRole("navigation", { name: en ? "Data groups" : "数据组" });
    await expect(nav).toBeVisible();
    expect(fdiRequests).toHaveLength(0);
    await nav.getByRole("link", { name: /FDI/ }).click();
    const panel = page.locator("[data-fdi-explorer]");
    await panel.getByRole("button", { name: en ? "Select all countries" : "选择全部国家" }).click();
    const series = panel.getByLabel(en ? "FDI series" : "FDI 序列", { exact: true });
    await commonYears(panel, [2013, 2014, 2015, 2025]);
    await series.selectOption("fdi_outward_position");
    await commonYears(panel, [2013, 2014, 2015, 2025]);
    await series.selectOption("fdi_inward_flow");
    await commonYears(panel, [2013, 2014, 2015, 2016, 2022, 2024, 2025]);
    await series.selectOption("fdi_outward_flow");
    await commonYears(panel, [2013, 2014, 2015, 2016, 2022, 2025]);
    await series.selectOption("fdi_inward_position_pct_gdp");
    await commonYears(panel, [2025]);
    await panel.getByLabel(en ? "Entity coverage" : "实体范围").selectOption("NSPE");
    await series.selectOption("fdi_inward_position_pct_gdp_nspe");
    await expect(panel.locator("[data-fdi-reference-year]")).toBeDisabled();
    await expect(panel.locator("[data-fdi-common-years]")).toContainText(en ? "No common published year" : "没有所有所选国家均已公布的年份");
    const history = panel.locator('[data-fdi-history="fdi_inward_position_pct_gdp_nspe"]');
    await history.locator("summary").click();
    await expect(history.locator('[data-fdi-row="hungary:2025"]')).toContainText("53.1");
    await page.reload();
    await expect(series).toHaveValue("fdi_inward_position_pct_gdp_nspe");
    await expect(panel.locator("fieldset input:checked")).toHaveCount(10);
  });

  test(language + " FDI subset, confidential status and separate frameworks", async ({ page }) => {
    await page.goto(path + "?tab=fdi&fdi_countries=hungary,poland&fdi_series=fdi_inward_position&fdi_from=2012&fdi_to=2017");
    const panel = page.locator("[data-fdi-explorer]");
    await commonYears(panel, [2013, 2014, 2015, 2016, 2017]);
    await expect(panel.locator("[data-fdi-framework-break]")).toContainText("2013");
    const reference = panel.locator('[data-fdi-history="fdi_inward_position_bmd3"]');
    const modern = panel.locator('[data-fdi-history="fdi_inward_position"]');
    await expect(reference.getByRole("group").first()).toBeVisible();
    await expect(modern.getByRole("group").first()).toBeVisible();
    const oldLabels = await reference.locator("circle[role=button]").evaluateAll(nodes => nodes.map(n => n.getAttribute("aria-label") ?? ""));
    const newLabels = await modern.locator("circle[role=button]").evaluateAll(nodes => nodes.map(n => n.getAttribute("aria-label") ?? ""));
    expect(oldLabels.length).toBeGreaterThan(0);
    expect(oldLabels.every(label => label.includes("2012"))).toBeTruthy();
    expect(newLabels.every(label => !label.includes("2012:") && !label.includes("2012："))).toBeTruthy();
    await panel.getByRole("checkbox", { name: en ? "Austria" : "奥地利", exact: true }).check();
    await expect(panel.locator("[data-fdi-reference-year] option[value='2017']")).toHaveCount(0);
    await modern.locator("summary").click();
    const withheld = modern.locator('[data-fdi-row="austria:2017"]');
    await expect(withheld).toContainText(en ? "Confidential" : "保密");
    await expect(withheld.locator("td").nth(1)).toHaveText("—");
    await expect(withheld.locator("[title]")).toHaveAttribute("title", en ? /Confidential/ : /保密/);
    await expect(modern.locator("circle[role=button]").filter({ has: page.locator("title", { hasText: en ? "Austria · 2017" : "奥地利 · 2017" }) })).toHaveCount(0);
  });

  test(language + " FDI 2023 vintages and liabilities definition", async ({ page }) => {
    await page.goto(path + "?tab=fdi&fdi_countries=hungary&fdi_series=fdi_dire_liabilities_flow&fdi_from=2023&fdi_to=2023");
    const panel = page.locator("[data-fdi-explorer]");
    const summary = panel.getByRole("list", { name: en ? "Comparison values" : "对照数值" });
    await expect(summary).toContainText("−62,728.1");
    await expect(panel).toContainText(en ? "net incurrence of liabilities" : "负债净发生额");
    await panel.getByLabel(en ? "FDI series" : "FDI 序列", { exact: true }).selectOption("fdi_inward_flow");
    await expect(summary).toContainText("−35,093.7");
    await page.goto(path + "?compare_countries=hungary&comparison_indicator=annual:fdi_inflow&comparison_period=2023&comparison_mode=side_by_side");
    const annual = page.locator("[data-national-comparison]");
    await expect(annual.locator("[data-comparison-value]")).toHaveText(/[-−]63,063.9/);
    await expect(annual.locator('option[value="annual:fdi_inflow"]')).toContainText(en ? "FDI inflow (liabilities basis)" : "FDI 流入（负债口径）");
  });
}
