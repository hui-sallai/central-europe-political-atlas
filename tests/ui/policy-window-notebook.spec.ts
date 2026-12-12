import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { parseNotebook } from "../../src/lib/researchNotebook";
import { activeNotebookRaw } from "./notebook-storage";

const event = "cz-2023-10-16-repowereu-plan";
for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  test(`policy edits survive immediate refresh without opening a share link · ${prefix || "zh"}`, async ({ page }) => {
    await page.goto(`${prefix}/models/?tab=run&skill=event_window_analysis&country=czechia&event=${event}&section=case`);
    const panel = page.locator("[data-policy-window]");
    await panel.locator("summary").first().click();
    const anchor = panel.locator("[data-policy-anchor]");
    const peer = panel.locator("[data-policy-peer]");
    const pre = panel.locator("[data-policy-pre]");
    const post = panel.locator("[data-policy-post]");
    await anchor.selectOption("cz-e2-03-council-adoption");
    await peer.selectOption("germany");
    await pre.selectOption("8");
    await post.selectOption("4");
    await page.reload();
    await expect(anchor).toHaveValue("cz-e2-03-council-adoption");
    await expect(peer).toHaveValue("germany");
    await expect(pre).toHaveValue("8");
    await expect(post).toHaveValue("4");
    await expect(panel.locator("[data-policy-coverage]")).toContainText("8 / 4");
    await peer.selectOption("");
    await page.reload();
    await expect(peer).toHaveValue("");
    expect(new URL(page.url()).searchParams.has("policy_peer")).toBe(false);
    await expect(pre).toHaveValue("8");
  });

  test(`original case and custom policy windows survive Notebook export and reopen · ${prefix || "zh"}`, async ({ page }) => {
    const url = `${prefix}/models/?tab=run&skill=event_window_analysis&country=czechia&event=${event}&section=case`;
    await page.goto(url);
    const panel = page.locator("[data-policy-window]");
    await panel.locator("summary").first().click();
    const peer = panel.locator("[data-policy-peer]");
    await peer.selectOption("germany");
    await panel.locator("[data-policy-pre]").selectOption("6");
    await panel.locator("[data-policy-post]").selectOption("6");
    await expect(panel.locator("[data-policy-means]")).toContainText("22.18");
    const link = await panel.locator("a[href*='policy_anchor']").getAttribute("href");
    const source = await panel.locator("[data-policy-record] a").getAttribute("href");
    const count = (n: number) => expect.poll(async () => JSON.parse(await activeNotebookRaw(page)).items?.length).toBe(n);
    await panel.locator("[data-notebook-add]").click();
    await count(1);
    await page.getByRole("button", { name: en ? "Save original case to Notebook" : "保存原案例到研究笔记" }).click();
    await count(2);
    await panel.locator("[data-policy-post]").selectOption("7");
    await panel.locator("[data-notebook-add]").click();
    await count(3);

    await page.locator("header a[href*='notebook']").first().click();
    await expect(page.locator("[data-notebook-item]")).toHaveCount(3);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: en ? "Download active notebook JSON backup" : "下载当前笔记 JSON 备份" }).click(),
    ]);
    const book = parseNotebook(await readFile(await download.path(), "utf8"));
    const [first, original, second] = book.items;
    expect(first.countries).toEqual(["czechia", "germany"]);
    expect(first.metadata.filters).toMatchObject({
      policy_anchor: "cz-e2-05-repowereu-prefinancing", milestone_date: "2023-12-21",
      policy_peer: "germany", policy_pre: 6, policy_post: 6, pre_observations: 6, post_observations: 6,
    });
    expect(first.periods[0]).toBe("2023-06");
    expect(first.periods.at(-1)).toBe("2024-06");
    expect(first.url).toEqual(new URL(link!, "https://hy-central-europe-analysis.org").href);
    const sources = book.sources.filter(s => first.source_ids.includes(s.id));
    expect(sources.map(s => s.url)).toContain(source);
    expect(sources.find(s => s.institution === "Eurostat")?.url).toContain("prc_hicp_minr");
    expect(original.countries).toEqual(["czechia", "slovakia"]);
    expect(original.metadata.filters).toMatchObject({ window_months: 12, comparison: "slovakia" });
    expect(original.url).not.toContain("policy_anchor");
    expect(second.metadata.filters?.policy_post).toBe(7);
    expect(second.identity).not.toBe(first.identity);

    const saved = new URL(first.url);
    await page.goto(saved.pathname + saved.search + saved.hash);
    await expect(peer).toHaveValue("germany");
    await expect(panel.locator("[data-policy-pre]")).toHaveValue("6");
    await expect(panel.locator("[data-policy-post]")).toHaveValue("6");
    await expect(panel.locator("[data-policy-means]")).toContainText("22.18");
    await peer.selectOption("");
    await panel.locator("[data-notebook-add]").click();
    await count(4);
    const single = parseNotebook(await activeNotebookRaw(page)).items[3];
    expect(single.countries).toEqual(["czechia"]);
    expect(single.url).not.toContain("policy_peer");
  });
}
