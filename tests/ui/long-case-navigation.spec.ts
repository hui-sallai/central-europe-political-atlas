import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function jump(page: Page, nav: string, target: string) {
  const menu = page.locator(nav);
  await menu.locator(`a[href="${target}"]`).click();
  await expect(page.locator(target)).toBeInViewport();
  if ((page.viewportSize()?.width ?? 0) < 768) {
    await expect(menu.locator("strong")).toBeInViewport();
    await expect.poll(async () => page.locator(target).evaluate((el, nav) =>
      el.getBoundingClientRect().top + 1 >= document.querySelector(nav)!.getBoundingClientRect().bottom, nav)).toBe(true);
  }
}

async function csvRows(page: Page, selector: string) {
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator(selector).click()]);
  return (await readFile(await file.path(), "utf8")).trim().split(/\r?\n/).length - 1;
}

for (const prefix of ["", "/en"]) {
  test(`D4 case shortcuts and scoped record counts ${prefix || "zh"}`, async ({page}) => {
    await page.goto(prefix + "/politics/poland/?research_study=d4");
    await expect(page.locator("[data-research-study-export-csv]")).toBeInViewport();
    await jump(page, "[data-d4-nav]", "#d4-observations");
    await jump(page, "[data-d4-nav]", "#d4-downloads");
    const subset = await csvRows(page, "[data-research-study-export-csv]");
    await expect(page.locator("[data-case-csv-scope]")).toContainText(String(subset));
    const total = await csvRows(page, "[data-research-export-csv]");
    await expect(page.locator("[data-research-export-csv]")).toContainText(String(total));
    expect(total).toBeGreaterThan(subset);
  });

  test(`E1 case jumps retain event identity ${prefix || "zh"}`, async ({page}) => {
    await page.goto(prefix + "/models/?tab=run&skill=event_window_analysis&country=czechia&event=cz-2023-10-16-repowereu-plan&section=case");
    await expect(page.locator('[data-case-window="full"]')).toBeVisible();
    await jump(page, "[data-event-case-nav]", "#event-case-downloads");
    await expect(page.locator("[data-e1-export-csv]")).toBeInViewport();
    const total = await csvRows(page, "[data-e1-export-csv]");
    await expect(page.locator("[data-e1-csv-scope]")).toContainText(String(total));
    await expect(page.locator("#event-case-downloads")).toContainText("2023-10");
    await jump(page, "[data-event-case-nav]", "#event-case-evidence");
    expect(new URL(page.url()).searchParams.get("event")).toBe("cz-2023-10-16-repowereu-plan");
  });
}
