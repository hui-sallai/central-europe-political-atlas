import { readFile } from "node:fs/promises";
import { expect, test, type Locator } from "@playwright/test";

async function download(button: Locator) {
  const pending = button.page().waitForEvent("download");
  await button.click();
  const file = await pending;
  const csv = await readFile(await file.path(), "utf8");
  const [header, ...records] = csv.trim().split("\r\n").map(line =>
    Array.from(line.matchAll(/"((?:[^"]|"")*)"/g), match => match[1].replaceAll('""', '"')));
  return records.map(row => Object.fromEntries(header.map((key, index) => [key, row[index]])));
}

for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  test(`comparison shortcuts and CSV scopes · ${prefix || "zh"}`, async ({ page, isMobile }) => {
    await page.goto(prefix + "/models/?tab=compare&compare_countries=germany,poland&comparison_indicator=annual:real_gdp_growth&compare_from=1996&compare_to=2025&comparison_view=bar&comparison_period=2023");
    const panel = page.locator("[data-national-comparison]");
    const shortcuts = panel.locator("[data-comparison-shortcuts]");
    const filters = panel.getByLabel(en ? "Indicator" : "指标", { exact: true });
    const result = panel.getByRole("button", { name: en ? "Export actual observations (CSV)" : "导出实际观测（CSV）", exact: true });
    const all = panel.getByRole("button", { name: en ? "Export all records in range (CSV)" : "导出所选范围全部明细（CSV）" });
    await expect(result).toHaveAccessibleDescription(/2023 · 2 /);
    await expect(all).toHaveAccessibleDescription(/^35 /);
    if (isMobile) {
      await shortcuts.getByRole("button").click();
      await expect(filters).toBeHidden();
      await expect(panel.locator("[data-active-research-summary]")).toBeVisible();
    }
    await shortcuts.getByRole("link", { name: en ? "Chart" : "图表" }).click();
    await expect(panel.getByRole("figure")).toBeInViewport();
    await shortcuts.getByRole("link", { name: en ? "Records" : "明细" }).click();
    const search = panel.locator("[data-comparison-records] input");
    await expect(search).toBeInViewport();
    await shortcuts.getByRole("link", { name: en ? "Download" : "下载" }).click();
    await expect(result).toBeInViewport();
    const one = await download(result);
    expect(one.map(row => [row.country,row.period])).toEqual([["germany","2023"],["poland","2023"]]);
    if (isMobile) await shortcuts.getByRole("button").click();
    await expect(filters).toHaveValue("annual:real_gdp_growth");
    await panel.getByLabel(en ? "Visualization" : "比较展示", { exact: true }).selectOption("table");
    await search.fill("1996");
    await expect(panel.locator("[data-record-eligible=false]")).toHaveCount(1);
    await expect(panel.locator("[data-detail-scope]")).toBeVisible();
    await expect(result).toHaveAccessibleDescription(/· 10 /);
    const common = await download(result);
    expect(common).toHaveLength(10);
    expect(common.every(row => row.comparison_eligible === "true" && Number(row.period) >= 2021)).toBe(true);
    const history = await download(all);
    expect(history).toHaveLength(35);
    expect(history.filter(row => row.comparison_eligible === "true")).toEqual(common);
    expect(history.find(row => row.period === "1996")).toMatchObject({
      country: "poland", value: "6.1", comparison_eligible: "false", source_url: expect.stringMatching(/^https:/),
    });
    expect(new URL(page.url()).searchParams.get("comparison_period")).toBe("2023");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  });

  test(`all-records CSV retains pending liabilities without substitution · ${prefix || "zh"}`, async ({page}) => {
    await page.goto(prefix + "/data/?compare_countries=poland,serbia&comparison_indicator=annual:fdi_inflow&compare_from=2025&compare_to=2025");
    const panel = page.locator("[data-national-comparison]");
    await expect(panel.getByRole("button", { name: en ? "Export actual observations (CSV)" : "导出实际观测（CSV）" })).toBeDisabled();
    const history = await download(panel.locator('[aria-describedby="comparison-history-scope"]'));
    expect(history.find(row => row.country === "poland")).toMatchObject({
      period: "2025", value: "", status: "pending", comparison_eligible: "false", comparison_reason: "missing_observation",
    });
  });
}
