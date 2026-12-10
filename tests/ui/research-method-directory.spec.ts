import { expect, test } from "@playwright/test";
import { researchMethodLinks } from "../../src/content/researchMethods";

const controls = [
  "[data-national-comparison] [data-active-research-summary]",
  "#growth-question",
  "[data-trade-workbench]",
  "[data-election-comparison-entry]",
  "[data-national-comparison] select",
  "[data-event-workbench-controls]",
  "[data-atlas-electricity]",
  "[data-scenario-workbench]",
  "[data-research-group=eu_funding] select",
];

for (const locale of ["zh-CN", "en"] as const) {
  const overview = locale === "en" ? "/en/workspaces/" : "/workspaces/";
  for (const [index, method] of researchMethodLinks(locale).entries()) {
    test(`directory opens ${method.title} (${locale})`, async ({ page }) => {
      await page.goto(overview);
      await page.locator('[data-research-group="tools"]').getByRole("link", {
        name: method.title, exact: true,
      }).click();
      const destination = new URL(method.href, "http://localhost");
      await expect(page).toHaveURL(url => url.pathname === destination.pathname &&
        [...destination.searchParams].every(([key, value]) => url.searchParams.get(key) === value));
      await expect(page.locator(controls[index]).first()).toBeVisible();
      await page.goBack();
      await expect(page.locator('[data-research-group="tools"] a')).toHaveCount(9);
    });
  }
}
