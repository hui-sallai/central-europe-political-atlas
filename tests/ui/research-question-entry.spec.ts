import { test, expect } from "@playwright/test";

for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  test(`research questions open the actual computation or evidence · ${prefix || "zh"}`, async ({page}) => {
    const entry = page.locator("[data-question-entry]");
    const questions = [
      ["growth","[data-atlas-growth-result]", "100"],
      ["electricity","[data-atlas-electricity]","65.70"],
      ["prices","[data-atlas-hicp] [data-answer-sentence]", "166.9544"],
      ["exports","[data-atlas-german-exports] [data-answer-sentence]", "0.46865"],
      ["aid",'[data-funding-research="explorer"] [data-answer-sentence]', "236.9"],
      ["industry","[data-scenario-result] [data-answer-sentence]", en ? "Poland" : "波兰"],
      ["elections","[data-verified-share-summary]", "9"],
    ] as const;
    for (const [id, selector, text] of questions) {
      await page.goto(prefix + "/workspaces/");
      await entry.getByRole("combobox").selectOption(id);
      await expect(entry.locator("dd")).toHaveCount(2);
      for (const detail of await entry.locator("dd").all()) await expect(detail).not.toBeEmpty();
      await entry.getByRole("link").click();
      if (id === "growth") await page.getByRole("button", {name:en ? "Estimate association" : "估计关联", exact:true}).click();
      await expect(page.locator(selector)).toContainText(text);
      expect(new URL(page.url()).pathname.startsWith("/en/")).toBe(en);
    }
  });

  test(`analysis and scenario entry links retain compatible inputs · ${prefix || "zh"}`, async ({page}) => {
    await page.goto(prefix + "/models/?tab=compare&skill=electricity-cost&country=serbia&year=2024&shock=10&run=1");
    const chooser = page.locator("[data-question-entry]");
    await chooser.locator("summary").click();
    await chooser.getByRole("combobox").selectOption("electricity");
    await chooser.getByRole("link").click();
    await expect(page.locator("[data-atlas-electricity] [data-cost-change]")).toContainText("32.85");
    await expect(page).toHaveURL(/tab=run/);
    await page.goto(prefix + "/scenarios/?scenario=energy_price_shock&country=germany&shock=35&run=1");
    const entry = page.locator("[data-question-entry]");
    await entry.locator("summary").click();
    await entry.getByRole("combobox").selectOption("electricity");
    await entry.getByRole("link").click();
    const bill = page.locator("[data-atlas-electricity]");
    await expect(bill.getByLabel(en ? "Customer type" : "用户类型")).toHaveValue("non_household");
    await expect(bill.locator("[data-cost-change]")).toContainText("98,560");
    await expect(page).toHaveURL(/#analysis-controls$/);
    const picker = page.locator("select").filter({has:page.locator('option[value="electricity-cost"]')});
    await picker.selectOption("serbia-hicp-index");
    await expect(page).toHaveURL(/country=serbia/);
    await expect(page.locator("[data-atlas-hicp]").getByRole("alert")).toHaveCount(0);
    await picker.selectOption("german-export-exposure");
    await expect(page).toHaveURL(/country=germany/);
    const form = page.locator("[data-atlas-german-exports]");
    await form.getByRole("combobox").nth(1).selectOption("france");
    await expect(picker.locator("option:checked")).toContainText(en ? "France" : "法国");
    await entry.locator("summary").click();
    await entry.getByRole("combobox").selectOption("exports");
    await expect(entry.locator("option:checked")).toContainText(en ? "France" : "法国");
    await expect(entry.getByRole("link")).toHaveAttribute("href",/partner=france/);
  });
}
