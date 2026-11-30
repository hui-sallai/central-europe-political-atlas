import { test, expect } from "@playwright/test";

for (const en of [true,false]) {
  const base=en?"/en":"", lang=en?"en":"zh";
  test(`FATS country profile loads only on request and preserves its selection (${lang})`,async({page})=>{
    const calls:string[]=[];
    page.on("request",r=>{if(r.url().endsWith("/fats_observations.json"))calls.push(r.url());});
    await page.goto(base+"/countries/hungary/");
    const block=page.locator('[data-fats-context="country"]');
    const summary=block.locator("summary");
    await expect(summary).toBeVisible();
    expect(calls).toHaveLength(0);
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(block.locator('[data-fats-cell="B-S_X_O_S94/employment"]')).toContainText("23.35%");
    await expect(block.locator('[data-fats-cell="C/value_added"]')).toContainText("63.65%");
    await expect(block.locator("[data-fats-cell]")).toHaveCount(8);
    const row=block.locator('[data-fats-cell="B-S_X_O_S94/value_added"]');
    await expect(row).toContainText("41.53%");
    await expect(row.getByRole("link",{name:/Eurostat/})).toHaveAttribute("href",/^https:\/\/ec\.europa\.eu\/eurostat\//);
    const route=new URL((await row.getByRole("rowheader").getByRole("link").getAttribute("href"))!,page.url());
    expect(route.pathname).toBe(base+"/data/");
    expect(Object.fromEntries(route.searchParams)).toMatchObject({tab:"fats",fats_countries:"hungary",fats_framework:"ifats_ebs",fats_measure:"value_added",fats_year:"2024"});
    await block.getByLabel(en?"Reference year":"参照年份").selectOption("2020");
    await expect(block.locator('[data-fats-cell="B-N_S95_X_K/turnover"]')).toContainText(en?"gross premiums":"毛保费");
    await summary.click();
    await summary.click();
    await expect(block.locator("[data-fats-cell]").first()).toBeVisible();
    expect(calls).toHaveLength(1);
    expect(await block.evaluate(el=>el.getBoundingClientRect().right<=document.documentElement.clientWidth+1)).toBe(true);
  });

  test(`FDI and enterprise control keep same-year denominators (${lang})`,async({page})=>{
    await page.goto(base+"/workspaces/fdi_production_networks/?country=hungary");
    const block=page.locator('[data-fats-context="investment"]');
    await block.locator("summary").click();
    const fdi=block.locator("[data-fats-fdi]");
    await expect(fdi).toContainText("115.5%");
    await expect(fdi).toContainText("52.9%");
    await block.getByLabel(en?"Reference year":"参照年份").selectOption("2023");
    await block.getByLabel(en?"Controlling economy in the admitted extract":"准入提取中的控制经济体").selectOption("US");
    await expect(block.locator("[data-controller-share]")).toContainText("12.27%");
    await expect(fdi.locator('[data-counterpart="immediate"]')).toContainText("7.25%");
    await expect(fdi.locator('[data-counterpart="ultimate"]')).toContainText("43.93%");
    await expect(block).toContainText(en?"10% of voting power":"10% 投票权");
  });

  test(`Industrial evidence retains country boundaries (${lang})`,async({page})=>{
    await page.goto(base+"/workspaces/industrial_policy_strategic_investment/?countries=poland,serbia");
    const block=page.locator('[data-fats-context="industry"]');
    await block.locator("summary").click();
    const reporter=block.getByLabel(en?"Reporting country":"报告国");
    await reporter.selectOption("poland");
    await block.getByLabel(en?"Reference year":"参照年份").selectOption("2023");
    const employment=block.locator('[data-fats-cell="B-S_X_O_S94/employment"]');
    await expect(employment).toContainText("20.35%");
    await expect(employment).toContainText(en?"definition differs":"定义不同");
    await expect(employment).toContainText(en?"series break":"时间序列断点");
    await reporter.selectOption("serbia");
    await block.getByLabel(en?"Reference year":"参照年份").selectOption("2020");
    await expect(block).toContainText(en?"starts in 2021":"自 2021 年开始");
    await expect(block.locator('[data-fats-cell="B-N_S95_X_K/employment"]').locator("td").nth(1)).toHaveText("—");
  });
}
