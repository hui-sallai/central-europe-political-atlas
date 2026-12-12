import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

const { parseCsv } = createRequire(process.cwd() + "/package.json")("./scripts/political-data/germany/csv.mjs") as {
  parseCsv(text: string, delimiter: string): string[][];
};

async function contents(page: Page, button: Locator) {
  const pending = page.waitForEvent("download");
  await button.click();
  return readFile(await (await pending).path(), "utf8");
}

for (const locale of ["zh", "en"]) {
  const en = locale === "en";
  const path = (en ? "/en" : "") + "/models/?tab=run&skill=panel_econometrics";

  test(`formal panel validates years and restores each estimate · ${locale}`, async ({ page }) => {
    await page.goto(path + "&panel_from=2000&panel_run=1");
    const form = page.locator("[data-formal-panel]");
    const start = form.getByRole("spinbutton", { name: en ? "Start year" : "起始年份" });
    const run = form.getByRole("button", { name: en ? "Run panel model" : "运行面板模型" });
    const result = page.locator("[data-formal-fit]");
    const summary = result.locator("[data-panel-estimate-summary]");
    await expect(start).toHaveValue("2000");
    await expect(form.getByRole("alert")).toContainText(/2015.+2025/);
    await expect(run).toBeDisabled();
    await expect(result).toHaveCount(0);
    for (const year of ["", "2016.5", "2026"]) {
      await start.fill(year);
      await expect(run).toBeDisabled();
    }
    await start.fill("2017");
    await run.click();
    await expect(summary).toContainText("N = 90");
    await expect(summary).toContainText("−0.2871");
    await start.fill("2018");
    await expect(result).toHaveCount(0);
    await run.click();
    await expect(summary).toContainText("N = 80");
    await expect(summary).toContainText("−0.2539");
    await expect(result.locator("[data-panel-period]")).toContainText(/2018–2025.*2018–2025/);
    await expect(page).toHaveURL(url => url.searchParams.get("panel_run") === "1" && url.searchParams.get("panel_from") === "2018");
    await page.reload();
    await expect(summary).toContainText("N = 80");
    await page.goBack();
    await expect(start).toHaveValue("2017");
    await expect(summary).toContainText("N = 90");
    await page.goForward();
    await expect(start).toHaveValue("2018");
    await expect(summary).toContainText("N = 80");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  });

  test(`formal panel exports the requested and observed sample from the same run · ${locale}`, async ({ page }) => {
    await page.goto(path + "&panel_x=fdi_gdp&panel_fe=country&panel_se=robust&panel_run=1");
    const result = page.locator("[data-formal-fit]");
    await expect(result.locator("[data-panel-estimate-summary]")).toContainText("N = 109");
    await result.locator("[data-coefficient-details] summary").click();
    await expect(result.locator("[data-panel-omitted]")).toContainText(en ? "Croatia 2025" : "克罗地亚 2025");
    const json = JSON.parse(await contents(page, result.getByRole("button", { name: /JSON/ })));
    expect(json.specification).toMatchObject({ outcome: "real_gdp_growth", explanatory_variables: ["fdi_gdp"],
      start_year: 2015, end_year: 2025, fixed_effects: "country", standard_errors: "robust" });
    expect(json.sample.omitted_country_years).toEqual(["croatia:2025"]);
    expect(json.diagnostics.observations).toBe(109);
    const [columns, ...rows] = parseCsv(await contents(page, result.getByRole("button", { name: /CSV/ })), ",");
    expect(rows).toHaveLength(1);
    const csv = Object.fromEntries(columns.map((key, index) => [key, rows[0][index]]));
    expect(csv).toMatchObject({ variable: "fdi_gdp", outcome: "real_gdp_growth", start_year: "2015", end_year: "2025",
      observations: "109", countries: json.specification.countries.join("|"), omitted_country_years: "croatia:2025",
      fixed_effects: "country", standard_errors: "robust", sample_years: json.sample.years.join("|") });
    expect(Number(csv.coefficient)).toBe(json.coefficients[0].coefficient);
    expect(Number(csv.ci_95_high)).toBe(json.coefficients[0].ci_95_high);
  });
}
