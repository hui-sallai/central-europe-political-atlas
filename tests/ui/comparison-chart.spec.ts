import { expect, test } from "@playwright/test";
import type { MonthlyPayload } from "../../src/lib/monthlyComparison";

for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  test(`country lines compare one calendar month without filling gaps ${prefix || "zh"}`, async ({ page, isMobile }) => {
    const countries = ["hungary", "poland", "germany"];
    const expected = new Map<string, number>();
    await page.route("**/monthly-comparison.json", async route => {
      const payload: MonthlyPayload = await (await route.fetch()).json();
      // One unavailable country invalidates the shared month, including for the other two lines.
      payload.rows = payload.rows.filter(([, country, indicator, date, value]) => {
        if (indicator !== "hicp_annual_rate") return true;
        if (date === "2025-02" && value !== null) expected.set(country, value);
        return !(country === "poland" && date === "2025-03");
      });
      await route.fulfill({ json: payload });
    });
    await page.goto(`${prefix}/data/?compare_countries=${countries.join(",")}&compare_frequency=monthly&comparison_indicator=monthly:hicp_annual_rate&compare_from=2025-01&compare_to=2025-05&comparison_period=2025-04`);
    const panel = page.locator("[data-national-comparison]");
    const chart = panel.locator("[data-interactive-series]").first();
    const plot = chart.locator("svg[data-chart]");
    const date = chart.getByRole("combobox", { name: en ? "Inspect date" : "查看时期" });
    await expect(date).toHaveValue("2025-04");
    await expect(chart.locator("[data-chart-legend] button")).toHaveCount(3);
    await expect(plot.locator("[data-chart-series=poland] polyline")).toHaveCount(2);
    await plot.scrollIntoViewIfNeeded();
    const { x, y, labelsFit } = await plot.evaluate(svg => {
      const bounds = svg.getBoundingClientRect();
      const axis = svg.querySelector('[data-axis="x"]')!.getBoundingClientRect();
      const ticks = Array.from(svg.querySelectorAll("[data-tick] text"), tick => tick.getBoundingClientRect());
      return {
        x: axis.left + axis.width / 4 - bounds.left, y: bounds.height / 5,
        labelsFit: bounds.right <= innerWidth && ticks.every(tick => tick.left >= bounds.left && tick.right <= bounds.right),
      };
    });
    expect(labelsFit).toBe(true);
    if (isMobile) await plot.tap({ position: { x, y } });
    else await plot.hover({ position: { x, y } });
    await expect(date).toHaveValue("2025-02");
    for (const id of countries) {
      expect(expected.has(id)).toBe(true);
      await expect(chart.locator(`[data-chart-value=${id}]`)).toHaveText(String(expected.get(id)).replace("-", "−"));
    }
    await date.selectOption("2025-03");
    await expect(plot.locator("[data-chart-cursor] circle")).toHaveCount(0);
    for (const id of countries) await expect(chart.locator(`[data-chart-value=${id}]`)).toContainText("—");

    const button = chart.getByRole("button", { name: en ? "Poland" : "波兰", exact: true });
    const other = plot.locator("[data-chart-series=germany]");
    if (!isMobile) {
      await button.hover();
      await expect(other).toHaveAttribute("opacity", /^0\./);
    }
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(other).toHaveAttribute("opacity", /^0\./);
    await button.press("Enter");
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect(other).toHaveAttribute("opacity", "1");
    const point = plot.locator('circle[role="button"]').first();
    await point.focus();
    await point.press("ArrowRight");
    await expect(date).toHaveValue("2025-02");
    await expect(chart.locator("[aria-live]")).toContainText("Eurostat");
    await expect(panel.getByLabel(en ? "Reference period" : "参照时期", { exact: true })).toHaveValue("2025-04");
    await expect(panel.locator("fieldset input:checked")).toHaveCount(3);
  });
}
