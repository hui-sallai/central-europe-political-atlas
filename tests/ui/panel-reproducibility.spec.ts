import { expect, test } from "@playwright/test";
import { parseNotebook } from "../../src/lib/researchNotebook";
import { activeNotebookRaw } from "./notebook-storage";

for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  const start = prefix + "/models/?tab=run&skill=panel_econometrics&panel_layer=exploratory&panel_preset=energy&panel_lags=energy_dependency:2";

  test(`exploratory panel keeps the last estimate through reload and history · ${prefix || "zh"}`, async ({page}) => {
    await page.goto(start);
    const panel = page.locator("[data-exploratory-annual-panel]");
    const lag = panel.locator('[data-panel-lag="energy_dependency"]');
    const run = panel.getByRole("button", {name: en ? "Compare associations on the common sample" : "比较共同样本上的估计关联"});
    const result = panel.locator("[data-panel-lag-result]");
    const share = panel.getByRole("link", {name: en ? "Link to this selection" : "当前设定的研究链接"});
    await expect(lag).toHaveValue("2");
    await expect(result).toHaveCount(0);
    await run.click();
    await expect(result).toContainText("0.02723");
    await lag.selectOption("1");
    await expect(result).toHaveCount(0);
    await expect(page).toHaveURL(url => url.searchParams.get("panel_lags") === "energy_dependency:1" && !url.searchParams.has("panel_run"));
    await run.click();
    await expect(result).toContainText("−0.0047418");
    const shared = new URL((await share.getAttribute("href"))!, page.url());
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual(Object.fromEntries(shared.searchParams));
    await page.reload();
    await expect(lag).toHaveValue("1");
    await expect(result).toContainText("−0.0047418");
    await page.goBack();
    await expect(lag).toHaveValue("2");
    await expect(result).toContainText("0.02723");
    await page.goForward();
    await expect(lag).toHaveValue("1");
    await expect(result).toContainText("−0.0047418");
    await lag.selectOption("0");
    await expect(page).toHaveURL(url => !url.searchParams.has("panel_lags") && !url.searchParams.has("panel_run"));
    await expect(panel.locator("[data-exploratory-result]")).toHaveCount(0);
  });

  test(`notebook keeps method and distinct panel configurations separately · ${prefix || "zh"}`, async ({page}) => {
    await page.goto(start);
    const panel = page.locator("[data-exploratory-annual-panel]");
    const lag = panel.locator('[data-panel-lag="energy_dependency"]');
    const result = panel.locator("[data-panel-lag-result]");
    const count = (n: number) => expect.poll(async () => JSON.parse(await activeNotebookRaw(page)).items?.length).toBe(n);
    await page.getByRole("button", { name: en ? "Save method to notebook" : "收藏方法到研究笔记" }).click();
    await count(1);
    await panel.locator("[data-notebook-add]").click();
    await count(2);
    await lag.selectOption("1");
    await panel.getByRole("button", {name: en ? "Compare associations on the common sample" : "比较共同样本上的估计关联"}).click();
    await expect(result).toContainText("−0.0047418");
    await panel.locator("[data-notebook-add]").click();
    await count(3);
    const [method, setup, rerun] = parseNotebook(await activeNotebookRaw(page)).items;
    expect(method.type).toBe("method");
    expect(setup.metadata.filters?.panel_lags).toBe("energy_dependency:2");
    expect(rerun.metadata.filters).toMatchObject({ panel_lags:"energy_dependency:1", panel_run:"1", panel_fe:"country_year", panel_se:"cluster_country" });
    expect(rerun.periods).toEqual(["2016","2024"]);
    expect(rerun.countries).toHaveLength(10);
    expect(rerun.source_ids).toHaveLength(2);
    expect(rerun.value).toBeUndefined();
    await page.goto(prefix + "/notebook/");
    const comparability = page.locator('[data-notebook-item="method"] [data-comparability]');
    await expect(comparability).toContainText(en ? "Method reference only" : "仅记录分析方法");
    await expect(page.locator("[data-comparability]").first()).not.toContainText("methodological_reference_not_a_result");
    await page.locator('[data-notebook-item="workspace"] a[href*="panel_run=1"]').click();
    await expect(lag).toHaveValue("1");
    await expect(result).toContainText("−0.0047418");
    await expect(result).toContainText("N = 84");
  });
}
