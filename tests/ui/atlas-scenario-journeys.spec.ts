import { expect, test } from "@playwright/test";
import registeredResults from "../../public/research-data/scenario_results.json";

const countries = ["austria", "croatia", "czechia", "germany", "hungary", "poland", "romania", "serbia", "slovakia", "slovenia"];
const gaps = { inflation_resurgence: "serbia", eu_funds_delay: "serbia", energy_price_shock: "germany", germany_demand_slowdown: "germany" } as const;

for (const en of [false, true]) {
  const prefix = en ? "/en" : "";
  for (const [id, unavailableCountry] of Object.entries(gaps)) {
    test(`${en ? "en" : "zh"} / ${id}: every country's actual scenario or documented gap`, async ({page}) => {
      await page.goto(`${prefix}/scenarios/?scenario=${id}`);
      const workbench = page.locator("[data-scenario-workbench]");
      const select = workbench.getByRole("combobox", {name: en ? "Country" : "国家", exact: true});
      const run = workbench.getByRole("button", {name: en ? "Run scenario analysis" : "运行情景分析"});
      for (const country of countries) {
        await select.selectOption(country);
        await expect(workbench.locator("[data-scenario-result]")).toHaveCount(0);
        await run.click();
        if (country === unavailableCountry) {
          await expect(workbench.getByRole("status")).toBeVisible();
          await expect(workbench.locator("[data-scenario-result]")).toHaveCount(0);
          await expect(workbench.getByRole("img")).toHaveCount(0);
        } else {
          const expected = registeredResults.records.find(row => row.country_slug === country && row.scenario_id === id)!;
          // Live electricity normalizes the unrounded price. Keep the 2026-08 snapshot separate.
          const revised: Record<string,number> = {romania:33.7, austria:38.6, croatia:18.7};
          const liveScore = id === "energy_price_shock" ? revised[country] ?? expected.scenario_score : expected.scenario_score;
          await expect(workbench.locator("[data-scenario-result]")).toContainText(`${expected.baseline_score} → ${liveScore} / 100`);
          const csv = workbench.locator("a[download]");
          const href = await csv.getAttribute("href");
          expect(decodeURIComponent(href!)).toContain(expected.input_observation_ids[0]);
          const link = workbench.getByRole("link", {name: en ? "Open this model in the analysis workbench" : "在分析工作台打开此模型"});
          const params = new URL((await link.getAttribute("href"))!, page.url()).searchParams;
          expect(params.get(id === "inflation_resurgence" ? "pressure_year" : "model_year")).toBe(expected.baseline_date);
          expect(params.get(id === "inflation_resurgence" ? "pressure_shock" : "model_shock")).toBe(String(expected.shock_value));
          expect(params.get("country")).toBe(country);
          await link.click();
          const household = id === "inflation_resurgence";
          const target = page.locator(household ? "[data-pressure-scenario]" : "[data-rule-scenario-result]");
          await expect(target).toContainText(String(liveScore));
          await expect(page.getByRole("combobox", {name:en ? "Analysis model" : "分析模型",exact:true})).toHaveValue(expected.model_id);
          await page.goBack();
          await expect(select).toHaveValue(country);
        }
      }
    });
  }

  for (const [id, shock] of [["inflation_resurgence", "5"], ["germany_demand_slowdown", "-20"], ["energy_price_shock", "50"], ["eu_funds_delay", "3"]] as const) {
    test(`${en ? "en" : "zh"} ${id} scope gap and explicit alternative`, async ({page}) => {
      const country = gaps[id];
      await page.goto(`${prefix}/scenarios/?scenario=${id}&country=${country}`);
      const workbench = page.locator("[data-scenario-workbench]");
      await workbench.getByRole("spinbutton").fill(shock);
      await workbench.getByRole("button").click();
      const gap = workbench.locator("[data-scenario-gap]");
      await expect(gap.getByRole("status")).toBeVisible();
      await expect(workbench.locator("[data-scenario-result], a[download]")).toHaveCount(0);
      await gap.getByRole("link").click();
      if (id === "eu_funds_delay") {
        await expect(page).toHaveURL(/geo=RS.*series=ipa2_serbia_indicative/);
        const funds = page.locator("[data-funding-research=explorer]");
        await expect(funds.getByRole("heading")).toHaveText(en ? "View pre-accession aid allocations" : "查看入盟前援助分配额");
        await expect(funds.locator("[data-funding-value]")).toContainText(/2020.*236\.9.*(?:million EUR|百万欧元)/);
      } else if (id === "energy_price_shock") {
        const form = page.locator("[data-atlas-electricity]");
        await expect(form.getByLabel(en ? "Customer type" : "用户类型")).toHaveValue("non_household");
        await expect(form.getByLabel(en ? "Country" : "国家")).toHaveValue("germany");
        await expect(form.getByLabel(en ? "Price year" : "电价年份")).toHaveValue("2024");
        await expect(form.getByLabel(en ? /Annual use/ : /年用电量/)).toHaveValue("1000");
        await expect(form.locator("[data-cost-change]")).toContainText("140,800.00");
        await page.reload();
        await expect(form.locator("[data-cost-change]")).toContainText("140,800.00");
      } else {
        const hicp = id === "inflation_resurgence";
        const form = page.locator(hicp ? "[data-atlas-hicp]" : "[data-atlas-german-exports]");
        const result = form.locator("[data-alternative-result]");
        const input = form.getByRole("spinbutton");
        await expect(input).toHaveValue(shock);
        await expect(result).toContainText(hicp ? "171.671" : "33,252,225,277.9008");
        await expect(result.getByRole("img")).toBeVisible();
        const downloadPromise = page.waitForEvent("download");
        await form.locator("a[download]").click();
        expect((await downloadPromise).suggestedFilename()).toContain(hicp ? "2026-09" : "2025-usa");
        await input.fill("0");
        await expect(result.locator("dd").nth(2)).toContainText(/^0 /);
        if (hicp) await form.getByRole("combobox").selectOption("2026-08");
        else {
          await form.getByLabel(en ? "Export year" : "出口年份").selectOption("2024");
          await form.getByLabel(en ? "Export destination" : "出口目的地").selectOption("france");
        }
        await input.fill(hicp ? "1.5" : "-10");
        await page.reload();
        await expect(result).toContainText(hicp ? "165.82205" : "12,051,139,072.366");
        await input.fill(hicp ? "6" : "1");
        await expect(result).toHaveCount(0);
        await expect(form.getByRole("status")).toBeVisible();
      }
    });
  }

  test(`${en ? "en" : "zh"} saved Serbian shock, input validation, model drill-down`, async ({page}) => {
    await page.goto(`${prefix}/scenarios/?country=serbia&preset=energy_price_shock&shock=20`);
    const workbench = page.locator("[data-scenario-workbench]");
    const input = workbench.getByRole("spinbutton");
    const run = workbench.getByRole("button", {name: en ? "Run scenario analysis" : "运行情景分析"});
    await expect(workbench.locator("[data-scenario-result]")).toContainText("22.5 → 24.2");
    for (const value of ["", "51"]) {
      await input.fill(value);
      await expect(run).toBeDisabled();
      await expect(workbench.locator("[data-scenario-result]")).toHaveCount(0);
    }
    await input.fill("0");
    await run.click();
    await expect(workbench.locator("[data-scenario-result]")).toContainText("22.5 → 22.5");
    await input.fill("20");
    await run.click();
    await page.reload();
    await expect(workbench.locator("[data-scenario-result]")).toContainText("22.5 → 24.2");
    await workbench.getByRole("link", {name: en ? "Open this model in the analysis workbench" : "在分析工作台打开此模型"}).click();
    await expect(page).toHaveURL(/model=industrial_dependency.*country=serbia.*model_scenario=energy_price_shock.*model_shock=20/);
    await expect(page.locator("[data-rule-scenario-result]")).toContainText("24.2");
  });
}

