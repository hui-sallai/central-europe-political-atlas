import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  test(`automatic reference and country colors survive changes · ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(`${prefix}/models/?tab=compare&compare_countries=germany,poland&comparison_indicator=annual:real_gdp_growth&compare_from=1996&compare_to=2025`);
    const panel = page.locator("[data-national-comparison]");
    const reference = panel.getByLabel(en ? "Reference period" : "参照时期", { exact: true });
    const automatic = reference.locator('option[value=""]');
    const summary = panel.locator("[data-summary-reference-period]");
    const series = panel.locator("[data-chart-series=poland]");
    await expect(automatic).toContainText("2025");
    await expect(panel.locator("[data-summary-requested-range]")).toContainText("1996 – 2025");
    await expect(panel.locator("[data-common-periods]")).toContainText("2021–2025");
    await expect(panel.locator("[data-comparison-exclusions]")).toContainText(en ? "Germany" : "德国");
    await expect(series.locator('circle[role="button"]')).toHaveCount(5);
    const color = await series.locator("polyline").first().getAttribute("stroke");
    expect(color).toMatch(/^#[a-f0-9]{6}$/i);

    await reference.selectOption("2021");
    await expect(summary).toContainText("2021");
    await expect(automatic).toContainText("2025");
    await expect(page).toHaveURL(/comparison_period=2021/);
    await page.reload();
    await expect(reference).toHaveValue("2021");
    await expect(automatic).toContainText("2025");
    await reference.selectOption("");
    await expect(summary).toContainText("2025");
    await expect(page).not.toHaveURL(/comparison_period=/);

    const germany = panel.getByRole("checkbox", { name: en ? "Germany" : "德国", exact: true });
    await germany.uncheck();
    await expect(series.locator('circle[role="button"]')).toHaveCount(30);
    await expect(series.locator("polyline").first()).toHaveAttribute("stroke", color!);
    await germany.check();
    await expect(series.locator('circle[role="button"]')).toHaveCount(5);
    await expect(series.locator("polyline").first()).toHaveAttribute("stroke", color!);
  });

  test(`policy-rate CSV separates row and selection eligibility · ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(`${prefix}/models/?tab=compare&compare_countries=hungary,poland&compare_frequency=monthly&comparison_indicator=macro:policy_rate&compare_from=2025-01&compare_to=2025-01&comparison_mode=side_by_side`);
    const panel = page.locator("[data-national-comparison]");
    await expect(panel.locator("[data-exclusion=different_instruments]")).toContainText(en ? "policy instruments" : "政策利率工具");
    await expect(panel.locator("[data-common-periods]")).toContainText("—");
    const button = panel.getByRole("button", { name: en ? "Export actual observations (CSV)" : "导出实际观测（CSV）", exact: true });
    const exported = page.waitForEvent("download");
    await button.click();
    const path = await (await exported).path();
    const csv = await readFile(path!, "utf8");
    const [columns, ...records] = csv.trim().split("\r\n").map(line =>
      Array.from(line.matchAll(/"((?:[^"]|"")*)"/g), match => match[1].replaceAll('""', '"')));
    const rows = records.map(cells => Object.fromEntries(columns.map((key,i) => [key, cells[i]])));
    expect(rows.map(row => row.country)).toEqual(["hungary", "poland"]);
    expect(rows[0].comparison_frame).not.toEqual(rows[1].comparison_frame);
    for (const row of rows) {
      expect(row).toMatchObject({
        period:"2025-01", comparison_mode:"side_by_side", selected_countries:"hungary|poland",
        row_eligible:"true", comparison_eligible:"false", comparison_reason:"different_instruments",
      });
    }
  });
}
