import { test, expect } from "@playwright/test";

// Election-page economic context and timeline use the shared reviewed-title logic; the title's language
// attributes follow the language actually displayed. Verified with the Šurany battery plant event (Slovakia 2023).
const url = "/politics/slovakia/?context=1&context_elections=el-sk-nrsr-2023-09-30";
const reviewed = "Gotion InoBat Batteries and the Slovak government sign a memorandum on the Šurany plant";
const original = "Gotion InoBat Batteries 与斯洛伐克政府签署苏拉尼工厂谅解备忘录";

for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  test(`Šurany event title in context list and timeline follows the displayed language ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(`${prefix}${url}`, { waitUntil: "networkidle" });
    const item = page.locator("[data-context-events] li").filter({ hasText: "2023-11-22" });
    const heading = item.locator("h5");
    await expect(heading).toHaveText(en ? reviewed : original);
    await expect(heading).toHaveAttribute("lang", en ? "en" : "zh-CN");
    await expect(heading).not.toHaveAttribute("data-original-language", /.+/);
    await expect(item).not.toContainText("Original title");
    const step = page.locator("[data-context-timeline] li").filter({ hasText: "2023-11-22" }).locator("p[lang]");
    await expect(step).toHaveText(en ? reviewed : original);
    await expect(step).toHaveAttribute("lang", en ? "en" : "zh-CN");
    await expect(step).not.toHaveAttribute("data-original-language", /.+/);
  });

  test(`analysis workbench header is one sentence; comparison entry keeps only the operating sentence ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(`${prefix}/models/?tab=compare`, { waitUntil: "networkidle" });
    await expect(page.locator("main > header p").first()).toHaveText(en ? "Choose an analysis method or compare national economic observations." : "选择分析方法，或比较各国经济观测。");
    await expect(page.locator("#cross-country-comparison-title + p")).toHaveText(en ? "Choose an indicator, 2–10 countries and a period." : "选择指标、2–10 个国家与时期。");
  });
}
