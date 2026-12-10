import { expect, test } from "@playwright/test";

for (const language of ["en", "zh"] as const) {
  const en = language === "en";
  const prefix = en ? "/en" : "";
  const data = prefix + "/data/";
  const selection = "?tab=figaro&geo=HU&series=gvc_dva_share&industry=C29&counterpart=TOTAL&year=2024";

  test(language + " FIGARO explorer restores the research selection, value and sources", async ({ page }) => {
    let requests = 0;
    page.on("request", item => {
      if (new URL(item.url()).pathname.endsWith("/gvc_figaro_observations.json")) requests++;
    });
    await page.goto(data);
    await expect(page.getByRole("navigation", { name: en ? "Data groups" : "数据组" }).getByRole("link", { name: /FIGARO/ })).toBeVisible();
    expect(requests).toBe(0);
    await page.goto(data + selection);
    const panel = page.locator("[data-figaro-explorer]");
    await expect(panel.locator("[data-figaro-value]")).toContainText("24.59");
    await expect(panel.locator("[data-figaro-value]")).toContainText(en ? "first estimate" : "初步估计");
    await panel.getByText(en ? "Source observations for this year" : "本年来源观测", {exact:true}).click();
    await expect(panel).toContainText("naio_10_fgdm:HU:VALUE:C29:TOTAL:THS_EUR:2024");
    await expect(panel).toContainText("naio_10_fgte:HU:VALUE:C29:TOTAL:MIO_EUR:2024");
    expect(requests).toBe(1);
    const year = panel.getByRole("combobox", { name: en ? "Reference year" : "参照年份", exact:true });
    await year.selectOption("2010");
    await expect(page).toHaveURL(/year=2010/);
    await page.goBack();
    await expect(year).toHaveValue("2024");
    await page.reload();
    await expect(panel.locator("[data-figaro-value]")).toContainText("24.59");
    await page.goto(data + "?tab=figaro&geo=RS&series=gvc_partner_exposure_gdp&industry=TOTAL&counterpart=EU27_2020&year=2024");
    await expect(panel.locator("[data-figaro-value]")).toContainText("14.9");
    await page.goto(data + "?tab=figaro&geo=RS&series=gvc_partner_exposure_gdp&industry=TOTAL&counterpart=DE&year=2024");
    await expect(panel.getByRole("alert")).toBeVisible();
    await expect(panel.locator("[data-figaro-value]")).toHaveCount(0);
  });

  test(language + " FIGARO connects country, industry and origin links", async ({ page }) => {
    await page.goto(prefix + "/countries/hungary/#figaro-country");
    const profile = page.locator('[data-figaro-context="country"]');
    await expect(profile.locator("[data-figaro-source]")).toContainText("Eurostat");
    await expect(profile.locator("svg").first()).toBeVisible();
    await expect(profile.getByRole("link").filter({hasText:"%"}).first()).toHaveAttribute("href", /tab=figaro&geo=HU/);

    await page.goto(prefix + "/workspaces/industrial_policy_strategic_investment/?country=hungary#figaro-industry");
    const industry = page.locator('[data-figaro-context="industry"]');
    await expect(industry.getByRole("link", { name: "24.59%", exact:true })).toBeVisible();
    await industry.locator("#figaro-sector-evidence > summary").click();
    const sectors = page.locator("[data-figaro-linked-sectors]");
    await expect(sectors).toContainText("C29_C30");
    await expect(sectors).toContainText("FDI");
    await expect(sectors).toContainText("Comext");

    await industry.getByRole("link", { name: "24.59%", exact: true }).click();
    await expect(page.locator("[data-figaro-value]")).toContainText("24.59");
    await expect(page.locator("[data-figaro-source]")).toContainText("Eurostat");

    await page.goto(prefix + "/models/?tab=run&skill=network_dependency&country=hungary&trade_year=2023#figaro-origins");
    const network = page.locator("[data-figaro-origin-network]");
    await network.getByRole("combobox", {name:en ? "Exporting industry" : "出口行业"}).selectOption("C29");
    await network.getByRole("combobox", {name:en ? "FIGARO reference year" : "FIGARO 参照年份"}).selectOption("2024");
    const row = network.getByRole("row").filter({has:page.getByRole("link", {name:en ? "Germany → Hungary" : "德国 → 匈牙利"})});
    await expect(row).toContainText("17.83");
    await row.getByRole("link").click();
    await expect(page.locator("[data-figaro-value]")).toContainText("17.831");
  });
}
