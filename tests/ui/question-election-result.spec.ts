import { expect, test } from "@playwright/test";

for (const prefix of ["", "/en"]) {
  const en = prefix === "/en";
  test(`German election question answers only for series observed in both ballots ${en ? "en" : "zh"}`, async ({ page }) => {
    await page.goto(prefix + "/politics/?election=el-de-bt-2002-09-22&compare=el-de-bt-2025-02-23&comparison_mode=verified#politics-compare-title");
    const panel = page.locator("[data-politics-compare]");
    const result = panel.locator("[data-verified-share-summary]");
    const chart = panel.locator("[data-election-grouped-bars] figcaption");
    await expect(result).toHaveText(en
      ? "Among 9 official party series with published second-vote shares in both elections, 3 had a higher share in 2025 than in 2002, 4 had a lower share and 2 had the same published share."
      : "按官方公布的第二票得票率，两届均有记录的 9 个政党序列中，2025 年比 2002 年高的有 3 个，低的有 4 个，持平的有 2 个。");
    await expect(chart).toContainText("2002 / 2025");
    const comparison = panel.getByRole("combobox", {name: en ? "Compare 2002 with" : "将 2002 年与以下选举比较", exact:true});
    await expect(comparison).toHaveValue("el-de-bt-2025-02-23");
    await comparison.selectOption("el-de-bt-2021-09-26");
    await expect(result).toHaveText(en
      ? "Among 10 official party series with published second-vote shares in both elections, 5 had a higher share in 2021 than in 2002, 4 had a lower share and 1 had the same published share."
      : "按官方公布的第二票得票率，两届均有记录的 10 个政党序列中，2021 年比 2002 年高的有 5 个，低的有 4 个，持平的有 1 个。");
    await expect(chart).toContainText("2002 / 2021");
    await expect(page).toHaveURL(/compare=el-de-bt-2021-09-26/);
  });
}
