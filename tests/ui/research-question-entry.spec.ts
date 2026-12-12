import { test, expect } from "@playwright/test";
import { questionChecks, type ResearchQuestion } from "./research-question-assertions";

// These are the bookmarked routes emitted by the former question selector.
const legacyRoutes: Record<ResearchQuestion, string> = {
  growth: "/models/?tab=run&skill=growth-unemployment&run=1",
  electricity: "/models/?tab=run&skill=electricity-cost&run=1",
  exports: "/models/?tab=run&skill=german-export-exposure&run=1&country=germany",
  prices: "/models/?tab=run&skill=serbia-hicp-index&run=1&country=serbia",
  industry: "/scenarios/?scenario=energy_price_shock&country=poland&run=1",
  aid: "/data/?tab=eu_funding&geo=RS&series=ipa2_serbia_indicative",
  elections: "/politics/?election=el-de-bt-2002-09-22&compare=el-de-bt-2025-02-23&comparison_mode=verified",
};

const mainResults: Record<ResearchQuestion, string> = {
  growth: "[data-atlas-growth-result]", electricity: "[data-cost-change]",
  exports: "[data-atlas-german-exports] [data-answer-sentence]", prices: "[data-atlas-hicp] [data-answer-sentence]",
  industry: "[data-scenario-result]", aid: "[data-funding-value]", elections: "[data-verified-share-summary]",
};

for (const prefix of ["", "/en"]) {
  const en = prefix === "/en";
  for (const id of Object.keys(legacyRoutes) as ResearchQuestion[]) {
    test(`legacy ${id} bookmark opens and updates the research result · ${en ? "en" : "zh"}`, async ({page}) => {
      await page.goto(`${prefix}${legacyRoutes[id]}&question=${id}#${id}-question`);
      await expect(page.locator(mainResults[id]).first()).toBeInViewport();
      await expect(page).toHaveURL(url => url.searchParams.get("question") === id);
      await questionChecks[id](page, en);
    });
  }

  test(`comparison restores the tariff parameters on return and refresh · ${en ? "en" : "zh"}`, async ({page}) => {
    const source = prefix + "/models/?tab=compare&skill=electricity-cost&country=serbia&year=2024&shock=10&run=1";
    await page.goto(source);
    await page.locator(".analysis-mode-tabs [role=tab]").first().click();
    const result = page.locator("[data-atlas-electricity] [data-cost-change]");
    await expect(result).toContainText("32.85");
    await expect(page).toHaveURL(/tab=run/);
    await page.reload();
    await expect(result).toContainText("32.85");
    await page.goBack();
    await expect(page).toHaveURL(url => url.searchParams.get("tab") === "compare");
    await page.goForward();
    await expect(result).toContainText("32.85");
  });

  test(`scenario transfer preserves industrial tariff inputs and model market labels · ${en ? "en" : "zh"}`, async ({page}) => {
    await page.goto(prefix + "/scenarios/?scenario=energy_price_shock&country=germany&shock=35&run=1");
    await page.locator("[data-scenario-gap]").getByRole("link").click();
    const bill = page.locator("[data-atlas-electricity]");
    await expect(bill.getByLabel(en ? "Customer type" : "用户类型")).toHaveValue("non_household");
    await expect(bill.locator("[data-cost-change]")).toContainText("98,560");
    const tabs = page.getByRole("tablist").first().getByRole("tab");
    const compare = tabs.nth(1);
    await compare.click();
    await expect(compare).toHaveAttribute("aria-selected","true");
    await expect(page).toHaveURL(url => url.searchParams.get("tab") === "compare");
    await tabs.first().click();
    await expect(tabs.first()).toHaveAttribute("aria-selected","true");
    await expect(bill.locator("[data-cost-change]")).toContainText("98,560");
    await page.reload();
    await expect(bill.locator("[data-cost-change]")).toContainText("98,560");
    await page.goBack();
    await expect(compare).toHaveAttribute("aria-selected","true");
    await expect(page).toHaveURL(url => url.searchParams.get("tab") === "compare");
    await page.goBack();
    await expect(tabs.first()).toHaveAttribute("aria-selected","true");
    await expect(bill.locator("[data-cost-change]")).toContainText("98,560");
    const picker = page.locator("select").filter({has:page.locator('option[value="serbia-hicp-index"]')});
    await page.locator("[data-method-switch] summary").click();
    await picker.selectOption("serbia-hicp-index");
    await expect(picker.locator("option:checked")).toContainText(en ? "Serbia" : "塞尔维亚");
    await expect(page).toHaveURL(/country=serbia/);
    await page.locator("[data-atlas-hicp] form button").click();
    await expect(page.locator("[data-atlas-hicp] [data-answer-sentence]")).toContainText("166.9544");
    await picker.selectOption("german-export-exposure");
    const method = await picker.locator("option:checked").innerText();
    expect(method).toContain(en ? "German" : "德国");
    await expect(page).toHaveURL(/country=germany/);
    const form = page.locator("[data-atlas-german-exports]");
    await form.getByLabel(en ? "Export destination" : "出口目的地").selectOption("france");
    const market = en ? "France" : "法国";
    await expect(form.getByRole("heading", {level:2})).toContainText(market);
    await expect(picker.locator("option:checked")).toHaveText(method);
    await form.locator("form button").click();
    await expect(page).toHaveURL(/partner=france/);
    await expect(form.locator("[data-answer-sentence]")).toContainText(market);
  });
}
