import { expect, test } from "@playwright/test";

const sample = "austria,croatia,czechia,germany,hungary,poland,romania,slovakia,slovenia";

for (const prefix of ["", "/en"]) {
  const en = prefix === "/en";
  test(`tiny slope retains its sign and uncertainty · ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(`${prefix}/models/?tab=run&skill=growth-unemployment&growth_countries=${sample}&growth_from=2016&growth_to=2024&run=1`);
    const result = page.locator("[data-atlas-growth-result]");
    await expect(result.locator("h3 + p")).toContainText("+0.000143");
    await expect(result.locator("[data-model-answer]")).toContainText("+0.000143");
    await expect(result.locator("[data-model-answer]")).toContainText(en ? "interval includes zero" : "区间包含零");
    await expect(result).toContainText(en ? "81 country-years" : "81 个国家年度观测");
  });

  test(`bill rounding is explained only for a visible difference · ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(`${prefix}/models/?tab=run&skill=electricity-cost&country=poland&year=2024&sector=household&annual_use=3500&first_half_share=50&shock=20&run=1`);
    const form = page.locator("[data-atlas-electricity]");
    await expect(form.locator("[data-model-answer]")).toContainText(/799\.23.*959\.07/);
    await expect(form.locator("[data-cost-change]")).toContainText("159.85");
    await expect(form.locator("[data-bill-rounding]")).toContainText("0.01");
    await form.getByLabel(en ? /Annual use/ : /年用电量/).fill("3000");
    await expect(form.locator("[data-cost-change]")).toContainText("137.01");
    await expect(form.locator("[data-bill-rounding]")).toHaveCount(0);
  });

  for (const [scenario, shock] of [
    ["inflation_resurgence", "1.5"], ["eu_funds_delay", "2.5"],
    ["energy_price_shock", "30"], ["germany_demand_slowdown", "-10"],
  ] as const) {
    test(`scenario → visible calculation → settings · ${scenario} · ${prefix || "zh"}`, async ({ page }) => {
      const focused = scenario === "energy_price_shock";
      const query = new URLSearchParams({country: "hungary", scenario, shock, run: "1"});
      if (focused) query.set("question", "industry");
      await page.goto(`${prefix}/scenarios/?${query}`);
      const scores = page.locator("[data-scenario-result] .metric-number");
      const expected = await scores.innerText();
      await page.locator('[data-scenario-workbench] a[href*="/models/"]').click();
      const target = page.locator("#scenario-model-result");
      const transferred = target.locator("[data-pressure-scenario], [data-rule-scenario-result]");
      for (const reload of [false, true]) {
        if (reload) await page.reload();
        await expect(page).toHaveURL(/#scenario-model-result$/);
        await expect(transferred).toContainText(expected);
        await expect(transferred).toBeInViewport({ratio: 1});
        await expect(target.locator("[data-scenario-return]")).toBeInViewport({ratio: 1});
      }
      await target.locator("[data-scenario-return]").click();
      await expect(page).toHaveURL(url => url.pathname === prefix + "/scenarios/" && url.hash === "#scenario-controls"
        && [...query].every(([key, value]) => url.searchParams.get(key) === value));
      await expect(page.locator("#scenario-controls").getByRole("spinbutton")).toHaveValue(shock);
      await expect(scores).toHaveText(expected);
      await expect(scores).toBeInViewport();
    });
  }
}
