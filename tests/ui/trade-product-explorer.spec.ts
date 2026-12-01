import { test, expect } from "@playwright/test";

const storePath="/research-data/trade_product_observations.json";
for (const en of [true,false]) {
  const name=en?"English":"Chinese";
  const prefix=en?"/en":"";
  const trade=prefix+"/data/?tab=trade";
  test(name+" product trade restores the researcher’s selection and exact sources",async({page})=>{
    const mirrorCalls:string[]=[];
    page.on("request",r=>{if(r.url().endsWith(storePath))mirrorCalls.push(r.url());});
    await page.goto(prefix+"/data/");
    const nav=page.getByRole("navigation",{name:en?"Data groups":"数据组"});
    await expect(nav.getByRole("link",{name:/Comext/})).toBeVisible();
    expect(mirrorCalls).toHaveLength(0);
    await nav.getByRole("link",{name:/Comext/}).click();
    const panel=page.locator("[data-product-trade-explorer]");
    const countries=panel.getByRole("group",{name:en?"Reporting countries":"报告国家"});
    await expect(countries.getByRole("checkbox")).toHaveCount(10);
    await countries.getByRole("checkbox",{name:en?"Hungary":"匈牙利",exact:true}).check();
    await panel.getByRole("combobox",{name:en?"Classification":"商品分类",exact:true}).selectOption("hs46");
    const product=panel.getByRole("combobox",{name:en?"Product code":"商品代码",exact:true});
    await product.selectOption("850760");
    await panel.getByRole("combobox",{name:en?"Reference year":"参照年份",exact:true}).selectOption("2025");
    const row=panel.locator('[data-product-result="hungary"]');
    await expect(row.locator("td").first()).toContainText("5,345,076,736");
    await panel.getByRole("combobox",{name:en?"Measure":"研究指标",exact:true}).selectOption("unit_value");
    await expect(row.locator("td").first()).toContainText("86.5063");
    await row.locator("summary").click();
    await expect(row).toContainText("strategic_exports_2:HU:WORLD:850760:2:QUANTITY_KG:2025");
    await panel.locator("[data-comext-sources] summary").click();
    await expect(panel.locator("[data-comext-sources]")).toContainText("2026-11-13");
    await expect(panel.locator("[data-comext-sources]")).toContainText("2026-11-30");
    await expect(panel.locator("[data-comext-sources] a").first()).toHaveAttribute("href",/ec\.europa\.eu/);
    expect(mirrorCalls).toHaveLength(1);
    await page.goBack();await expect(row.locator("td").first()).toContainText("5,345,076,736");
    await page.goForward();await expect(row.locator("td").first()).toContainText("86.5063");
    await page.reload();await expect(row.locator("td").first()).toContainText("86.5063");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  });
  test(name+" pending annual comparison cannot overwrite a trade link", async ({page}) => {
    const annualUrl = prefix+"/data/?tab=annual";
    const tradeUrl = trade+"&cls=hs46&product=850760&geo=hungary,czechia&year=2010";
    const historyUrl = "**/research-data/annual_history_runtime.json";
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route(historyUrl, async route => { await held; await route.continue(); }, {times:1});
    const pending = page.waitForRequest(historyUrl);
    const annualCountry = page.locator("[data-national-comparison]").getByRole("checkbox", {
      name:en?"Hungary":"匈牙利", exact:true,
    });
    try {
      await page.goto(annualUrl);
      await pending;
      await expect(annualCountry).toBeDisabled();
      // Reproduce the cold-link ordering: the address belongs to trade before the annual request settles.
      await page.evaluate(url => History.prototype.replaceState.call(history, history.state, "", url), tradeUrl);
    } finally {
      release();
    }
    await expect(annualCountry).toBeEnabled();
    await page.evaluate(() => dispatchEvent(new PopStateEvent("popstate", {state:history.state})));
    const panel = page.locator("[data-product-trade-explorer]");
    await expect(panel.getByRole("combobox",{name:en?"Product code":"商品代码",exact:true})).toHaveValue("850760");
    await expect(panel.getByRole("combobox",{name:en?"Reference year":"参照年份",exact:true})).toHaveValue("2010");
    for (const country of ["hungary","czechia"]) {
      await expect(panel.locator(`[data-product-result="${country}"] td`).first()).toHaveText("—");
    }
    expect(new URL(page.url()).pathname+new URL(page.url()).search).toBe(tradeUrl);

    await page.goto(annualUrl);
    await annualCountry.check();
    await expect(page).toHaveURL(url => url.searchParams.get("compare_countries")==="hungary" &&
      url.searchParams.get("compare_frequency")==="annual");
  });

  test(name+" product comparisons keep unavailable periods and incompatible scopes explicit",async({page})=>{
    await page.goto(trade+"&cls=hs46&product=850760&flow=x&partner=WORLD&metric=product_share&geo=hungary,czechia&year=2010");
    const panel=page.locator("[data-product-trade-explorer]");
    await expect(panel.locator('[data-product-result="hungary"] td').first()).toHaveText("—");
    await expect(panel.locator("[data-product-common-years]")).not.toContainText("2010");
    await expect(panel.getByLabel(en?"Reference year":"参照年份")).toHaveValue("2010");
    await page.goto(trade+"&cls=hs2&product=01&flow=m&partner=CN&metric=value&geo=poland&year=2025");
    await expect(panel.getByRole("alert")).toContainText("CN");
    await expect(panel.locator("[data-product-result]")).toHaveCount(0);
    await page.goto(trade+"&cls=hs2&product=87&flow=x&partner=WORLD&metric=product_share&geo=slovakia,serbia&year=2009");
    await expect(panel.locator("[data-product-common-years]")).toContainText("2010");
    await expect(panel.locator("[data-product-common-years]")).not.toContainText("2009");
    await expect(panel.locator('[data-product-result="serbia"]')).toContainText("2010");
  });
}
test("a failed trade request can be retried without leaving the published selection",async({page})=>{
  let count=0;
  await page.route("**"+storePath,route=>++count===1?route.abort():route.continue());
  await page.goto("/en/data/?tab=trade&cls=hs46&product=850760&geo=hungary&year=2025");
  await page.getByRole("button",{name:"Try again"}).click();
  await expect(page.locator('[data-product-result="hungary"] td').first()).toContainText("5,345,076,736");
  expect(count).toBe(2);
});

