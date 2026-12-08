import {readFile} from "node:fs/promises";
import {expect, test} from "@playwright/test";

for (const locale of ["zh-CN", "en"] as const) {
  const en = locale === "en";
  const prefix = en ? "/en" : "";
  const path = prefix + "/politics/?view=election-comparison";
  const compareLabel = en ? "Compare results" : "比较结果";
  test(`election research selects the country before the elections, ${locale}`, async ({page}) => {
    await page.goto(path);
    const method = page.locator("[data-election-comparison-entry]");
    const country = method.getByRole("combobox", {name: en ? "Country" : "国家", exact:true});
    await expect(method.getByRole("heading", {level:1})).toHaveText(en ? "Parliamentary election results across electoral cycles" : "历届议会选举结果比较");
    await expect(country).toHaveValue("");
    await expect(country.locator("option")).toHaveCount(11);
    await expect(method.getByRole("link", {name: compareLabel})).toHaveCount(0);
    await country.selectOption("slovakia");
    await expect(method).toContainText(en ? "Only one election" : "只收录一届");
    await expect(method.getByRole("link", {name: en ? "View results" : "查看当届结果"})).toHaveAttribute("href", /slovakia.*el-sk-nrsr-2023/);
    await method.getByRole("link", {name:en ? "View results" : "查看当届结果"}).click();
    await expect(page.locator("[data-selected-election]")).toHaveValue("el-sk-nrsr-2023-09-30");
    await page.goBack();
    await country.selectOption("germany");
    await method.getByRole("combobox", {name: en ? "Baseline election" : "基准届次"}).selectOption("el-de-bt-2002-09-22");
    await method.getByRole("link", {name: compareLabel}).click();
    await expect(page.locator("[data-verified-comparison]")).toBeVisible();
    await expect(page.locator('[data-comparison-election="a"]')).toContainText("2002");
    await expect(page.locator('[data-comparison-election="b"]')).toContainText("2025");
    await expect(page.locator("#elections-question [data-verified-share-summary]")).toContainText(/9/);
    const download = page.waitForEvent("download");
    await page.getByRole("button", {name:en ? "Export selected comparison CSV" : "导出所选比较 CSV"}).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("germany-verified-comparison-2002-2025.csv");
    expect(await readFile((await file.path())!, "utf8")).toContain("share_change_pp_b_minus_a");
  });

  test(`election research restores supported choices after an invalid link, ${locale}`, async ({page}) => {
    await page.goto(path + "&country=germany&election=unlisted");
    const method = page.locator("[data-election-comparison-entry]");
    const a = method.getByRole("combobox", {name: en ? "Baseline election" : "基准届次"});
    await expect(a).toHaveValue("");
    await a.selectOption("el-de-bt-2002-09-22");
    await expect(method.getByRole("link", {name:compareLabel})).toBeVisible();
    await page.goto(path + "&country=germany&vote_type=first_vote");
    await expect(method.getByRole("status")).toBeVisible();
    await expect(method.getByRole("link", {name: compareLabel})).toHaveCount(0);
    await method.getByRole("combobox", {name: en ? "Baseline ballot" : "基准选票"}).selectOption("second_vote");
    await expect(method.getByRole("link", {name: compareLabel})).toBeVisible();
  });

  test(`election research passes the selected ballot and chamber, ${locale}`, async ({page}) => {
    await page.goto(path + "&country=hungary");
    const method = page.locator("[data-election-comparison-entry]");
    await method.getByRole("combobox", {name:en ? "Baseline ballot" : "基准选票"}).selectOption("hu_nationality_list_vote");
    await method.getByRole("link", {name: compareLabel}).click();
    await expect(page.locator("[data-selected-vote-type]")).toHaveValue("hu_nationality_list_vote");
    await expect(page.locator("[data-peer-vote-type]")).toHaveValue("hu_nationality_list_vote");

    await page.goto(path + "&country=romania");
    const peers = method.getByRole("combobox", {name:en ? "Comparison election" : "比较届次"});
    await expect(peers).toBeVisible();
    await expect(method).toContainText(en ? "Senate list votes" : "参议院名单票");
    const labels = await peers.locator("option").allTextContents();
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.every(l => l.includes("Senat"))).toBe(true);
    await method.getByRole("link", {name: compareLabel}).click();
    await expect(page.locator("[data-scoped-comparison] [data-comparison-column=romania]")).toHaveCount(2);
    await page.goBack();
    await method.getByRole("combobox", {name:en ? "Chamber" : "议院", exact:true}).selectOption("ro-camera-deputatilor");
    await expect(peers.locator("option").last()).toContainText("Camera Deputaților");
    await method.getByRole("link", {name:compareLabel}).click();
    await expect(page).toHaveURL(/election=el-ro-cd-2020-12-06/);
    await expect(page).toHaveURL(/compare_election=el-ro-cd-2024-12-01/);
    await expect(page.locator("[data-scoped-comparison] [data-comparison-column=romania]")).toHaveCount(2);
  });
}


test("Germany offers first votes only for admitted ballots and preserves the chosen pair", async ({page}) => {
  await page.goto("/en/politics/?view=election-comparison&country=germany&election=el-de-bt-1994-10-16&compare=el-de-bt-1998-09-27");
  const entry = page.locator("[data-election-comparison-entry]");
  await entry.getByRole("combobox", {name:"Baseline ballot"}).selectOption("first_vote");
  await expect(entry.getByRole("combobox", {name:"Comparison ballot"})).toHaveValue("first_vote");
  await entry.getByRole("link", {name:"Compare results"}).click();
  await expect(page.locator("[data-selected-vote-type]")).toHaveValue("first_vote");
  await expect(page.locator("[data-peer-vote-type]")).toHaveValue("first_vote");
  await expect(page.locator("[data-verified-share-summary]")).toHaveCount(0);
});
