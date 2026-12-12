import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const { parseCsv } = createRequire(process.cwd() + "/package.json")("./scripts/political-data/germany/csv.mjs") as {
  parseCsv(text: string, delimiter: string): string[][];
};

for (const prefix of ["", "/en"]) {
  const en = prefix === "/en";
  test(`small electricity increase retains price precision from scenario to model · ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(prefix + "/scenarios/?scenario=energy_price_shock&country=serbia&shock=0.01&run=1");
    const panel = page.locator("[data-scenario-workbench]");
    const scenario = panel.getByRole("combobox", { name: en ? "Scenario" : "情景", exact: true });
    await expect(scenario).toHaveValue("energy_price_shock");
    if (await page.evaluate(() => innerWidth < 1024)) {
      const label = panel.locator("[data-scenario-method]");
      await expect(label).toBeVisible();
      await expect(label).toContainText(en ? "Industrial dependency index sensitivity to electricity prices" : "产业依赖指数的电价敏感性");
      expect(await label.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
      await scenario.focus();
      await expect(scenario).toBeFocused();
      await scenario.press("Tab");
      await expect(panel.getByRole("spinbutton")).toBeFocused();
    }
    await expect(panel.locator("[data-answer-sentence]")).toContainText("22.5 → 22.5 / 100");
    await expect(panel.locator("[data-scenario-input]")).toContainText(/0\.1714 .*0\.17141714 .*kWh/);
    await expect(panel.locator("circle title")).toContainText("0.01：22.5");
    await panel.locator("[data-scenario-calculation] summary").click();
    await expect(panel.locator("[data-scenario-calculation] table")).toContainText("0.17141714");

    const download = page.waitForEvent("download");
    await panel.locator("a[download]").click();
    const csv = await readFile(await (await download).path(), "utf8");
    const [columns, ...lines] = parseCsv(csv.replace(/^\uFEFF/, ""), ",");
    const records = lines.map(line => Object.fromEntries(columns.map((key,i) => [key,line[i]])));
    expect(records.find(r => r.indicator === "industrial_electricity_price")).toMatchObject({
      country:"serbia", year:"2024", assumption:"0.01", baseline_input:"0.1714", adjusted_input:"0.17141714",
      scenario_score:"22.5", change_index_points:"0", formula_version:"scenario_transmission_v090_live_energy_v1",
    });
    await panel.locator('a[href*="/models/"]').click();
    await expect(page.locator("[data-rule-scenario-result]")).toContainText("22.5 → 22.5");
    await expect(page.locator("#scenario-model-result")).toContainText("0.17141714");
    const json = page.waitForEvent("download");
    await page.locator("[data-transparent-research]").getByRole("button", {name:/JSON/}).click();
    const record = JSON.parse(await readFile(await (await json).path(), "utf8"));
    expect(record.scenario).toMatchObject({
      shock_value:0.01, scenario_score:22.5, score_change:0, formula_version:"scenario_transmission_v090_live_energy_v1",
      adjusted_input:{adjusted_value:0.17141714},
    });
    await page.goBack();
    await panel.getByRole("combobox",{name:en?"Country":"国家",exact:true}).selectOption("slovenia");
    await panel.getByRole("button",{name:en?"Run scenario analysis":"运行情景分析"}).click();
    await expect(panel.locator("[data-scenario-input]")).toContainText("0.21522152");
    await page.reload();
    await expect(panel.locator("[data-answer-sentence]")).toContainText("24.1 → 24.1 / 100");
  });
}
