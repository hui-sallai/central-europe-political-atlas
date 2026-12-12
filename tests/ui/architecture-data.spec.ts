import {test, expect, type Page, type Locator} from "@playwright/test";
import {readFile} from "node:fs/promises";

async function rows(page: Page, action: Locator) {
  const wait = page.waitForEvent("download");
  await action.click();
  const csv = await readFile(await (await wait).path(), "utf8");
  return csv.trimEnd().split(/\r?\n/).slice(1);
}

for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  const path = prefix + "/data/?compare_countries=austria,croatia&comparison_indicator=annual:real_gdp_growth&compare_from=2000&compare_to=2002";

  test("Source CSV waits for the same annual history as comparison · " + (prefix || "zh"), async ({page}) => {
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const requested: string[] = [];
    page.on("request", r => {
      if (/\/(annual_history_runtime|monthly-comparison|serbia_sors_runtime)\.json$/.test(r.url())) requested.push(r.url().split("/").at(-1)!);
    });
    await page.route("**/annual_history_runtime.json", async route => {await pending; await route.continue();});
    const raw = page.locator('[data-snapshot-scope="annual"]');
    const csv = raw.getByRole("button", {name: en ? "Download filtered observations (CSV)" : "下载当前筛选结果（CSV）"});
    try {
      await page.goto(path, {waitUntil:"domcontentloaded"});
      await page.locator("details.mt-8 > summary").click();
      await expect(raw.locator("[data-source-scope]")).toContainText(en ? "Austria" : "奥地利");
      await expect(csv).toBeDisabled();
      await expect(raw.getByRole("button", {name:en ? "Export research snapshot" : "导出研究快照"})).toBeDisabled();
    } finally {release();}
    await expect(csv).toBeEnabled();
    await expect(raw.locator("[data-source-scope]")).toContainText("1996–2025");
    const complete = await rows(page, csv);
    expect(complete).toHaveLength(30);
    expect(complete.every(line => line.startsWith('"austria","real_gdp_growth"'))).toBe(true);
    const comparison = await rows(page, page.locator("#comparison-download .cta-dark"));
    expect(comparison).toHaveLength(6);
    expect(comparison.every(line => /^"(austria|croatia)","200[0-2]"/.test(line) && line.includes("https://"))).toBe(true);
    expect(requested).toEqual(["annual_history_runtime.json"]);
  });

  test("Source filters, SORS layer and comparison survive reload and back independently · " + (prefix || "zh"), async ({page}) => {
    await page.goto(path);
    const compare = page.locator("[data-national-comparison]");
    await expect(compare.locator("fieldset input:checked")).toHaveCount(2);
    await page.locator("details.mt-8 > summary").click();
    const raw = page.locator('[data-snapshot-scope="annual"]');
    const metric = raw.getByRole("combobox",{name: en ? "Indicator" : "指标", exact:true});
    await raw.getByRole("combobox",{name:en ? "Country" : "国家", exact:true}).selectOption("serbia");
    await metric.selectOption("average_net_earnings");
    await expect(page).toHaveURL(url => url.searchParams.get("raw_indicator")==="average_net_earnings" && url.searchParams.get("raw_country")==="serbia");
    const control = raw.getByRole("button",{name:en ? "Download filtered observations (CSV)" : "下载当前筛选结果（CSV）"});
    const selected = await rows(page,control);
    expect(selected).toHaveLength(27);
    expect(selected[0]).toContain('"2025","109462"');
    expect(selected.every(row => row.includes('"serbia_sors_descriptive"'))).toBe(true);
    await compare.getByRole("textbox",{name:en ? "From period" : "起始时期", exact:true}).fill("2001");
    await expect(page).toHaveURL(url => url.searchParams.get("compare_from")==="2001");
    await page.reload();
    await expect(metric).toHaveValue("average_net_earnings");
    await expect(compare.locator("fieldset input:checked")).toHaveCount(2);
    await expect(compare.locator("#comparison-result-scope")).toContainText("4");
    expect(await rows(page,control)).toEqual(selected);
    await page.goto(prefix + "/methodology/");
    await page.goBack();
    await expect(metric).toHaveValue("average_net_earnings");
    await expect(compare.locator("#comparison-result-scope")).toContainText("4");
    expect(await rows(page,control)).toEqual(selected);
  });
}

test("Unavailable history never silently exports a partial source CSV",async({page})=>{
  await page.route("**/annual_history_runtime.json", route=>route.fulfill({status:503,body:"Unavailable"}));
  await page.goto("/en/data/?country=austria&indicator=real_gdp_growth&records=1");
  const raw=page.locator('[data-snapshot-scope="annual"]');
  await expect(raw.locator("[data-source-scope]")).toContainText("Incomplete source load");
  const control=raw.getByRole("button",{name:"Download filtered observations (CSV)"});
  await expect(control).toBeDisabled();
  await expect(page.locator("#comparison-download .cta-dark")).toBeDisabled();
  await page.unroute("**/annual_history_runtime.json");
  await raw.locator("[data-source-scope] button").click();
  await expect(control).toBeEnabled();
  expect(await rows(page,control)).toHaveLength(30);
});