for (const limited of [false,true]) test("product trade load measurements · "+(limited?"limited":"normal"),async({page},info)=>{
  test.setTimeout(120000);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("Network.enable");
  const prefix=info.project.name.includes("mobile")?"":"/en";
  await page.goto(prefix+"/data/");
  if(limited) {
    await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
    await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:80,downloadThroughput:2_000_000,uploadThroughput:1_000_000});
  }
  let peak=0, sampling=true;
  const sample=async()=>{
    while(sampling) {
      const {metrics}=await cdp.send("Performance.getMetrics");
      const used=metrics.find(x=>x.name==="JSHeapUsedSize");
      if (used) peak=Math.max(peak,used.value);
      await new Promise(resolve=>setTimeout(resolve,100));
    }
  };
  const sampler=sample();
  const calls:string[]=[];
  page.on("request",r=>{if(r.url().endsWith(storePath))calls.push(r.url());});
  try {
    const start=performance.now();
    await page.getByRole("link",{name:/Comext/}).click();
    const panel=page.locator("[data-product-trade-explorer]");
    const country=panel.getByRole("checkbox",{name:prefix?"Hungary":"匈牙利",exact:true});
    await expect(country).toBeVisible({timeout:90000});
    const readyMs=performance.now()-start;
    const warm=performance.now();
    await country.check();
    await expect(panel.locator('[data-product-result="hungary"]')).toBeVisible();
    const updateMs=performance.now()-warm;
    const perf=await panel.evaluate((element,path)=>{
      const timing=performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname===path) as PerformanceResourceTiming;
      return {parseMs:Number(element.getAttribute("data-parse-ms")),indexMs:Number(element.getAttribute("data-index-ms")),
        decodedBytes:timing.decodedBodySize,encodedBytes:timing.encodedBodySize,transferBytes:timing.transferSize,resourceMs:timing.duration};
    },storePath);
    expect(perf.decodedBytes).toBe(21909713);
    expect(perf.parseMs).toBeGreaterThan(0);
    expect(perf.indexMs).toBeGreaterThan(0);
    expect(calls).toHaveLength(1);
    await info.attach("product-trade-performance",{contentType:"application/json",body:JSON.stringify({
      project:info.project.name,limited,readyMs,updateMs,peakSampledJsHeapBytes:peak,incrementalRequests:0,...perf})});
  } finally {sampling=false;await sampler;await cdp.detach();}
});
