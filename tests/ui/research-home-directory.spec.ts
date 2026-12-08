import { expect, test } from "@playwright/test";
import { researchHeadlines } from "../../src/content/researchHeadlines";
import { selectResearchHeadlines } from "../../src/lib/researchHeadlineRotation";

for (const locale of ["zh-CN", "en"] as const) {
  test(`all country headlines can be featured in ${locale}`, () => {
    const entries = researchHeadlines(locale);
    const seen = new Set<string>();
    for (let visit = 0; visit < 60; visit++) {
      const pair = selectResearchHeadlines(entries, visit);
      expect(new Set(pair.map(entry => entry.country)).size).toBe(2);
      expect(new Set(pair.map(entry => entry.topic)).size).toBe(2);
      for (const entry of pair) seen.add(entry.href);
    }
    expect(seen).toEqual(new Set(entries.map(entry => entry.href)));
  });

  test(`returning to research after refresh and full navigation rotates only the two headlines in ${locale}`, async ({ page }) => {
    const prefix = locale === "en" ? "/en" : "";
    await page.goto(prefix + "/workspaces/");
    const headlines = page.locator("[data-research-headlines] a");
    const groups = page.locator("[data-research-group]");
    const links = () => groups.locator("a").evaluateAll(anchors => anchors.map(a => [a.textContent, a.getAttribute("href")]));
    const original = await links();
    for (const [name, count] of [["tools", 9], ["countries", 10], ["topics", 8], ["cases", 3]] as const) {
      await expect(page.locator(`[data-research-group="${name}"] a`)).toHaveCount(count);
    }
    let lastVisit = -1;
    const countries = new Set<string>();
    for (let visit = 0; visit < 5; visit++) {
      if (visit === 1) await page.reload();
      if (visit > 1) {
        await page.goto(prefix + "/countries/");
        await page.goto(prefix + "/workspaces/");
      }
      await page.waitForFunction(last => Number.isInteger(history.state?.researchHeadlineVisit) && history.state.researchHeadlineVisit > last, lastVisit);
      lastVisit = await page.evaluate(() => history.state.researchHeadlineVisit as number);
      const expected = selectResearchHeadlines(researchHeadlines(locale), lastVisit);
      await expect(headlines).toHaveText(expected.map(item => item.title));
      for (const [index, entry] of expected.entries()) {
        await expect(headlines.nth(index)).toHaveAttribute("href", entry.href);
        countries.add(entry.country);
      }
      expect(await links()).toEqual(original);
    }
    expect(countries.size).toBe(10);
  });
}

for (const locale of ["zh-CN", "en"] as const) {
  const prefix = locale === "en" ? "/en" : "";
  test(`the research section connects the directory, model workbench and scenarios in ${locale}`, async ({ page }) => {
    await page.goto(prefix + "/workspaces/");
    const sections = page.locator("[data-research-sections]");
    const links = sections.getByRole("link");
    await expect(links).toHaveCount(3);
    for (const [index, path] of ["/workspaces/", "/models/?tab=run", "/scenarios/"].entries()) {
      await expect(links.nth(index)).toHaveAttribute("href", prefix + path);
    }
    const tools = page.locator('[data-research-group="tools"] a');
    await expect(tools).toHaveCount(9);
    expect(await tools.evaluateAll(nodes => nodes.every(node => {
      const p = new URL((node as HTMLAnchorElement).href).searchParams;
      return ["country", "geo", "election", "compare", "shock", "from", "to"].every(key => !p.has(key));
    }))).toBe(true);
    const methodLabels = await tools.evaluateAll(nodes => nodes.flatMap(node => {
      const skill = new URL((node as HTMLAnchorElement).href).searchParams.get("skill");
      return skill ? [{ skill, label: node.textContent ?? "" }] : [];
    }));
    for (const index of [1, 2, 0]) {
      await links.nth(index).click();
      await expect(links.nth(index)).toHaveAttribute("aria-current", "page");
      if (index === 1) {
        const picker = page.getByRole("combobox", {name: locale === "en" ? "Research method" : "研究方法", exact:true});
        for (const {skill, label} of methodLabels) {
          await expect(picker.locator(`option[value="${skill}"]`)).toHaveText(label);
        }
      }
      await expect(page.locator("header.site-header a[href$='/workspaces/'][aria-current]").first()).toBeAttached();
      await expect(page.locator('header.site-header a:not([hreflang])[href$="/models/"], header.site-header a:not([hreflang])[href$="/scenarios/"]')).toHaveCount(0);
    }
  });

  test(`the election comparison method starts with country and restores the selected elections in ${locale}`, async ({ page }) => {
    const en = locale === "en";
    await page.goto(prefix + "/workspaces/");
    await page.locator('[data-research-group="tools"] a[href*="view=election-comparison"]').click();
    const entry = page.locator("[data-election-comparison-entry]");
    const country = entry.getByRole("combobox", {name: en ? "Country" : "国家", exact:true});
    await expect(country).toHaveValue("");
    await country.selectOption("germany");
    const baseline = entry.getByRole("combobox", {name:en ? "Baseline election" : "基准届次", exact:true});
    const peer = entry.getByRole("combobox", {name:en ? "Comparison election" : "比较届次", exact:true});
    await baseline.selectOption("el-de-bt-2002-09-22");
    await peer.selectOption("el-de-bt-2025-02-23");
    await page.reload();
    await expect(baseline).toHaveValue("el-de-bt-2002-09-22");
    await expect(peer).toHaveValue("el-de-bt-2025-02-23");
    await expect(entry.getByRole("link", {name: en ? "Compare results" : "比较结果", exact: true})).toHaveAttribute("href", /election=el-de-bt-2002-09-22&compare=el-de-bt-2025-02-23/);
  });
}
