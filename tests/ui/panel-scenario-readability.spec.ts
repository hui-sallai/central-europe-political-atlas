import { expect, test, type Locator } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const { parseCsv } = createRequire(process.cwd() + "/package.json")("./scripts/political-data/germany/csv.mjs") as {
  parseCsv(text: string, delimiter: string): string[][];
};

async function checkWidth(summary: Locator) {
  expect(await summary.evaluate(root => root.scrollWidth <= root.clientWidth + 1 &&
    [...root.querySelectorAll("dt,dd,span,strong")].every(el => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth + 1;
    }))).toBe(true);
}

for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  const path = prefix + "/models/?tab=run&skill=panel_econometrics";
  test(`matched panel intervals and sample fit without scrolling sideways · ${prefix || "zh"}`, async ({page}) => {
    await page.goto(path + "&panel_layer=exploratory&panel_preset=energy&panel_lags=energy_dependency:2&panel_run=1");
    const summary = page.locator("[data-panel-estimate-summary]");
    await expect(summary).toContainText("N = 84");
    await expect(summary.locator("dd")).toHaveCount(2);
    await expect(summary.locator("dd").first()).toContainText("−0.07831");
    await expect(summary.locator("dd").last()).toContainText("[−0.26288, 0.31734]");
    await expect(summary.locator("dd").last()).toContainText(en ? "Includes zero" : "区间包含零");
    await checkWidth(summary);
    const table = page.locator("[data-panel-lag-result] tbody tr");
    await expect(table.first()).toBeHidden();
    await page.locator("[data-coefficient-details] summary").press("Enter");
    await expect(table.first()).toBeVisible();
    for (const i of [0,1]) {
      const row = table.nth(i).locator("td");
      await expect(summary.locator("dd").nth(i)).toContainText(await row.nth(1).innerText());
      await expect(summary.locator("dd").nth(i)).toContainText(await row.last().innerText());
    }
    await page.goto(path + "&panel_layer=exploratory&panel_preset=production&panel_run=1");
    await expect(summary).toContainText("N = 68");
    await expect(summary.locator("dd")).toHaveCount(2);
    await checkWidth(summary);
    await page.goto(path);
    await page.getByRole("button", {name:en ? "Run panel model" : "运行面板模型", exact:true}).click();
    await expect(summary).toContainText("N = 110");
    await expect(summary.locator("dd").first()).toContainText("−0.2040");
    await checkWidth(summary);
  });

  test(`scenario downloads distinguish observations, assumptions and rule scores · ${prefix || "zh"}`, async ({page}) => {
    for (const [scenario, shock, indicator, baseline, adjusted, score] of [
      ["germany_demand_slowdown", "-20", "germany_export_dependence", "24.6", "29.52", "51.2"],
      ["inflation_resurgence", "2", "hicp_inflation", "4.4", "6.4", "44"],
      ["eu_funds_delay", "3", "fiscal_balance_gdp", "-4.7", "-7.7", "72.6"],
      ["energy_price_shock", "20", "industrial_electricity_price", "0.28495", "0.34194", "49.2"],
    ]) {
      await page.goto(prefix + "/scenarios/?country=hungary&scenario=" + scenario + "&shock=" + shock + "&run=1");
      const panel = page.locator("[data-scenario-workbench]");
      const input = panel.locator("[data-scenario-input]");
      const exposure = scenario === "germany_demand_slowdown";
      await expect(input).toContainText(baseline.replace("-", "−"));
      await expect(input.locator("strong")).toContainText(adjusted.replace("-", "−"));
      await expect(panel.locator("[data-answer-sentence] strong").first()).toHaveText(score);
      if (exposure) {
        await expect(input).toContainText(en ? "not a forecast" : "并不表示预计");
        await expect(input.locator("strong")).toHaveText("29.52");
      }
      const pending = page.waitForEvent("download");
      await panel.locator("a[download]").click();
      const csv = await readFile(await (await pending).path(), "utf8");
      const [columns, ...lines] = parseCsv(csv.replace(/^\uFEFF/, ""), ",");
      const rows = lines.map(line => Object.fromEntries(columns.map((key,i) => [key,line[i]])));
      const row = rows.find(r => r.indicator === indicator);
      expect(row).toMatchObject({
        assumption:shock, baseline_input:baseline, adjusted_input:adjusted, scenario_score:score,
        baseline_input_role:"recorded_observation", baseline_score_role:"rule_score_from_baseline",
        adjusted_input_role:exposure ? "exposure_pressure_input" : "assumed_input", scenario_score_role:"conditional_rule_score",
      });
      if (exposure) expect(row?.adjusted_input_unit).toBe("baseline_share_scale");
      expect(rows.some(r => r.adjusted_input_role === "held_at_baseline" && r.adjusted_input === r.baseline_input)).toBe(true);
    }
  });
}
