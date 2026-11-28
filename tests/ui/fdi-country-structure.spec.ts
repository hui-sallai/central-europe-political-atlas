import { expect, test } from "@playwright/test";

for (const prefix of ["", "/en"]) {
  test(`country FDI figures retain source, year and reporting basis ${prefix || "zh"}`, async ({ page }) => {
    const en = Boolean(prefix);
    await page.goto(prefix + "/countries/hungary/#fdi-structure");
    const section = page.locator("#fdi-structure");
    const ratios = section.getByRole("table").first();
    await expect(ratios).toContainText("2025");
    for (const [series, expected] of [
      ["fdi_inward_position_pct_gdp", "89.4%"], ["fdi_inward_position_pct_gdp_nspe", "53.1%"],
      ["fdi_outward_position_pct_gdp", "59.7%"], ["fdi_outward_position_pct_gdp_nspe", "22.4%"],
    ]) {
      const value = ratios.locator(`a[href*="fdi_series=${series}&"]`);
      await expect(value).toContainText(expected);
      await expect(value).toHaveAttribute("href", prefix + `/data/?tab=fdi&fdi_countries=hungary&fdi_series=${series}&fdi_from=2025&fdi_to=2025`);
      const cell = ratios.getByRole("cell").filter({ has: page.getByRole("link", { name: new RegExp(expected) }) });
      await expect(cell).toContainText(en ? "2025 · Published" : "2025 · 已发布");
      await expect(cell.getByRole("link", { name: /Eurostat/ })).toHaveAttribute("href", /^https:\/\/ec.europa.eu\/eurostat\/api\/.+\/bop_fdi6_ind\?/);
    }

    await section.locator("summary").first().click();
    const direction = section.getByLabel(en ? "Investment direction" : "投资方向");
    await direction.selectOption("outward");
    await expect(section.locator('a[href*="fdi_series=fdi_outward_flow_reinvested_earnings&"]')).toContainText(en ? "million EUR" : "百万欧元");

    await section.locator("summary").nth(1).click();
    const kind = section.getByRole("combobox", { name: en ? "Breakdown" : "分组口径", exact: true });
    const year = section.getByLabel(en ? "Reference year" : "参考年");
    const detail = section.locator("details").nth(1);
    for (const [group, label, value] of [
      ["immediate", en ? "Germany" : "德国", "16,829.8"],
      ["ultimate", en ? "Germany" : "德国", "23,402.9"],
      ["activity", en ? "Manufacturing" : "制造业", "50,932.9"],
    ]) {
      await kind.selectOption(group);
      await year.selectOption("2024");
      const row = detail.getByRole("row").filter({ has: page.getByRole("rowheader", { name: label, exact: true }) });
      await expect(row).toContainText(value);
      await expect(row).toContainText(en ? "2024 · Published" : "2024 · 已发布");
      await expect(row.getByRole("link", { name: /Eurostat/ })).toHaveAttribute("href", /\/bop_fdi6_pos\?/);
    }
    expect(await section.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  });
}

test("Austrian SPE ratios, Serbian scope and missing ultimate-investor coverage", async ({ page }) => {
  await page.goto("/en/countries/austria/#fdi-structure");
  const panel = page.locator("#fdi-structure");
  await expect(panel.getByRole("checkbox")).toBeChecked();
  const ratios = panel.getByRole("table").first();
  await expect(ratios).toContainText("40.5% of GDP");
  await expect(ratios).toContainText("40.1% of GDP");
  await expect(ratios).toContainText("57.5% of GDP");
  await expect(ratios).toContainText("56.1% of GDP");

  await page.goto("/en/countries/serbia/#fdi-structure");
  await expect(panel).toContainText("National Bank of Serbia");
  await panel.locator("summary").nth(1).click();
  await panel.getByRole("combobox", { name: "Breakdown", exact: true }).selectOption("ultimate");
  await expect(panel).toContainText("No published values for this country and breakdown.");
});
