import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { Observation } from "../../src/types/Observation";

const observations: Observation[] = JSON.parse(readFileSync("src/data/observations/observations.json", "utf8")).records;

for (const en of [true, false]) {
  const prefix = en ? "/en" : "";
  const language = en ? "English" : "Chinese";

  test(language + " map selection survives reload and language switching before opening a sourced policy comparison", async ({page}) => {
    await page.goto(prefix + "/");
    const czechia = page.locator(".home-country-selector").getByRole("button", {name:"CZ", exact:true});
    await czechia.click();
    await expect(page).toHaveURL(/country=czechia/);
    await page.reload();
    await expect(czechia).toHaveAttribute("aria-pressed","true");
    await page.locator("header").getByRole("link", {name:en ? "中文" : "English", exact:true}).click();
    await expect(czechia).toHaveAttribute("aria-pressed","true");
    await expect(page).toHaveURL(en ? /\/\?country=czechia/ : /\/en\/\?country=czechia/);
    const nav = page.locator("[data-map-research]");
    await nav.locator("summary").click();
    await nav.locator('a[href*="/energy_dependency_transition/"]').click();
    const peer = page.getByRole("checkbox", {name:en ? "斯洛伐克" : "Slovakia", exact:true});
    await peer.check();
    await page.locator("[data-theme-policy-window]").click();
    await expect(page.locator("[data-policy-peer]")).toHaveValue("slovakia");
    await expect(page.locator("[data-policy-record]")).toContainText("2023-12-21");
    await expect(page.locator("[data-policy-means]")).toHaveAttribute("data-gate","full");
    await expect(page.locator("[data-policy-record] a")).toHaveAttribute("href",/^https:/);
  });

  test(language + " fiscal workspace carries countries, dates and GDP growth through a real source-linked CSV", async ({page}) => {
    await page.goto(prefix + "/workspaces/fiscal_macro_conditions/?countries=hungary,poland&from=2022&to=2024");
    const link = page.locator('[data-workspace-annual-compare="real_gdp_growth"]');
    await expect(link).toBeVisible();
    await expect(page.locator('[data-workspace-evidence="real_gdp_growth:historical_annual"] [data-workspace-annual-compare]')).toHaveCount(0);
    await link.click();
    const panel = page.locator("[data-national-comparison]");
    await expect(panel.locator("fieldset input:checked")).toHaveCount(2);
    await expect(panel.getByLabel(en ? "From period" : "起始时期",{exact:true})).toHaveValue("2022");
    await expect(panel.getByLabel(en ? "To period" : "结束时期",{exact:true})).toHaveValue("2024");
    await expect(panel.getByLabel(en ? "Indicator" : "指标",{exact:true})).toHaveValue("annual:real_gdp_growth");
    const download = page.waitForEvent("download");
    await panel.getByRole("button",{name:en ? "Export actual observations (CSV)" : "导出实际观测（CSV）",exact:true}).click();
    const path = await (await download).path();
    const exported: {country:string;period:string;value:string;unit:string;source_url:string}[] = JSON.parse(execFileSync("python3",
      ["-c","import csv,json,sys; print(json.dumps(list(csv.DictReader(open(sys.argv[1], encoding='utf-8-sig')))))",path!],{encoding:"utf8"}));
    const expected = observations.filter(o => ["hungary","poland"].includes(o.country_slug) && o.indicator === "real_gdp_growth" && o.year >= 2022 && o.year <= 2024);
    expect(expected).toHaveLength(6);
    expect(exported).toHaveLength(expected.length);
    for (const o of expected) {
      const row = exported.find(r => r.country === o.country_slug && Number(r.period) === o.year);
      expect(row).toMatchObject({unit:o.unit, source_url:o.source_url});
      expect(Number(row!.value)).toBe(o.value);
    }
  });

  test(language + " methodology explains then opens the energy specification on its common sample", async ({page}) => {
    await page.goto(prefix + "/methodology/#exploratory-annual-panel");
    await page.locator('#exploratory-annual-panel a[href*="panel_preset=energy"]').click();
    const panel = page.locator("[data-exploratory-annual-panel]");
    await expect(panel.locator("[data-complete-count]")).toHaveText("84");
    await panel.getByRole("button",{name:en ? "Compare associations on the common sample" : "比较共同样本上的估计关联",exact:true}).click();
    await expect(panel.locator('[data-panel-lag-result] tr[data-term="energy_dependency"][data-lag="2"]')).toContainText("0.02723");
  });

  test(language + " comparative election case opens historical rules for the case countries", async ({page}) => {
    await page.goto(prefix + "/workspaces/#featured-research-title");
    await expect(page.locator("[data-related-case-links]")).toHaveCount(0);
    await page.locator('[data-home-case="d4"] a').click();
    await page.locator('[data-research-study] a[href*="institution_countries"]').click();
    const grid = page.locator("#institution-history-comparison");
    await expect(grid.getByRole("combobox")).toBeVisible();
    await grid.getByRole("combobox").selectOption("2012-06-30");
    const row = grid.locator('[data-institution-dimension="electoral_system"]');
    for (const slug of ["czechia","germany","hungary","poland"]) {
      await expect(row.locator(`[data-institution-country="${slug}"]`)).toBeVisible();
    }
    await expect(row.locator('[data-institution-country="hungary"] [data-institution-state="in_force_not_yet_applied"]')).toBeVisible();
  });
}