test("foreign-export handoff recovers after a failed data request and rejects a different reporter", async ({page}) => {
  const request = "**/research-data/network_ui_pack.json";
  await page.route(request, route => route.abort());
  await page.goto("/en/models/?skill=german-export-exposure&country=poland&year=2025&partner=usa&shock=-5&run=1");
  const retry = page.getByRole("button", {name:"Retry",exact:true});
  await expect(retry).toBeVisible();
  await page.unroute(request);
  await retry.click();
  const form = page.locator("[data-atlas-german-exports]");
  await expect(form.getByRole("alert")).toContainText("German exports only");
  await expect(form.locator("[data-alternative-result]")).toHaveCount(0);
  await form.getByRole("button", {name:"Select Germany"}).click();
  await form.getByRole("button", {name:"Calculate",exact:true}).click();
  await expect(form.locator("[data-alternative-result]")).toContainText("current USD");
});

test("Serbian HICP holds back a month missing its twelve-month baseline", async ({page}) => {
  await page.goto("/en/models/?skill=serbia-hicp-index&country=serbia&period=2015-05&shock=2&run=1");
  const form = page.locator("[data-atlas-hicp]");
  await expect(form.getByLabel("Observation month")).toHaveValue("2015-05");
  await expect(form.locator("[data-alternative-result]")).toHaveCount(0);
  await expect(form.getByRole("status")).toContainText("prior-year index");
});
