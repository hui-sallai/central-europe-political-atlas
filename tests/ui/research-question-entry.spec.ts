import { test, expect, type Page } from "@playwright/test";
import { questionChecks, type ResearchQuestion } from "./research-question-assertions";

const destinations = {
  growth:"/models/", electricity:"/models/", exports:"/models/", prices:"/models/",
  industry:"/scenarios/", aid:"/data/", elections:"/politics/",
};

const mainResults: Record<ResearchQuestion, string> = {
  growth: "[data-atlas-growth-result]", electricity: "[data-cost-change]",
  exports: "[data-atlas-german-exports] [data-answer-sentence]", prices: "[data-atlas-hicp] [data-answer-sentence]",
  industry: "[data-scenario-result]", aid: "[data-funding-value]", elections: "[data-verified-share-summary]",
};

async function openQuestion(page: Page, prefix: string, id: ResearchQuestion) {
  await page.locator("[data-question-entry]").getByRole("combobox").selectOption(id);
  await expect(page).toHaveURL(url => url.pathname.startsWith(prefix + destinations[id]) &&
    url.searchParams.get("question") === id);
}

for (const prefix of ["", "/en"]) {
  const en = prefix === "/en";
  for (const entry of ["workspaces", "models", "scenarios"]) {
    for (const id of Object.keys(questionChecks) as ResearchQuestion[]) {
      test(`${entry} → ${id} opens and checks the updated research result · ${en ? "en" : "zh"}`, async ({page}) => {
        await page.goto(prefix + "/" + entry + "/");
        await openQuestion(page, prefix, id);
        await expect(page.locator(mainResults[id]).first()).toBeInViewport();
        await questionChecks[id](page, en);
      });
    }
  }

  test(`comparison restores the tariff parameters on return and refresh · ${en ? "en" : "zh"}`, async ({page}) => {
    const source = prefix + "/models/?tab=compare&skill=electricity-cost&country=serbia&year=2024&shock=10&run=1";
    await page.goto(source);
    await openQuestion(page, prefix, "electricity");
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
    await openQuestion(page, prefix, "electricity");
    const bill = page.locator("[data-atlas-electricity]");
    await expect(bill.getByLabel(en ? "Customer type" : "用户类型")).toHaveValue("non_household");
    await expect(bill.locator("[data-cost-change]")).toContainText("98,560");
    const tabs = page.getByRole("tablist").first().getByRole("tab");
    const compare = tabs.nth(1);
    await compare.click();
    await expect(compare).toHaveAttribute("aria-selected","true");
    await expect(page).toHaveURL(url => url.searchParams.get("tab") === "compare");
    await openQuestion(page, prefix, "electricity");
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
    await openQuestion(page, prefix, "prices");
    await expect(page).toHaveURL(/country=serbia/);
    await expect(page.locator("[data-atlas-hicp] [data-answer-sentence]")).toContainText("166.9544");
    await openQuestion(page, prefix, "exports");
    await expect(page).toHaveURL(/country=germany/);
    const form = page.locator("[data-atlas-german-exports]");
    await form.getByLabel(en ? "Export destination" : "出口目的地").selectOption("france");
    const market = en ? "France" : "法国";
    await expect(page.locator("[data-question-entry] option:checked")).toContainText(market);
    await expect(page).toHaveURL(/partner=france/);
    await expect(form.locator("[data-answer-sentence]")).toContainText(market);
  });
}
