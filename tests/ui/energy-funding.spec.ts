import { expect, test } from "@playwright/test";

for (const language of ["en", "zh"] as const) {
  const en = language === "en";
  const prefix = en ? "/en" : "";

  test(language + " energy distinguishes unidentified origins and links industrial evidence", async ({page}) => {
    await page.goto(prefix + "/data/?tab=energy&geo=AT&series=gas_supplier_share&category=RU&year=2024");
    const energy = page.locator('[data-research-group="energy"]');
    const value = energy.locator("[data-energy-value]");
    await expect(value).toContainText(en ? "Not identifiable" : "无法识别");
    await expect(energy.locator("[data-energy-gas]")).toContainText("100%");
    await energy.getByRole("combobox", {name: en ? "Reporting country" : "报告国"}).selectOption("HU");
    await expect(value).toContainText("%");
    await expect(page).toHaveURL(/geo=HU/);
    await energy.locator('a[href*="energy_dependency_transition"]').click();
    const workspace = page.locator("#energy-workspace");
    await expect(workspace.locator("[data-energy-prices]")).toContainText("EUR/kWh");
    await workspace.locator("#energy-sectors > summary").click();
    const sectors = workspace.locator("[data-energy-industry]");
    await expect(sectors).toContainText("C22_C23");
    await expect(sectors).toContainText("C24_C25");
    await expect(sectors.locator('a[href*="tab=figaro"][href*="industry=C20"]')).toHaveAttribute("href", /geo=HU.*year=2024/);
  });

  test(language + " EU funding case opens receipts and preserves distinct cohesion stages", async ({page}) => {
    await page.goto(prefix + "/workspaces/eu_funding_development/?country=czechia&case=eu-rrf-funding-stages#eu_funding-case");
    const study = page.locator("#eu_funding-case");
    await expect(study.getByRole("link",{name:"42.4%",exact:true})).toBeVisible();
    await study.getByRole("link",{name:"70.5%",exact:true}).click();
    const group = page.locator('[data-research-group="eu_funding"]');
    const value = group.locator("[data-funding-value]");
    await expect(value).toContainText("70.5");
    await expect(value).toContainText("2025");
    await expect(group.locator("[data-energy-funding-source]")).toContainText("Eurostat");
    const choice = group.getByRole("combobox",{name:en ? "Funding indicator" : "资金指标"});
    await choice.selectOption("cohesion_selection_rate");
    await expect(value).toContainText("2026-08");
    await expect(value).toContainText(en ? "as of acquisition" : "截至采集日");
    await page.goBack();
    await expect(choice).toHaveValue("rrf_received_pc_allocation");
    await expect(value).toContainText("70.5");
  });

  test(language + " Serbia profile keeps shared allocations separate and offers energy history", async ({page}) => {
    await page.goto(prefix + "/countries/serbia/#eu_funding-country");
    const funding = page.locator("#eu_funding-country");
    await expect(funding).toContainText(en ? "not applicable" : "不适用");
    await expect(funding).toContainText("1,539.1");
    await expect(funding.locator('a[href*="series=interreg_shared"]')).toHaveCount(4);
    await page.locator("#energy-country > summary").click();
    const profile = page.locator("#energy-country [data-energy-profile]");
    await expect(profile.locator('a[href*="series=energy_import_dependency_total"]').first()).toHaveAttribute("href", /geo=RS.*year=2024/);
    await expect(profile.locator("svg").first()).toBeVisible();
  });
}
