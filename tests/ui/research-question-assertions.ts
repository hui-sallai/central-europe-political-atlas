import { expect, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const { parseCsv } = createRequire(process.cwd() + "/package.json")("./scripts/political-data/germany/csv.mjs") as {
  parseCsv(text: string, delimiter: string): string[][];
};

async function download(page: Page, link: Locator) {
  const waiting = page.waitForEvent("download");
  await link.click();
  const file = await waiting;
  expect(await file.failure()).toBeNull();
  return readFile((await file.path())!, "utf8");
}

async function csv(page: Page, link: Locator) {
  const [header, ...rows] = parseCsv((await download(page, link)).replace(/^\uFEFF/, ""), ",");
  return rows.map(values => Object.fromEntries(header.map((name, i) => [name, values[i]])));
}

function selectedPoint(chart: Locator, x: number) {
  return chart.locator(`svg[data-chart] circle[aria-label*=" · ${x}:"]`);
}

async function growth(page: Page, en: boolean) {
  const panel = page.locator("[data-atlas-growth-result]");
  await expect(panel).toContainText("100");
  await page.getByRole("combobox",{name:en ? "Start year" : "起始年份",exact:true}).selectOption("2017");
  await page.getByRole("button", {name:en ? "Estimate association" : "估计关联", exact:true}).click();
  await expect(panel).toContainText("90");
  await expect(panel.locator("[data-model-answer]")).toContainText("−0.023");
  const { model, result } = JSON.parse(await download(page, panel.getByRole("button", {name:/JSON/})));
  expect(model).toBe("growth-unemployment");
  expect(result.parameters.startYear).toBe(2017);
  expect(result.points).toHaveLength(90);
  expect(result.coefficient).toBeCloseTo(-0.023, 3);
  const plotted = await panel.locator("svg").evaluate(svg => {
    const ticks = [...svg.querySelectorAll("text")];
    const left = ticks[0], right = ticks[ticks.length-1];
    const x = (tick: Element) => Number(tick.getAttribute("x"));
    return Number(left.textContent) + (Number(svg.querySelector("circle")!.getAttribute("cx")) - x(left))
      * (Number(right.textContent) - Number(left.textContent)) / (x(right) - x(left));
  });
  expect(plotted).toBeCloseTo(result.coefficient, 9);
  expect(result.confidenceInterval95.lower).toBeCloseTo(-0.103, 3);
  expect(result.confidenceInterval95.upper).toBeCloseTo(0.056, 3);
}

async function electricity(page: Page, en: boolean) {
  const form = page.locator("[data-atlas-electricity]");
  await expect(form.locator("[data-cost-change]")).toBeVisible();
  await form.getByRole("combobox",{name:en ? "Country" : "国家",exact:true}).selectOption("serbia");
  await form.getByLabel(en ? "Customer type" : "用户类型").selectOption("household");
  await form.getByLabel(en ? "Price year" : "电价年份").selectOption("2024");
  await form.getByLabel(en ? "Price change (%)" : "电价变动（%）").fill("10");
  await expect(form.locator("[data-cost-change]")).toContainText("32.85");
  await expect(form.locator("[data-model-answer]")).toContainText("361.35");
  const figure = form.locator("figure");
  await expect(figure).toContainText("328.50");
  await expect(figure).toContainText("361.35");
  const { result } = JSON.parse(await download(page, form.getByRole("button",{name:/JSON/})));
  expect(result).toMatchObject({country:"serbia",year:2024,sector:"household",shockPercent:10,annualKwh:3000});
  expect(result.annualCostEur.change).toBeCloseTo(32.85, 6);
  expect(result.annualCostEur.scenario).toBeCloseTo(361.35, 6);
}

async function exportsQuestion(page: Page, en: boolean) {
  const panel = page.locator("[data-atlas-german-exports]");
  const sentence = panel.locator("[data-answer-sentence]");
  await expect(sentence).toContainText("0.46865");
  await panel.getByLabel(en ? "Export year" : "出口年份").selectOption("2024");
  await panel.getByLabel(en ? "Export destination" : "出口目的地").selectOption("france");
  await panel.getByRole("spinbutton").fill("-10");
  await expect(sentence).toContainText(en ? "France" : "法国");
  await expect(sentence).toContainText("0.73901");
  await expect(selectedPoint(panel, -10)).toHaveAttribute("aria-label", /1,618\.661/);
  const [row] = await csv(page, panel.locator("a[download]"));
  expect(row).toMatchObject({country:"germany",year:"2024",partner:"france",assumed_purchase_change_percent:"-10"});
  expect(Number(row.change)).toBeCloseTo(-12051139072.366, 2);
  expect(Number(row.world_change_percent)).toBeCloseTo(-Number(row.partner_share_of_world_percent) / 10, 8);
  expect(row.source_url).toBe("https://comtradeplus.un.org/");
}

async function prices(page: Page) {
  const panel = page.locator("[data-atlas-hicp]");
  const sentence = panel.locator("[data-answer-sentence]");
  await expect(sentence).toContainText("166.9544");
  await panel.getByRole("spinbutton").fill("3");
  await expect(sentence).toContainText("168.5266");
  await expect(selectedPoint(panel, 3)).toHaveAttribute("aria-label", /168\.527.*2015/);
  const [row] = await csv(page, panel.locator("a[download]"));
  expect(row).toMatchObject({country:"serbia",period:"2026-09",prior_period:"2025-09",assumption_percentage_points:"3"});
  expect(Number(row.scenario)).toBeCloseTo(168.5266, 6);
  expect(Number(row.change)).toBeCloseTo(Number(row.prior_year_index) * 0.03, 6);
  expect(row.source).toContain("Eurostat");
}

async function industry(page: Page, en: boolean) {
  const panel = page.locator("[data-scenario-workbench]");
  const result = panel.locator("[data-scenario-result]");
  await expect(result.locator("[data-answer-sentence]")).toBeVisible();
  await panel.getByRole("combobox",{name:en ? "Country" : "国家",exact:true}).selectOption("poland");
  await panel.getByRole("spinbutton").fill("0");
  await expect(result).toContainText("41.5 → 41.5 / 100");
  await expect(result.locator("[data-answer-sentence]")).toContainText(en ? "matches the 2024 baseline" : "与2024 年基线相同");
  await expect(selectedPoint(panel, 0)).toHaveAttribute("aria-label", /41\.5/);
  const rows = await csv(page, panel.locator("a[download]"));
  const price = rows.find(row => row.indicator === "industrial_electricity_price");
  expect(price).toMatchObject({country:"poland",assumption:"0",baseline_score:"41.5",scenario_score:"41.5",change_index_points:"0"});
  expect(price!.baseline_input).toBe(price!.adjusted_input);
  expect(price!.source_url).toMatch(/^https:/);
}

async function aid(page: Page, en: boolean) {
  const panel = page.locator('[data-funding-research="explorer"]');
  await expect(panel.locator("[data-answer-sentence]")).toContainText("236.9");
  await panel.getByLabel(en ? "Reporting period" : "报告期").selectOption("2019");
  await expect(panel.locator("[data-funding-value]")).toContainText("229.4");
  await expect(panel.locator("[data-answer-sentence]")).toContainText("2019");
  await expect(selectedPoint(panel, 2019)).toHaveAttribute("aria-label", /229\.4/);
  await expect(panel.locator("a[href^='https://']").first()).toHaveAttribute("href", /europa\.eu/);
  await expect(panel.locator("[data-answer-sentence]")).toContainText(en ? "payment records" : "付款记录");
}

async function elections(page: Page, en: boolean) {
  const panel = page.locator("[data-politics-compare]");
  const summary = panel.locator("[data-verified-share-summary]");
  await expect(summary).toContainText(en ? "Among 9 official party series" : "9 个政党序列");
  await panel.getByRole("combobox",{name:en ? "Comparison election" : "比较届次",exact:true}).selectOption("el-de-bt-2021-09-26");
  await expect(summary).toContainText(en ? "Among 10 official party series" : "10 个政党序列");
  const bars = panel.locator("[data-election-grouped-bars]");
  await expect(bars.locator("figcaption")).toContainText("2002 / 2021");
  const rows = await csv(page, panel.getByRole("button",{name:en ? "Export selected comparison CSV" : "导出所选比较 CSV"}));
  const party = rows.find(row => row.series_label === "Die Linke");
  expect(party).toMatchObject({date_a:"2002-09-22",date_b:"2021-09-26"});
  const shares = [Number(party!.published_share_a_percent), Number(party!.published_share_b_percent)];
  expect(shares).toEqual([4, 4.9]);
  expect(Number(party!.share_change_pp_b_minus_a)).toBeCloseTo(0.9);
  const partyBars = bars.locator("div").filter({has:page.getByText("Die Linke",{exact:true})}).first();
  for (const share of shares) await expect(partyBars).toContainText(share.toFixed(1) + "%");
}

export const questionChecks = {growth, electricity, exports:exportsQuestion, prices, industry, aid, elections};
export type ResearchQuestion = keyof typeof questionChecks;
