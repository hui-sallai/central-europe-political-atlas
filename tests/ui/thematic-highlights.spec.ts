import { expect, test } from "@playwright/test";

for (const prefix of ["", "/en"]) {
  test(`Selected-country headlines and separate case counts · ${prefix || "zh"}`, async ({page}) => {
    const topic = (theme: string, country = "germany") =>
      page.goto(`${prefix}/workspaces/${theme}/?country=${country}`);
    const metric = (id: string) => page.locator(`[data-theme-metric="${id}"]`);
    await topic("energy_dependency_transition");
    const headline = metric("energy_import_dependency_total");
    await expect(headline).toContainText("66.812% · 2024");
    await expect(metric("energy_import_dependency_gas")).toContainText("91.578% · 2024");
    await expect(metric("renewable_share_overall")).toContainText("22.474% · 2024");
    await expect(page.locator("[data-energy-profile]")).not.toBeVisible();
    await expect(page.locator("[data-theme-case-count]")).toHaveAttribute("href", "#theme-cases");
    await headline.getByRole("link").click();
    await expect(page.locator("[data-energy-value]")).toContainText("66.812%");

    await topic("industrial_policy_strategic_investment");
    await expect(metric("manufacturing_share_gdp")).toContainText("17.7% · 2025");
    await expect(metric("automotive_export_share")).toContainText("19.562% · 2024");
    await topic("eu_funding_development", "serbia");
    await expect(metric("ipa2_serbia_indicative")).toContainText("236.9");
    await expect(metric("ipa2_serbia_total")).toContainText("2014-2020");
    await expect(metric("cohesion_payment_rate")).toHaveCount(0);

    await topic("fdi_production_networks");
    await expect(metric("fdi_inward_position")).toContainText("1,243,466");
    await expect(metric("fdi_inward_flow")).toContainText("65,859");
    await topic("fdi_production_networks", "austria");
    await page.locator("[data-fdi-theme-coverage] select").nth(1).selectOption("2017");
    await expect(metric("fdi_inward_position")).toContainText(prefix ? "Confidential · 2017" : "保密 · 2017");
    await expect(metric("fdi_inward_position")).not.toContainText("208,126");
    await page.locator("[data-clear-thematic-countries]").click();
    await expect(page.locator("[data-theme-highlights]")).toHaveCount(0);
  });
}
