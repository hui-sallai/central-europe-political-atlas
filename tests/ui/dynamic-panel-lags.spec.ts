import { expect, test } from "@playwright/test";
import { DYNAMIC_PANEL_APPROVED } from "../../src/lib/dynamicPanelApproval";
import { EXPLORATORY_PANEL_APPROVED } from "../../src/lib/exploratoryAnnualData";

for (const language of ["en", "zh"] as const) {
  const en = language === "en";
  const models = en ? "/en/models/" : "/models/";
  const url = models + "?tab=run&skill=panel_econometrics&panel_layer=exploratory";
  const share = en ? "Link to this selection" : "当前设定的研究链接";

  test(language + " production timing choices restore a mixed-horizon common sample", async ({page}) => {
    await page.goto(url + "&panel_preset=production");
    const panel = page.locator("[data-exploratory-annual-panel]");
    await panel.locator("[data-panel-lag-controls] summary").click();
    const fats = panel.locator('[data-panel-lag="fats_manuf_emp_pre2021"]');
    const gvc = panel.locator('[data-panel-lag="gvc_backward"]');
    await expect(fats).toHaveValue("0");
    await fats.selectOption("1");
    await gvc.selectOption("2");
    await expect(panel.locator("[data-complete-count]")).toHaveText("54");

    const href = await panel.getByRole("link", {name:share}).getAttribute("href");
    expect(new URL(href!, page.url()).searchParams.get("panel_lags"))
      .toBe("fats_manuf_emp_pre2021:1,gvc_backward:2");
    await page.goto(models + href);
    await expect(fats).toBeVisible();
    await expect(fats).toHaveValue("1");
    await expect(gvc).toHaveValue("2");
    await expect(panel.locator("[data-complete-count]")).toHaveText("54");
    await gvc.selectOption("1");
    await expect(panel.locator("[data-complete-count]")).toHaveText("59");
    await expect(panel.locator("[data-panel-lag-result]")).toHaveCount(0);

    await page.goto(url + "&panel_preset=production&panel_lags=energy_dependency:2");
    await expect(page.getByRole("alert").filter({hasText:en ? "unsupported selection" : "不支持的参数"})).toBeVisible();
    await expect(panel).toHaveCount(0);
  });

  test(language + " energy lag comparison shows matched estimates or its approval status", async ({page}) => {
    await page.goto(url + "&panel_preset=energy&panel_lags=energy_dependency:2");
    const panel = page.locator("[data-exploratory-annual-panel]");
    await expect(panel.locator("[data-complete-count]")).toHaveText("84");
    await expect(panel.locator("[data-common-lag-sample]")).toBeVisible();
    await panel.getByText(en ? "Country-year values and source flags" : "各国年度数值与来源标记", {exact:true}).click();
    await panel.getByRole("combobox", {name:en ? "Inspect country" : "查看国家",exact:true}).selectOption("hungary");
    const values = panel.getByRole("region", {name:en ? "Selected annual values" : "选定年度数值"});
    const firstYear = values.locator("tbody tr").first();
    await expect(firstYear.getByRole("rowheader")).toContainText("2016");
    await expect(firstYear.getByRole("rowheader")).toContainText(en ? "Included" : "已纳入");
    await expect(firstYear.locator('[data-source-year="2015"]')).toContainText(en ? "continuity check" : "连续性核查");
    await expect(firstYear.locator('[data-source-year="2014"]')).toContainText("59.845");
    const run = panel.getByRole("button", {name:en ? "Compare associations on the common sample" : "比较共同样本上的估计关联"});
    const result = panel.locator("[data-panel-lag-result]");
    if (EXPLORATORY_PANEL_APPROVED && DYNAMIC_PANEL_APPROVED) {
      await run.click();
      await expect(result).toContainText("N = 84");
      await expect(result.locator("tbody tr")).toHaveCount(2);
      const current = result.locator('tr[data-term="energy_dependency"][data-lag="0"]');
      const lagged = result.locator('tr[data-term="energy_dependency"][data-lag="2"]');
      await expect(current).toContainText("−0.07831");
      await expect(lagged).toContainText("0.02723");
      await expect(lagged).toContainText("[−0.26288, 0.31734]");
    } else {
      await expect(run).toBeDisabled();
      await expect(panel.getByRole("status").filter({hasText:en ? "awaits approval" : "待批准"})).toBeVisible();
    }
    await panel.locator('[data-panel-lag="energy_dependency"]').selectOption("0");
    await expect(result).toHaveCount(0);
    await expect(panel.getByRole("link",{name:share})).not.toHaveAttribute("href", /panel_lags/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
  });
}
