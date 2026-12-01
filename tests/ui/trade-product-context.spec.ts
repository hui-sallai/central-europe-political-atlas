import { expect, test } from "@playwright/test";

const mirror = "/research-data/trade_product_observations.json";
for (const en of [true,false]) {
  const prefix = en ? "/en" : "";
  const locale = en ? "en" : "zh";
  test(`Trade network loading notice follows the page language (${locale})`, async ({page})=>{
    let releaseChunk!: () => void;
    let markRequested!: () => void;
    const requested = new Promise<void>(resolve => { markRequested = resolve; });
    const held = new Promise<void>(resolve => { releaseChunk = resolve; });
    await page.route("**/_next/static/chunks/*.js", async route => {
      const response = await route.fetch();
      const body = await response.body();
      // The marker identifies this workbench across content-hashed production builds.
      if (body.includes("data-trade-workbench")) {
        markRequested();
        await held;
      }
      await route.fulfill({response, body});
    });

    try {
      await page.goto(prefix+"/models/?skill=network_dependency", {waitUntil:"domcontentloaded"});
      await requested;
      const notice = page.getByText(/^(正在加载贸易网络工作区…|Loading trade-network workspace…)$/);
      await expect(notice).toBeVisible();
      await expect(notice).toHaveText(en ? "Loading trade-network workspace…" : "正在加载贸易网络工作区…");
      await expect(page.locator("[data-trade-workbench]")).toHaveCount(0);
    } finally {
      releaseChunk();
    }
    await expect(page.locator("[data-trade-workbench]")).toBeVisible();
  });

  test(`Product trade in country and TOTAL network views (${locale})`, async ({page})=>{
    const requests:string[]=[];
    page.on("request",r=>{if(r.url().endsWith(mirror))requests.push(r.url());});
    await page.goto(prefix+"/countries/hungary/");
    const panel=page.locator('[data-product-trade-context="country"]');
    await expect(panel.locator("summary")).toBeVisible();
    expect(requests).toHaveLength(0);
    await panel.locator("summary").focus();
    await Promise.all([page.waitForResponse(r=>r.url().endsWith(mirror)&&r.ok()),page.keyboard.press("Enter")]);
    await expect(panel.locator("[data-product-context-ready]")).toContainText("2025");
    const merchandise=panel.locator("[data-product-principal] table").first();
    const chapter=merchandise.getByRole("row").filter({has:page.getByRole("rowheader",{name:/^85 ·/})});
    await expect(chapter).toContainText("24.61");
    await expect(chapter.getByRole("link").first()).toHaveAttribute("href",/product=85.*flow=x.*geo=hungary.*year=2025/);
    await expect(panel.locator("[data-comext-structural-change]")).toContainText(en?"edition":"版本");
    await panel.getByLabel(en?"Earlier reference year":"较早参照年").selectOption("2022");
    await expect(panel.locator("[data-comext-structural-change]")).toContainText(en?"chapters published in both years":"个在两个年份均有公布值的章");
    await panel.locator("[data-comext-sources]").first().locator("summary").click();
    await expect(panel.locator("[data-comext-sources]").first()).toContainText("DS-059341");
    expect(requests).toHaveLength(1);
    expect(await panel.evaluate(el=>el.getBoundingClientRect().right<=document.documentElement.clientWidth+1)).toBe(true);
    await page.goto(prefix+"/models/?tab=run&skill=network_dependency&country=hungary&trade_flow=imports&trade_year=2023&trade_from=2021&trade_to=2024");
    const network=page.locator('[data-product-trade-context="network"]');
    await expect(network.locator("summary")).toBeVisible();
    expect(requests).toHaveLength(1);
    const total=page.locator("[data-trade-comparison]").first();
    const before=await total.innerText();
    await network.locator("summary").click();
    await expect(network.locator("[data-product-context-ready]")).toContainText("2023");
    await expect(network.locator("[data-comext-hhi]")).toContainText(en?"HHI interval":"HHI 区间");
    await expect(network).toContainText("Comtrade");
    expect(await total.innerText()).toBe(before);
  });

  test(`Product, activity and investment scopes in a fixed-year comparison (${locale})`, async ({page})=>{
    await Promise.all([
      page.waitForResponse(r=>r.url().endsWith(mirror)&&r.ok()),
      page.goto(prefix+"/workspaces/fdi_production_networks/?country=poland#capital-control-trade"),
    ]);
    const parent=page.locator('[data-fats-context="investment"]');
    const panel=page.locator('[data-product-trade-context="investment"]');
    await expect(panel.locator("[data-comext-bridge]")).toBeVisible();
    await parent.getByRole("combobox",{name:en?"Reference year":"参照年份",exact:true}).selectOption("2023");
    await panel.getByLabel(en?"Product group for enterprise comparison":"与企业活动对照的产品组").selectOption("272");
    await expect(panel).toContainText("3.51%");
    await expect(panel).toContainText("66.48%");
    await expect(panel).toContainText(en?"No corresponding activity code":"无对应行业代码");
    await expect(panel).toContainText("activ_aggregate:PL:2023:C27:EMP_NR:WRL_REST");
    await expect(panel.locator("[data-comext-fats-eligibility='definition_or_population_mismatch']").first()).toBeVisible();
    await panel.getByLabel(en?"Product group for enterprise comparison":"与企业活动对照的产品组").selectOption("293");
    await expect(panel).toContainText("C29_C30");
    await expect(panel).toContainText("16,513.7");
    await parent.getByLabel(en?"Controlling economy in the admitted extract":"准入提取中的控制经济体").selectOption("US");
    await expect(panel.locator("[data-comext-counterpart]")).toContainText("US");
    await expect(parent.locator("[data-counterpart=immediate]")).toBeVisible();
    await expect(parent.locator("[data-counterpart=ultimate]")).toBeVisible();
  });

  test(`Strategic goods and published end uses in existing workspaces (${locale})`, async ({page})=>{
    await page.goto(prefix+"/workspaces/industrial_policy_strategic_investment/?country=hungary#industrial-product-trade");
    const industry=page.locator('[data-product-trade-context="industry"]');
    await industry.getByLabel(en?"Merchandise flow":"商品贸易流向").selectOption("imports");
    const selection=industry.locator("[data-comext-product='850760']");
    await expect(selection).toContainText("18.7 EUR/kg");
    await expect(selection.getByRole("row").filter({has:page.getByRole("rowheader",{name:/^CN ·/})})).toContainText("69.55");
    await page.goto(prefix+"/workspaces/trade_external_exposure/?country=hungary#product-trade-exposure");
    const exposure=page.locator('[data-product-trade-context="exposure"]');
    await exposure.getByLabel(en?"Product classification":"产品分类").selectOption("bec4");
    await exposure.getByLabel(en?"Merchandise product":"贸易产品").selectOption("410");
    await expect(exposure.locator("[data-comext-product='410']")).toContainText("16.29%");
    await expect(exposure).toContainText(en?"published BEC Rev. 4 categories":"公布的 BEC 第四版类别");
    await exposure.locator("[data-comext-sources] summary").click();
    await expect(exposure.locator("[data-comext-sources]")).toContainText("DS-059328");
  });
}
