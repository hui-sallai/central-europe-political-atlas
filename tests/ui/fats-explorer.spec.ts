import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";

const mirror = "/research-data/fats_observations.json";
const normalizedSha = "3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a";

for (const en of [true, false]) {
  const language = en ? "English" : "Chinese";
  const path = en ? "/en/data/" : "/data/";
  const records = en ? "Annual records, components and source flags" : "逐年记录、分子分母与来源标记";
  const sources = en ? "Sources, definitions and comparability" : "来源、定义与可比性";
  const reporting = en ? "Reporting countries" : "报告国家";

  test(language + " FATS loads the exact mirror on demand and preserves qualified research selections", async ({ page }, info) => {
    const requests: string[] = [];
    page.on("request", request => { if (request.url().endsWith(mirror)) requests.push(request.url()); });
    await page.goto(path);
    const nav = page.getByRole("navigation", { name: en ? "Data groups" : "数据组" });
    await expect(nav).toBeVisible();
    expect(requests).toHaveLength(0);
    const download = page.waitForResponse(response => response.url().endsWith(mirror));
    const start = performance.now();
    await nav.getByRole("link", { name: /FATS/ }).click();
    const panel = page.locator("[data-fats-explorer]");
    const group = panel.getByRole("group", { name: reporting });
    await expect(group.getByRole("checkbox")).toHaveCount(10);
    const coldReady = performance.now() - start;
    const response = await download;
    expect(response.ok()).toBeTruthy();
    const body = await response.body();
    expect(body.length).toBe(7483954);
    expect(createHash("sha256").update(body).digest("hex")).toBe(normalizedSha);
    expect(requests).toHaveLength(1);
    const timing = await page.evaluate(path => {
      const entry = performance.getEntriesByType("resource").find(r => new URL(r.name).pathname === path) as PerformanceResourceTiming;
      return { durationMs: entry.duration, transferBytes: entry.transferSize, encodedBytes: entry.encodedBodySize, decodedBytes: entry.decodedBodySize };
    }, mirror);
    expect(timing.decodedBytes).toBe(body.length);
    const warm = performance.now();
    await group.getByRole("checkbox", {name: en ? "Hungary" : "匈牙利", exact: true}).check();
    await group.getByRole("checkbox", {name: en ? "Czechia" : "捷克", exact: true}).check();
    await expect(panel.locator("[data-fats-year] option")).toHaveText(["2021","2022","2023","2024"]);
    const select = panel.getByLabel(en ? "Industry (NACE Rev. 2)" : "行业（NACE Rev. 2）");
    await select.selectOption("C29_C30");
    await expect(panel.locator("[data-fats-year]")).toBeDisabled();
    await expect(panel.locator("[data-fats-common-years]")).toContainText(en ? "No common year" : "没有共同可用年份");
    const scope = panel.getByLabel(en ? "Comparison scope" : "比较范围");
    await scope.selectOption("qualified");
    await expect(panel.locator("[data-fats-year] option")).toHaveText(["2021","2022","2023","2024"]);
    await expect(panel.getByRole("list",{name:en ? "Selected year values":"所选年份的数值"})).toContainText("88.67 %");
    const warmMs = performance.now() - warm;
    expect(requests).toHaveLength(1);
    await info.attach("FATS actual static HTTP timing", {contentType:"application/json", body:JSON.stringify({
      project:info.project.name,language,coldReadyMs:coldReady,firstRequest:timing,
      threeSelectionChangesMs:warmMs,additionalMirrorRequests:requests.length-1,additionalMirrorBytes:0,
    })});
    await panel.getByText(records,{exact:true}).click();
    const cz = panel.locator('[data-fats-row="czechia:2024"]');
    await expect(cz).toContainText("80.68 %");
    await expect(cz).toContainText("158,579");
    await expect(cz).toContainText("196,555");
    const firstMarker = panel.locator('circle[role="button"]').first();
    await firstMarker.focus();
    await firstMarker.press("ArrowRight");
    await expect(panel.locator('circle[role="button"]').nth(1)).toBeFocused();
    await panel.getByText(sources,{exact:true}).click();
    await expect(panel.getByRole("link",{name:"10.2908/FATS_ACTIV",exact:true}).first()).toHaveAttribute("href",/doi.org\/10.2908\/FATS_ACTIV/i);
    await expect(panel).toContainText("2026-11-29T22:31:43.494Z");
    await page.goBack();
    await expect(scope).toHaveValue("strict");
    await page.goForward();
    await expect(scope).toHaveValue("qualified");
    await page.reload();
    await expect(scope).toHaveValue("qualified");
    await expect(select).toHaveValue("C29_C30");
    await expect(group.getByRole("checkbox",{checked:true})).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  });

  test(language + " FATS retains confidential checks, Poland’s breaks and unsupported histories", async ({page}) => {
    await page.goto(path + "?tab=fats&fats_countries=serbia&fats_measure=value_added&fats_industry=C19&fats_year=2021");
    const panel = page.locator("[data-fats-explorer]");
    await panel.getByText(records,{exact:true}).click();
    const row = panel.locator('[data-fats-row="serbia:2021"]');
    await expect(row).toContainText("99.5 %");
    await expect(row).toContainText("527.36");
    await expect(row).toContainText(en ? "Exact industry · direct cell confidential" : "精确行业 · 直接观测保密");
    await row.getByText("SBS · C19",{exact:true}).click();
    await expect(row.locator("details")).toContainText("b|C");
    await expect(row.locator("details .metric-number").first()).toContainText("—");
    await panel.getByLabel(en ? "Comparison scope" : "比较范围").selectOption("strict");
    await expect(panel.locator("[data-fats-year] option")).not.toContainText(["2021"]);
    await page.goto(path+"?tab=fats&fats_countries=poland,serbia&fats_framework=ifats_fats&fats_scope=published&fats_year=2018");
    await expect(panel.locator("[data-fats-year]")).toBeDisabled();
    await expect(panel.locator("[data-fats-poland]")).toContainText("2023");
    await panel.getByText(records,{exact:true}).click();
    await expect(panel.locator('[data-fats-row="poland:2018"]')).toContainText("bd");
    await expect(panel.locator('[data-fats-row="poland:2018"]')).toContainText("30.19 %");
    await expect(panel.locator('[data-fats-row="serbia:2018"] .metric-number').first()).toContainText("—");
    await expect(panel.locator('circle[role="button"][aria-label*="2021"]')).toHaveCount(0);
    await page.goto(path+"?tab=fats&fats_countries=serbia,unknown&fats_industry=C999");
    await expect(panel.getByRole("alert")).toContainText("C999");
    await expect(panel.getByRole("alert")).toContainText("unknown");
    await expect(panel.locator("[data-fats-year]")).toHaveCount(0);
  });

  test(language+" FATS controller links use the foreign-controlled denominator and support published levels", async ({page}) => {
    await page.goto(path+"?tab=fats&fats_countries=austria&fats_controller=DE&fats_year=2024");
    const panel = page.locator("[data-fats-explorer]");
    const ref = panel.getByRole("list",{name:en ? "Selected year values":"所选年份的数值"});
    await expect(ref).toContainText("47.18 %");
    const controller = panel.getByLabel(en ? "Ultimate controlling economy" : "最终控制经济体");
    await expect(controller).toHaveValue("DE");
    await expect(controller.locator('option[value="INT_EU"]')).toHaveCount(0);
    await panel.getByText(records,{exact:true}).click();
    const row = panel.locator('[data-fats-row="austria:2024"]');
    await expect(row).toContainText("324,406");
    await expect(row).toContainText("687,629");
    await expect(row.getByRole("link",{name:"ctrl_detail:AT:2024:B-S_X_O_S94:EMP_NR:WRL_REST"})).toHaveAttribute("href",/fats_ctrl/);
    await panel.getByLabel(en ? "Value displayed" : "展示数值").selectOption("level");
    await expect(ref).toContainText(en ? "324,406 persons" : "324,406 人");
  });
}
