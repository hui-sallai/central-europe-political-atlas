import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test, expect, type Locator, type Page } from "@playwright/test";

const parseCsv: (text: string, separator: string) => string[][] =
  createRequire(process.cwd() + "/package.json")("./scripts/political-data/germany/csv.mjs").parseCsv;

async function downloaded(page: Page, action: Locator) {
  const waiting = page.waitForEvent("download");
  await action.click();
  const file = await waiting;
  return readFile((await file.path())!, "utf8");
}

for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  test(`recomputed electricity and regression downloads match their figures ${prefix || "zh"}`, async ({page}) => {
    await page.goto(prefix + "/models/?tab=run&skill=electricity-cost&country=germany&sector=non_household&year=2024&shock=20&annual_use=1000&first_half_share=50&run=1");
    const form = page.locator("[data-atlas-electricity]");
    const button = form.getByRole("button", {name:/JSON/});
    await expect(form.locator("[data-cost-change]")).toContainText("56,320");
    await expect(form.locator("figure")).toContainText("337,920");
    await form.getByLabel(en ? "Price change (%)" : "电价变动（%）").fill("10");
    await expect(form.locator("figure")).toContainText("309,760");
    const {result: bill} = JSON.parse(await downloaded(page, button));
    expect(bill.annualCostEur.change).toBeCloseTo(28160);
    expect(bill.trace.semesters.map((r: {period:string}) => r.period)).toEqual(["2024-S1","2024-S2"]);
    expect(bill.trace.semesters[0].source).toContain("nrg_pc_205");
    await page.reload();
    await expect(form.locator("[data-cost-change]")).toContainText("28,160");
    await page.goto(prefix + "/workspaces/fiscal_macro_conditions/?countries=hungary&from=2017&to=2025");
    await page.locator('a[href*="skill=growth-unemployment"]').click();
    await expect(page.getByLabel(en ? "Start year" : "起始年份")).toHaveValue("2017");
    const growth = page.locator("[data-atlas-growth-result]");
    const {result} = JSON.parse(await downloaded(page, growth.getByRole("button", {name:/JSON/})));
    expect(result.sample.included).toBe(90);
    expect(result.points).toHaveLength(90);
    expect(result.parameters.startYear).toBe(2017);
    expect(result.sources.length).toBeGreaterThan(0);
    expect(result.coefficient).toBeCloseTo(-0.023406487030426075, 10);
    expect(result.confidenceInterval95.lower).toBeCloseTo(-0.10290628099521412, 10);
    expect(result.confidenceInterval95.upper).toBeCloseTo(0.05609330693436198, 10);
    await expect(growth).toContainText("[−0.103, +0.056]");
    await expect(growth).toContainText(Math.abs(result.coefficient).toFixed(3));
    await expect(growth.getByRole("img")).toBeVisible();
  });

  test(`ten actual national GDP observations agree with their sources and chart ${prefix || "zh"}`, async ({page}) => {
    const source = JSON.parse(await readFile("src/data/observations/observations.json","utf8")).records as
      {country_slug:string;year:number;indicator:string;value:number;unit:string}[];
    const reference = source.filter(row => row.year === 2024 && row.indicator === "real_gdp_growth");
    expect(reference).toHaveLength(10);
    await page.goto(prefix + "/models/?tab=compare");
    const panel = page.locator("[data-national-comparison]");
    const inputs = panel.locator("fieldset input[type=checkbox]");
    await expect(inputs).toHaveCount(10);
    for (const box of await inputs.all()) await box.check();
    await panel.getByLabel(en ? "From period" : "起始时期",{exact:true}).fill("2024");
    await panel.getByLabel(en ? "To period" : "结束时期",{exact:true}).fill("2024");
    await expect(panel.locator("[data-interactive-series]").first()).toBeVisible();
    const [headers, ...rows] = parseCsv(await downloaded(page,panel.getByRole("button", {name:en ? "Export actual observations (CSV)" : "导出实际观测（CSV）"})),",");
    expect(rows).toHaveLength(10);
    for (const obs of reference) {
      const row = rows.find(r => r[headers.indexOf("country")] === obs.country_slug);
      expect(row).toBeDefined();
      expect(row![headers.indexOf("period")]).toBe("2024");
      expect(Number(row![headers.indexOf("value")])).toBeCloseTo(obs.value, 8);
      expect(row![headers.indexOf("unit")]).toBe(obs.unit);
      expect(row![headers.indexOf("source_url")]).toMatch(/^https:/);
    }
  });

  test(`registered-only methods and legacy VAR links retain their capability boundaries ${prefix || "zh"}`, async ({page}) => {
    for (const id of ["svar", "bayesian_var", "event_study", "causal_policy_analysis"]) {
      await page.goto(prefix + "/models/?tab=run&skill=" + id);
      const method = page.getByRole("combobox").filter({has:page.locator('option[value="electricity-cost"]')});
      await expect(method).toHaveValue(id);
      await expect(method.locator("option:checked")).toContainText(en ? "Not available for calculation" : "当前不提供计算");
      await expect(page.locator("[data-atlas-growth-result], [data-published-shocks], [data-pressure-scenario]")).toHaveCount(0);
    }
    await page.goto(prefix + "/models/?tab=run&skill=var_svar");
    await expect(page.getByRole("combobox").filter({has:page.locator('option[value="electricity-cost"]')})).toHaveValue("reduced_form_var");
  });

  test(`inflation workspace leads to a dated monetary research result ${prefix || "zh"}`, async ({page}) => {
    await page.goto(prefix + "/workspaces/inflation_monetary_policy/?countries=poland");
    await page.locator('[data-workspace-method="monetary_policy_identification"] a').click();
    const result = page.locator("[data-published-shocks]");
    await result.getByRole("combobox").nth(1).selectOption("2022-07");
    await expect(result.locator("[data-published-shock-value]")).toContainText("2022-07");
    await result.getByRole("combobox").first().selectOption("cbi");
    const data = JSON.parse(await downloaded(page,result.locator("a[download]")));
    const row = data.records.find((r:{period:string}) => r.period === "2022-07");
    await expect(result.locator("[data-published-shock-value]")).toContainText(String(row.value));
  });
}
