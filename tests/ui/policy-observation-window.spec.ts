import { expect, test } from "@playwright/test";

const cases = [
  { country: "czechia", event: "cz-2023-10-16-repowereu-plan", stage: "cz-e2-05-repowereu-prefinancing", date: "2023-12-21", peer: "slovakia", source: "prc_hicp_minr" },
  { country: "hungary", event: "hu-2022-08-12-catl-debrecen", stage: "hu-e21-13-permit-fourth-amendment", date: "2025-11-17", peer: "austria", source: "sts_inpr_m" },
];

for (const en of [true, false]) for (const c of cases) {
  test(`research directory opens ${c.country} monthly evidence within its case · ${en ? "en" : "zh"}`, async ({ page }) => {
    await page.goto(en ? "/en/workspaces/" : "/workspaces/");
    await page.locator(`[data-home-case="${c.event}"] a`).click();
    const window = page.locator(`[data-case-study="${c.event}"] [data-policy-window]`);
    await window.locator("summary").first().click();
    await expect(window.locator("[data-policy-anchor]")).toHaveValue(c.stage);
    await expect(window.locator("[data-policy-record]")).toContainText(c.date);
    await expect(window.locator("a[href*='policy_anchor']")).toHaveAttribute("href", new RegExp("policy_anchor=" + c.stage));
  });

  test(`${en ? "English" : "Chinese"} ${c.country} policy dates, comparable months and source links`, async ({ page }) => {
    const models = en ? "/en/models/" : "/models/";
    const q = new URLSearchParams({ tab: "run", skill: "event_window_analysis", section: "case",
      country: c.country, event: c.event, policy_anchor: c.stage, policy_peer: c.peer, policy_pre: "12", policy_post: "6" });
    await page.goto(models + "?" + q);
    const panel = page.locator("[data-policy-window]");
    const chosen = await panel.locator("[data-policy-anchor] option:checked").innerText();
    await expect(panel.locator("[data-policy-record]")).toContainText(chosen.split(" · ").slice(0, 2).join(" · "));
    await expect(panel.locator("[data-policy-record]")).toContainText(c.date);
    const heading = panel.locator("summary").first();
    await expect(heading).toBeInViewport();
    await expect.poll(() => heading.evaluate(el => {
      const box = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
    })).toBe(true);
    await expect(panel.locator("[data-policy-record] a")).toHaveAttribute("href", /^https:/);
    await expect(panel.locator("[data-policy-peer]")).toHaveValue(c.peer);
    await expect(panel.locator("[data-policy-means]")).toHaveAttribute("data-gate", "full");
    await expect(panel.locator("[data-policy-coverage]")).toContainText("12 / 6");
    await expect(panel.locator(`a[href*="${c.source}"]`).last()).toBeVisible();
    await panel.locator("[data-chart-table] summary").click();
    await expect(panel.locator("[data-chart-observations] tbody tr")).toHaveCount(38);
    await expect(panel.locator("[data-chart-observations] tbody tr").first().locator("td").nth(1)).toHaveText(/[0-9]/);
    await panel.locator("[data-policy-pre]").selectOption("6");
    await expect(panel.locator("[data-policy-means]")).toHaveAttribute("data-gate", "exploratory");
    const shared = await panel.getByRole("link", {name:en ? "Link to this policy window" : "此政策窗口的研究链接"}).getAttribute("href");
    await page.goto(shared!);
    await expect(panel.locator("[data-policy-pre]")).toHaveValue("6");
    if (c.country === "hungary") {
      await panel.locator("[data-policy-anchor]").selectOption("hu-e21-15-occupancy-first-phase");
      await expect(panel.locator("[data-policy-insufficient]")).toBeVisible();
      await expect(panel.locator("[data-policy-means]")).toHaveCount(0);
    }
    await expect(panel).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
    q.set("policy_anchor", "unknown-record");
    await page.goto(models + "?" + q);
    await expect(panel.getByRole("status")).toContainText(en ? "unavailable milestone" : "不可用");
    await expect(panel.locator("[data-policy-means]")).toHaveCount(0);
  });
}
