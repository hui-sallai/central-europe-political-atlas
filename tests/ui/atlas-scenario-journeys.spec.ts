import { expect, test } from "@playwright/test";

const countries = ["austria", "croatia", "czechia", "germany", "hungary", "poland", "romania", "serbia", "slovakia", "slovenia"];
const gaps = { inflation_resurgence: "serbia", eu_funds_delay: "serbia", energy_price_shock: "germany", germany_demand_slowdown: "germany" } as const;

for (const en of [false, true]) {
  const prefix = en ? "/en" : "";
  for (const [id, unavailableCountry] of Object.entries(gaps)) {
    test(`${en ? "en" : "zh"} / ${id}: every country's actual scenario or documented gap`, async ({page}) => {
      await page.goto(`${prefix}/scenarios/?scenario=${id}`);
      const workbench = page.locator("[data-scenario-workbench]");
      const select = workbench.getByRole("combobox", {name: en ? "Country" : "国家", exact: true});
      const run = workbench.getByRole("button", {name: en ? "Run scenario analysis" : "运行情景分析"});
      for (const country of countries) {
        await select.selectOption(country);
        await expect(workbench.locator("[data-scenario-result]")).toHaveCount(0);
        await run.click();
        if (country === unavailableCountry) {
          await expect(workbench.getByRole("status")).toBeVisible();
          await expect(workbench.locator("[data-scenario-result]")).toHaveCount(0);
          await expect(workbench.getByRole("img")).toHaveCount(0);
        } else {
          await expect(workbench.locator("[data-scenario-result]")).toContainText(/\d.*→.*\d/);
          await expect(workbench.getByRole("link", {name: en ? "Open this model in the analysis workbench" : "在分析工作台打开此模型"})).toHaveAttribute("href", new RegExp(`/models/\\?[^#]*country=${country}`));
        }
      }
      const scores = await workbench.locator("[data-scenario-result] .metric-number").innerText();
      const selectedScore = scores.match(/→\s*([\d.,]+)\s*\//)?.[1];
      expect(selectedScore).toBeTruthy();
      await workbench.getByRole("link", {name: en ? "Open this model in the analysis workbench" : "在分析工作台打开此模型"}).click();
      const target = id === "inflation_resurgence" ? "[data-pressure-scenario]" : "[data-rule-scenario-result]";
      await expect(page.locator(target)).toContainText(selectedScore!);
    });
  }

  test(`${en ? "en" : "zh"} saved Serbian shock, input validation, model drill-down`, async ({page}) => {
    await page.goto(`${prefix}/scenarios/?country=serbia&preset=energy_price_shock&shock=20`);
    const workbench = page.locator("[data-scenario-workbench]");
    const input = workbench.getByRole("spinbutton");
    const run = workbench.getByRole("button", {name: en ? "Run scenario analysis" : "运行情景分析"});
    await expect(workbench.locator("[data-scenario-result]")).toContainText("22.5 → 24.2");
    for (const value of ["", "51"]) {
      await input.fill(value);
      await expect(run).toBeDisabled();
      await expect(workbench.locator("[data-scenario-result]")).toHaveCount(0);
    }
    await input.fill("0");
    await run.click();
    await expect(workbench.locator("[data-scenario-result]")).toContainText("22.5 → 22.5");
    await input.fill("20");
    await run.click();
    await page.reload();
    await expect(workbench.locator("[data-scenario-result]")).toContainText("22.5 → 24.2");
    await workbench.getByRole("link", {name: en ? "Open this model in the analysis workbench" : "在分析工作台打开此模型"}).click();
    await expect(page).toHaveURL(/model=industrial_dependency.*country=serbia.*model_scenario=energy_price_shock.*model_shock=20/);
    await expect(page.locator("[data-rule-scenario-result]")).toContainText("24.2");
  });
}
