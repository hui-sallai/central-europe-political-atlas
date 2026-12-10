import { expect, test } from "@playwright/test";
import { researchMethodLinks } from "../../src/content/researchMethods";

for (const locale of ["zh-CN", "en"] as const) {
  const en = locale === "en";
  const prefix = en ? "/en" : "";
  const methods = researchMethodLinks(locale);
  const titleAt = (route: string) => methods.find(method => method.href === prefix + route)!.title;

  test(`comparison and scenario methods open with their directory names and neutral inputs · ${locale}`, async ({page}) => {
    await page.goto(prefix + "/workspaces/");
    const directory = page.locator('[data-research-group="tools"]');
    const monthlyRoute = "/models/?tab=compare&compare_frequency=monthly&monthly_indicator=hicp_monthly_index";
    const monthly = titleAt(monthlyRoute);
    await directory.getByRole("link",{name:monthly,exact:true}).click();
    await expect(page.getByRole("tab",{name:titleAt("/models/?tab=compare")})).toHaveAttribute("aria-selected","true");
    const panel = page.locator("[data-national-comparison]");
    await expect(panel.getByRole("heading",{name:monthly,exact:true})).toBeVisible();
    await expect(panel.getByRole("combobox",{name:en ? "Indicator" : "指标",exact:true})).toHaveValue("monthly:hicp_monthly_index");
    await page.goBack();
    const powerRoute = "/scenarios/?scenario=energy_price_shock";
    await directory.getByRole("link",{name:titleAt(powerRoute),exact:true}).click();
    const scenario = page.locator("[data-scenario-workbench]");
    await expect(scenario.getByRole("combobox",{name:en ? "Scenario" : "情景",exact:true}).locator("option:checked")).toHaveText(titleAt(powerRoute));
    // The scenario workbench restores the user's inputs even though its generic directory link has none.
    await page.goto(prefix + powerRoute + "&country=poland&shock=30&run=1");
    await expect(scenario.locator("[data-answer-sentence]")).toContainText("41.5 → 45.3 / 100");
  });

  test(`EU allocations entry and the Serbian IPA observation retain their separate scopes · ${locale}`, async ({page}) => {
    const route = "/data/?tab=eu_funding";
    await page.goto(prefix + "/workspaces/");
    await page.locator('[data-research-group="tools"]').getByRole("link",{name:titleAt(route),exact:true}).click();
    await expect(page.getByRole("heading",{name:titleAt(route),exact:true})).toBeVisible();
    const selection = page.locator('[data-research-group="eu_funding"]').getByRole("combobox",{name:en?"Reporting country":"报告国",exact:true});
    await expect(selection).toHaveValue("");
    await page.goto(prefix + route + "&geo=RS&series=ipa2_serbia_indicative&period=2019&question=aid#aid-question");
    const aid = page.locator("#aid-question");
    await expect(aid.getByRole("heading")).toHaveText(en ? "View pre-accession aid allocations" : "查看入盟前援助分配额");
    await expect(aid.locator("[data-answer-sentence]")).toContainText(/2019.*229\.4/);
  });
}
