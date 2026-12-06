import { test, expect } from "@playwright/test";

// The models page no longer inlines the event list, mechanism chains or monthly payload; event data load only
// when an event-analysis method opens, and the comparison workspace loads the shared monthly file.
for (const prefix of ["", "/en"]) {
  const en = !!prefix;
  test(`models page HTML stays light; event data load only for event analysis ${prefix || "zh"}`, async ({ page, request }) => {
    const html = await (await request.get(`${prefix}/models/`)).text();
    expect(html.length).toBeLessThan(2_000_000);
    expect(html).not.toContain('"mechanisms":');
    expect(html).not.toContain('"payload":');

    const requested: string[] = [];
    page.on("request", r => { if (r.url().endsWith("/event-window-data.json")) requested.push(r.url()); });
    await page.goto(`${prefix}/models/?tab=run&skill=reduced_form_var`, { waitUntil: "networkidle" });
    expect(requested).toHaveLength(0);

    await page.goto(`${prefix}/models/?tab=run&skill=event_window_analysis&country=hungary`, { waitUntil: "networkidle" });
    await expect(page.locator("[data-event-workbench-controls]")).toBeVisible();
    await expect(page.locator("[data-event-data-loading]")).toHaveCount(0);
    expect(requested.length).toBeGreaterThan(0);
  });

  test(`failed event data load is reported and can be retried ${prefix || "zh"}`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop-1440", "Failure simulation runs under desktop-1440");
    let fail = true;
    await page.route("**/event-window-data.json", route => fail ? route.abort("failed") : route.continue());
    await page.goto(`${prefix}/models/?tab=run&skill=event_window_analysis&country=hungary`, { waitUntil: "networkidle" });
    await expect(page.locator("[data-event-data-load-failed]")).toContainText(en ? "not evidence that no events are recorded" : "不表示没有登记事件");
    fail = false;
    await page.locator("[data-retry-event-data]").click();
    await expect(page.locator("[data-event-workbench-controls]")).toBeVisible();
    await expect(page.locator("[data-event-data-load-failed]")).toHaveCount(0);
  });
}
