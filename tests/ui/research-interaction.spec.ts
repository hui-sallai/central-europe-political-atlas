import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  test(`tariff boundaries explain missing results inline · ${prefix || "zh"}`, async ({page}) => {
    await page.goto(prefix + "/models/?tab=run&skill=electricity-cost&question=electricity&country=germany&sector=non_household&year=2024&shock=35&annual_use=1000&first_half_share=50&run=1");
    const form = page.locator("[data-atlas-electricity]");
    const change = form.locator("[data-cost-change]");
    const picker = page.locator("[data-method-switch]");
    await expect(change).toContainText("98,560");
    await expect(picker.locator("select")).toBeHidden();
    const volume = form.locator('[aria-describedby="tariff-range"]');
    await expect(volume).toHaveAccessibleDescription(/500 ≤ MWh < 2,000/);
    await volume.fill("2000");
    await expect(form.locator("[role=alert]")).toHaveId("tariff-range");
    await expect(change).toHaveCount(0);
    await expect(volume).toHaveAttribute("aria-invalid","true");
    await expect(form.getByRole("button", {name:/JSON/})).toHaveCount(0);
    await volume.fill("500");
    await expect(change).toContainText("49,280");
    const inputs = form.getByRole("spinbutton");
    for (const [index,invalid,valid] of [[0,"-101","35"],[2,"101","50"]] as const) {
      await inputs.nth(index).fill(invalid);
      await expect(inputs.nth(index)).toHaveAttribute("aria-invalid","true");
      await expect(form.getByRole("alert")).toBeVisible();
      await inputs.nth(index).fill(valid);
      await expect(change).toContainText("49,280");
    }
    await page.reload();
    await expect(change).toContainText("49,280");
    await picker.locator("summary").press("Enter");
    await expect(picker.locator("select")).toHaveValue("electricity-cost");
    await picker.locator("select").selectOption("panel_econometrics");
    await expect(page).toHaveURL(url => !url.searchParams.has("question") && url.searchParams.get("skill") === "panel_econometrics");
  });

  test(`country highlights and small multiples leave the sample and CSV unchanged · ${prefix || "zh"}`, async ({page}) => {
    await page.goto(prefix + "/models/?tab=compare&compare_countries=germany,poland,hungary,austria&comparison_indicator=annual:real_gdp_growth&compare_from=2016&compare_to=2025&comparison_view=line&comparison_period=2023");
    const panel = page.locator("[data-national-comparison]");
    const chart = panel.locator("[data-interactive-series]").first();
    const csv = async () => {
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        panel.getByRole("button", {name:en ? "Export actual observations (CSV)" : "导出实际观测（CSV）",exact:true}).click(),
      ]);
      return readFile(await download.path(), "utf8");
    };
    const legend = chart.locator("[data-chart-legend] button");
    await expect(legend).toHaveCount(4);
    const before = await csv();
    for (let i=0;i<3;i++) await legend.nth(i).click();
    await expect(chart.locator("[data-end-label]")).toHaveCount(3);
    await expect(legend.last()).toBeDisabled();
    await expect(chart.locator('[data-chart-series][opacity="1"]')).toHaveCount(3);
    const controls = chart.locator("[data-chart-options]");
    await controls.locator("summary").click();
    await controls.getByRole("checkbox").first().uncheck();
    await expect(panel.locator("fieldset input:checked")).toHaveCount(4);
    await expect(chart.locator("[data-chart-series]")).toHaveCount(3);
    await controls.locator("button[aria-pressed]").click();
    const plots = chart.locator("svg[data-chart]");
    await expect(plots).toHaveCount(3);
    const scales = await plots.evaluateAll(items => items.map(svg =>
      Array.from(svg.querySelectorAll('[data-tick=y] text'), tick => tick.textContent).join("|")));
    expect(scales[0]).toBeTruthy();
    expect(new Set(scales).size).toBe(1);
    expect(await chart.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    // The requested range starts in 2016, but the comparable GDP observations begin in 2021.
    const first = plots.first().locator("circle[role=button]").first();
    await expect(first).toHaveAttribute("aria-label", /2021/);
    await first.press("ArrowRight");
    await expect(chart.locator("[data-chart-period]")).toContainText("2022");
    expect(await csv()).toEqual(before);
  });
}
