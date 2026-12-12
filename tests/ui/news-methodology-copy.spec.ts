import { expect, test } from "@playwright/test";
import { newsLibraryMetadata } from "../../src/lib/newsLibraryMetadata";

for (const prefix of ["", "/en"]) {
  test(`event topic keeps its filter key and archive dates stay accessible ${prefix || "zh"}`, async ({ page }) => {
    const topic = "对华经贸";
    const label = prefix ? "Economic ties with China" : topic;
    await page.goto(`${prefix}/news/?topic=${encodeURIComponent(topic)}`);
    const filter = page.locator("select").filter({ has: page.locator('option[value="对华经贸"]') });
    await expect(filter).toHaveValue(topic);
    await expect(filter.locator("option:checked")).toHaveText(label);
    await expect(page.locator("main article").first().getByText(label, { exact: true })).toBeVisible();
    await expect(page.locator("[data-home-news-check] time")).toHaveText(newsLibraryMetadata.latestBatchSourceCheckedAt);
    const dates = page.locator("details[data-latest-signals-meta]");
    await expect(dates.locator("time").first()).toBeHidden();
    await dates.locator("summary").press("Enter");
    await expect(dates.locator("time").first()).toBeVisible();
    await expect(dates.locator("time")).toHaveText([
      newsLibraryMetadata.latestEventDate, newsLibraryMetadata.latestNewsBatch, newsLibraryMetadata.historicalStoreUpdatedAt,
    ]);
  });
}

test("Chinese method headings retain the formal research references and VAR publication boundary", async ({ page }) => {
  await page.goto("/methodology/");
  const headings = await page.locator(".method-row summary h2").allTextContents();
  expect(headings.filter(text => !/[\u3400-\u9fff]/.test(text))).toEqual([]);
  for (const [id, title] of [
    ["panel-lp-whole-path-inference", "Panel LP Whole-Path Inference Research Outcome"],
    ["var-publication-boundary", "VAR Dynamic-Response Publication Boundary"],
  ]) {
    const section = page.locator(`#${id}`);
    await section.locator("summary").press("Enter");
    await expect(section.locator('p[lang="en"]').first()).toContainText(title);
  }
  const boundary = page.locator("#var-publication-boundary");
  await expect(boundary).toContainText("目前没有获准的替代诊断或模型扩展");
  await expect(boundary.getByRole("link", { name: "发布边界登记" })).toHaveAttribute("href", /\/var-publication-boundary\/var_dynamic_response_publication_boundary\.json$/);
});
