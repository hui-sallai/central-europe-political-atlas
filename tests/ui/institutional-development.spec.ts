import { expect, test } from "@playwright/test";
import history from "../../src/lib/institutions/development_derived.json";

for (const locale of ["en","zh"] as const) {
  const prefix = locale === "en" ? "/en" : "";
  test(locale + " dated comparison links a reform to its first election", async ({page}) => {
    await page.goto(prefix + "/politics/?institution_countries=hungary,poland&institution_date=2012-06-30#institution-history-comparison");
    const grid = page.locator("#institution-history-comparison");
    const date = grid.getByRole("combobox");
    await expect(date).toHaveValue("2012-06-30");
    await expect(date.locator("option")).toHaveText(history.comparison_dates);
    const cell = grid.locator('[data-institution-dimension="electoral_system"] [data-institution-country="hungary"]');
    await expect(cell.locator('[data-institution-state="in_force_not_yet_applied"]')).toBeVisible();
    await date.selectOption("1990-06-30");
    await expect(grid.locator('[data-institution-state="unknown_before_attestation"]').first()).toBeVisible();
    await expect(cell.locator('a[href*="electoral-act-2011"]')).toHaveCount(0);
    await page.goBack();
    await expect(date).toHaveValue("2012-06-30");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
    await cell.locator('a[href*="electoral-act-2011"]').click();
    const act = page.locator("#institution-hu-dev-electoral-act-2011");
    await expect(act).toHaveAttribute("open","");
    for (const stamp of ["2011-12-23","2011-12-30","2012-01-01","2014-04-06"]) {
      await expect(act.locator('time[datetime="' + stamp + '"]').first()).toBeVisible();
    }
    await expect(act.locator('a[href^="https://njt.jog.gov.hu/"]').first()).toBeVisible();
    await act.locator('a[href*="el-hu-ogy-2014-04-06"]').click();
    const election = page.locator('#institution-election[data-election-period="el-hu-ogy-2014-04-06"]');
    await expect(election.locator('[data-first-application="hu-dev-electoral-act-2011"]')).toBeVisible();
  });

  test(locale + " disputed dates and missing election periods remain explicit", async ({page}) => {
    await page.goto(prefix + "/countries/poland/#institution-pl-dev-president-popular-1990");
    const law = page.locator("#institution-pl-dev-president-popular-1990");
    await expect(law).toHaveAttribute("open","");
    await expect(law).toContainText("1990-10-01");
    await expect(law).toContainText("1990-10-02");
    await page.goto(prefix + "/politics/austria/?election=el-at-nr-2002-11-24#institution-election");
    const period = page.locator('#institution-election[data-election-period="el-at-nr-2002-11-24"]');
    await expect(period).toHaveAttribute("open","");
    await expect(period).toContainText(locale === "en" ? "No verified period" : "尚无已核实的制度时期");
    await period.locator('a[href$="#institution-history"]').click();
    await expect(page.locator("#institution-history")).toHaveAttribute("open","");
  });
}
