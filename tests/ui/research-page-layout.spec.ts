import { expect, test } from "@playwright/test";

const pages = [
  { name: "research", path: "/workspaces/", ready: "[data-research-headlines] a" },
  { name: "regional", path: "/workspaces/regional_development/?countries=hungary&from=2016&to=2025", ready: "[data-workspace-convergence]" },
  { name: "trade", path: "/models/?tab=run&skill=network_dependency&country=hungary&trade_flow=exports&trade_year=2022&trade_metric=partner_hhi", ready: "[data-trade-workbench]" },
  { name: "scenario", path: "/scenarios/?scenario=energy_price_shock&country=poland&shock=30&run=1", ready: "[data-scenario-result]" },
];

for (const prefix of ["", "/en"]) {
  for (const route of pages) {
    test(`Research layout: ${route.name} · ${prefix || "zh"}`, async ({ page }) => {
      await page.goto(prefix + route.path);
      await expect(page.locator(route.ready).first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(main.locator("[data-question-entry]")).toHaveCount(0);
      if (route.name === "research") {
        await expect(main.locator("[data-research-headlines] a")).toHaveCount(2);
        const methods = main.locator('[data-research-group="tools"] a');
        await expect(methods).toHaveCount(9);
        const first = methods.first();
        await first.focus();
        await expect(first).toBeFocused();
        expect(await first.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe("none");
      }

      const problems = await main.evaluate(root => {
        const problems: string[] = [];
        const controls: DOMRect[] = [];
        const figures: DOMRect[] = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) problems.push("Page overflows horizontally");
        for (const el of root.querySelectorAll("h1, h2, h3, select, input[type=number], figure, .analysis-mode-tabs button")) {
          const rect = el.getBoundingClientRect();
          if (!rect.width || !rect.height) continue;
          if (rect.left < -1 || rect.right > innerWidth + 1) problems.push(el.tagName + " extends outside the viewport");
          if (el.matches("select, input")) controls.push(rect);
          if (el.matches("figure")) figures.push(rect);
        }
        for (const control of controls) {
          if (figures.some(figure => Math.min(control.bottom, figure.bottom) - Math.max(control.top, figure.top) > 1
            && Math.min(control.right, figure.right) - Math.max(control.left, figure.left) > 1)) {
            problems.push("A filter overlaps a chart");
          }
        }
        return problems;
      });
      expect(problems).toEqual([]);
    });
  }
}
