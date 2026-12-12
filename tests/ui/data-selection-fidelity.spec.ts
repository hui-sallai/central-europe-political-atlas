import { expect, test } from "@playwright/test";

for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  const data = prefix + "/data/";
  const locale = en ? "en" : "zh";
  const links = {
    fdi: "?tab=fdi&fdi_countries=hungary,poland&fdi_series=fdi_inward_position&fdi_from=2012&fdi_to=2017",
    fats: "?tab=fats&fats_countries=serbia&fats_measure=value_added&fats_industry=C19&fats_year=2021",
  };
  for (const [tab, query] of Object.entries(links)) {
    test(`late annual data cannot rewrite ${tab} selections · ${locale}`, async ({ page }) => {
      // Reproduce the observed cold-start ordering without depending on network speed.
      const historyUrl = "**/research-data/annual_history_runtime.json";
      let release!: () => void;
      const held = new Promise<void>(resolve => { release = resolve; });
      await page.route(historyUrl, async route => { await held; await route.continue(); }, { times: 1 });
      const pending = page.waitForRequest(historyUrl);
      const country = page.locator("[data-national-comparison] fieldset input").first();
      try {
        await page.goto(data + "?tab=annual");
        await pending;
        await expect(country).toBeDisabled();
        await page.evaluate(url => History.prototype.replaceState.call(history, history.state, "", url), data + query);
      } finally {
        release();
      }
      await expect(country).toBeEnabled();
      await page.evaluate(() => dispatchEvent(new PopStateEvent("popstate", { state: history.state })));
      const checkSelection = async () => {
        const panel = page.locator(`[data-${tab}-explorer]`);
        await expect(panel.getByRole("checkbox", { checked: true })).toHaveCount(tab === "fdi" ? 2 : 1);
        if (tab === "fdi") {
          await expect(panel.locator("[data-fdi-reference-year] option")).toHaveText(["2013", "2014", "2015", "2016", "2017"]);
        } else {
          await expect(panel.locator('[data-fats-row="serbia:2021"]')).toContainText("99.5 %");
        }
        await expect(page).toHaveURL(url => url.pathname + url.search === data + query);
      };
      await checkSelection();
      await page.reload();
      await checkSelection();
      await page.locator(".data-groups a").first().click();
      await expect(country).toBeEnabled();
      await page.goBack();
      await checkSelection();
    });
  }

  test(`annual liabilities series retains its label and vintage in both routes · ${locale}`, async ({page}) => {
    const selection = "compare_countries=hungary&comparison_indicator=annual:fdi_inflow&comparison_period=2023&comparison_mode=side_by_side";
    const title = en ? "FDI inflow (liabilities basis)" : "FDI 流入（负债口径）";
    for (const route of [data + "?", prefix + "/models/?tab=compare&"]) {
      await page.goto(route + selection);
      const panel = page.locator("[data-national-comparison]");
      await expect(panel.locator("[data-comparison-value]")).toHaveText(/[-−]63,063\.9/);
      await expect(panel.locator('option[value="annual:fdi_inflow"]:checked')).toContainText(title);
      await expect(panel.locator("caption").first()).toContainText(title);
      await expect(panel).toContainText(en ? "net incurrence of liabilities" : "负债净发生额");
    }
  });
}
