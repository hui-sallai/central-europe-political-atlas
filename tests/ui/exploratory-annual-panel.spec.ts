import { expect, test } from "@playwright/test";
import { EXPLORATORY_PANEL_APPROVED } from "../../src/lib/exploratoryAnnualData";

for (const language of ["en", "zh"] as const) {
  const en = language === "en";
  const path = en ? "/en/models/" : "/models/";
  const url = path + "?tab=run&skill=panel_econometrics&panel_layer=exploratory";

  test(language + " production panel reports the joint sample and restores a custom selection", async ({page}) => {
    await page.goto(url + "&panel_preset=production");
    const panel = page.locator("[data-exploratory-annual-panel]");
    await expect(panel.locator("[data-complete-count]")).toHaveText("68");
    await panel.locator("[data-panel-coverage] summary").click();
    await expect(panel.locator("[data-panel-coverage] tbody tr")).toHaveCount(10);
    const run = panel.getByRole("button", {name:en ? "Estimate exploratory association" : "估计探索性关联"});
    if (EXPLORATORY_PANEL_APPROVED) {
      await run.click();
      await expect(panel.locator("[data-exploratory-result] tbody tr")).toHaveCount(2);
      await expect(panel.locator("[data-exploratory-result]")).toContainText(en ? "degrees of freedom" : "自由度");
    } else {
      await expect(run).toBeDisabled();
      await expect(panel.getByRole("status")).toContainText(en ? "awaits approval" : "待批准");
    }
    await panel.getByLabel(en ? "Last year" : "结束年份").selectOption("2016");
    await expect(panel.locator("[data-exploratory-result]")).toHaveCount(0);
    const country = panel.getByRole("checkbox", { name:en ? "Hungary" : "匈牙利", exact:true });
    await country.uncheck();
    const href = await panel.getByRole("link",{name:en ? "Link to this selection" : "当前设定的研究链接"}).getAttribute("href");
    expect(href).toContain("panel_to=2016");
    await page.goto(path + href);
    await expect(panel.getByLabel(en ? "Last year" : "结束年份")).toHaveValue("2016");
    await expect(country).not.toBeChecked();
  });

  test(language + " energy preset exposes units, sources and country-year coverage", async ({page}) => {
    await page.goto(url + "&panel_preset=energy");
    const panel = page.locator("[data-exploratory-annual-panel]");
    await expect(panel.getByRole("combobox",{name: en ? "Outcome" : "结果变量", exact:true})).toHaveValue("industrial_output_growth");
    await panel.getByText(en ? "Series definitions, units and sources" : "序列定义、单位与来源",{exact:true}).click();
    await expect(panel.locator("dl a").first()).toHaveAttribute("href",/^https:\/\//);
    await panel.getByText(en ? "Country-year values and source flags" : "各国年度数值与来源标记",{exact:true}).click();
    await panel.getByRole("combobox",{name: en ? "Inspect country" : "查看国家",exact:true}).selectOption("hungary");
    const values = panel.getByRole("region",{name:en ? "Selected annual values" : "选定年度数值"});
    await expect(values.locator("tbody tr")).toHaveCount(9);
    if (EXPLORATORY_PANEL_APPROVED) {
      await panel.getByRole("button",{name:en ? "Estimate exploratory association" : "估计探索性关联"}).click();
      await expect(panel.locator("[data-exploratory-result] tbody tr")).toHaveCount(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
    await page.goto(url + "&panel_preset=unknown");
    await expect(page.getByRole("alert").filter({hasText:en ? "unsupported selection" : "不支持的参数"})).toBeVisible();
  });
}

for (const [prefix, theme, preset] of [
  ["", "industrial_policy_strategic_investment", "production"],
  ["/en", "energy_dependency_transition", "energy"],
  ["/en", "fdi_production_networks", "production"],
]) {
  test(theme + " workspace hands its country selection to the annual panel", async ({page}) => {
    await page.goto(prefix + "/workspaces/" + theme + "/?countries=hungary,poland");
    const link = page.locator('a[href*="panel_layer=exploratory"]');
    await expect(link).toHaveAttribute("href", /panel_countries=hungary%2Cpoland/);
    await link.click();
    await expect(page).toHaveURL(new RegExp("panel_preset=" + preset));
    const panel = page.locator("[data-exploratory-annual-panel]");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("checkbox", {name: prefix ? "Hungary" : "匈牙利", exact:true})).toBeChecked();
  });
}

for (const prefix of ["", "/en"]) {
  test(`a single-country energy topic identifies the actual multi-country regression sample · ${prefix || "zh"}`, async ({page}) => {
    await page.goto(prefix + "/workspaces/energy_dependency_transition/?country=germany");
    await expect(page.getByRole("checkbox", { name:prefix ? "Germany" : "德国", exact:true })).toBeChecked();
    await page.locator("[data-theme-panel-link]").click();
    const panel = page.locator("[data-exploratory-annual-panel]");
    const sample = panel.locator("[data-panel-sample-countries]");
    await expect(sample).toContainText(prefix ? "Germany" : "德国");
    await expect(sample).toContainText(prefix ? "Poland" : "波兰");
    await expect(panel.locator("[data-complete-count]")).not.toHaveText("0");
    const inspected = panel.getByRole("checkbox", {name:prefix ? "Germany" : "德国", exact:true});
    await inspected.uncheck();
    await expect(sample).not.toContainText(prefix ? "Germany" : "德国");
  });
}
