import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { expect, test, type Locator, type Page } from "@playwright/test";
import registry from "../../src/data/analysis/analysis_skill_registry.json";
import varRegistry from "../../src/data/macro/var_model_registry.json";
import cbi from "../../src/data/identified-shocks/ecb_central_bank_information_shock_monthly.json";
import mp from "../../src/data/identified-shocks/ecb_pure_monetary_policy_shock_monthly.json";
import panelLP from "../../src/data/panel-local-projections/panel_lp_results.json";
import countryLP from "../../src/data/local-projections/lp_results.json";
import { atlasModels } from "../../src/lib/atlasModels/catalog";

async function downloadFile(page: Page, action: Locator) {
  const wait = page.waitForEvent("download");
  await action.click();
  return (await (await wait).path())!;
}

const hf = JSON.parse(readFileSync("public/research-data/high_frequency_runtime.json", "utf8")).records as [string, string, string, string, number | null][];
const shown = (value: number) => value.toLocaleString("en-US", {maximumFractionDigits: 2});
const mean = (values: number[]) => values.reduce((a,b) => a+b, 0) / values.length;
const picker = (page: Page) => page.locator("select").filter({has: page.locator('option[value="electricity-cost"]')});

for (const en of [false, true]) {
  const locale = en ? "en" : "zh";
  const base = (en ? "/en" : "") + "/models/?tab=run";
  const downloadResult = (page: Page) => page.getByRole("button", {name: en ? "Download selected result (JSON)" : "下载所选结果（JSON）", exact: true});

  test(`registered picker and published monetary shock values, units and sources · ${locale}`, async ({page}) => {
    await page.goto(base);
    const method = picker(page);
    const enabled = registry.records.filter(r => r.state === "active").map(r => r.skill_id);
    await expect(method.locator("option")).toHaveCount(enabled.length + Object.keys(atlasModels).length);
    expect((await method.locator("option").evaluateAll(opts => opts.map(o => (o as HTMLOptionElement).value))).sort())
      .toEqual([...Object.keys(atlasModels), ...enabled].sort());
    await method.selectOption("monetary_policy_identification");
    const panel = page.locator("[data-published-shocks]");
    for (const [component, period, pack] of [["mp", "2025-10", mp], ["cbi", "2022-07", cbi]] as const) {
      await panel.getByRole("combobox").nth(0).selectOption(component);
      await panel.getByRole("combobox").nth(1).selectOption(period);
      const observed = pack.records.find(row => row.period === period)!;
      await expect(panel.locator("[data-published-shock-value]")).toContainText(String(observed.value));
      await expect(panel.locator('[data-axis-title="y"]')).toHaveText(en ? "percentage points" : "个百分点");
      await expect(panel.locator("polyline")).toHaveCount(1);
      const file = await downloadFile(page, panel.getByRole("link"));
      const downloaded = JSON.parse(readFileSync(file, "utf8"));
      expect(downloaded.records.find((row: {period: string}) => row.period === period)).toEqual(observed);
      expect(downloaded.shock_series_id).toBe(pack.shock_series_id);
    }
    await page.reload();
    await expect(panel.locator("[data-published-shock-value]")).toContainText("2022-07 · CBI");
    await method.selectOption("local_projections");
    await expect(panel).toHaveCount(0);
    expect(new URL(page.url()).searchParams.has("month")).toBe(false);
  });

  test(`published single-country and panel responses match chart selections · ${locale}`, async ({page}) => {
    await page.goto(base+"&skill=local_projections&country=croatia");
    await expect(page.getByRole("status").filter({hasText: en ? "No published local projection" : "尚无已发布的局部投影"})).toBeVisible();
    await expect(page.locator("svg[data-chart]")).toHaveCount(0);
    await page.getByRole("combobox", {name: en ? "Country" : "国家", exact: true}).selectOption("germany");
    await page.getByRole("combobox", {name: en ? "Outcome variable" : "结果变量", exact: true}).selectOption("unemployment");
    await page.getByRole("combobox", {name: en ? "Shock component" : "冲击分量", exact: true}).selectOption("cbi");
    await page.getByRole("combobox", {name: en ? "Chart horizon" : "图表 horizon", exact: true}).selectOption("6");
    await page.reload();
    const chart = page.locator("svg[data-chart]").first();
    await expect(chart.locator('circle')).toHaveCount(7);
    await expect(chart.locator('[data-axis-title="y"]')).toContainText(en ? /percentage points/i : "百分点");
    const file = await downloadFile(page, page.getByRole("button", {name: /下载当前响应表|Download current response table/}));
    const [head,...lines] = readFileSync(file,"utf8").trim().split("\n");
    const cols = head.split(",");
    const model = countryLP.records.find(row => row.country === "germany" && row.outcome_id === "unemployment")!;
    expect(lines).toHaveLength(7);
    for(const [h,line] of lines.entries()) {
      const row = line.split(",");
      expect(row[cols.indexOf("response_unit")]).toBe(model.response_unit);
      expect(Number(row[cols.indexOf("estimate")])).toBe(model.horizons[h].cbi_response_normalized_025);
    }
    await picker(page).selectOption("panel_local_projections");
    await page.getByRole("combobox", {name: en ? "Outcome variable" : "结果变量", exact: true}).selectOption("unemployment");
    await page.getByRole("combobox", {name: en ? "Common shock" : "共同冲击", exact: true}).selectOption("CBI");
    await page.getByRole("combobox", {name: en ? "Pointwise confidence level" : "点态置信水平", exact: true}).selectOption("90");
    await page.getByRole("button", {name: en ? /between.group difference|group difference/i : "组间差异", exact: true}).click();
    await page.reload();
    await expect(chart.locator("polygon")).toHaveCount(1);
    const data = JSON.parse(readFileSync(await downloadFile(page,downloadResult(page)),"utf8"));
    const baseline = panelLP.records.find(row => row.outcome_id === "unemployment")!;
    expect(data).toMatchObject({outcome:"unemployment", shock:"CBI", confidence:90, response_unit:baseline.response_unit,series:["difference"]});
    const rows = baseline.records.filter(r => r.shock === "CBI");
    expect(data.rows).toHaveLength(rows.length);
    rows.forEach((row,h) => expect(data.rows[h].responses.difference).toEqual({estimate:row.difference_estimate,interval:row.difference_ci90}));
    await page.getByText(en ? "Horizon-specific values and sample diagnostics" : "逐期数值与样本诊断",{exact:true}).click();
    await expect(page.locator("details[open] tbody tr").first()).toContainText(rows[0].difference_estimate.toFixed(3));
  });

  test(`event window recalculates Czech monthly HICP indices and year-on-year rates · ${locale}`, async ({page}) => {
    const id = "cz-2023-10-16-repowereu-plan";
    await page.goto(base+"&skill=event_window_analysis&country=czechia&event="+id);
    const controls = page.locator("[data-event-workbench-controls]");
    for (const [indicator, months, unit] of [["hicp_annual_rate",12,"RCH_A"],["hicp_monthly_index",6,"I15"]] as const) {
      await controls.getByRole("combobox").nth(2).selectOption(indicator);
      await controls.getByRole("combobox").nth(3).selectOption(String(months));
      await expect(downloadResult(page)).toHaveCount(0);
      await controls.locator("..").getByRole("button",{name: /运行事件窗口分析|Run event.window analysis/i}).click();
      const svg = page.locator("svg").filter({has: page.locator("[data-chart-unit]")});
      await expect(svg.locator("[data-chart-unit]")).toContainText(unit);
      const download = JSON.parse(readFileSync(await downloadFile(page,downloadResult(page)),"utf8"));
      const series = hf.filter(r=>r[1]==="czechia" && r[3]===indicator).sort((a,b)=>a[2].localeCompare(b[2]));
      const event = series.findIndex(r=>r[2]==="2023-10");
      const before = series.slice(event-months,event).map(r=>r[4]!);
      const after = series.slice(event+1,event+1+months).map(r=>r[4]!);
      expect(download.pre_period_mean).toBe(Number(mean(before).toFixed(4)));
      expect(download.post_period_mean).toBe(Number(mean(after).toFixed(4)));
      expect(download.event_period_value).toBe(series[event][4]);
      expect(download.unit).toBe(unit);
      await expect(svg.locator("circle")).toHaveCount(2*months+1);
      const stats = page.locator("[data-window-source]").locator("..").locator("dl dd");
      await expect(stats.nth(0)).toHaveText(shown(download.pre_period_mean));
      await expect(stats.nth(2)).toHaveText(shown(download.post_period_mean));
    }
  });

  test(`monthly macro driver values, transformations and snapshot · ${locale}`, async ({page}) => {
    await page.goto(base+"&skill=macro_driver_explorer&country=hungary&history=0");
    const panel=page.locator('[data-snapshot-scope="macro-drivers"]');
    const combos=panel.getByRole("combobox");
    await combos.nth(1).selectOption("hungary");
    await expect(panel.locator("dl dd").nth(1)).toContainText("5.75");
    await combos.nth(2).selectOption("monthly_change_bp");
    await expect(panel.locator("dl dd").nth(1)).toContainText("−50");
    await expect(panel.locator('[data-axis-title="y"]')).toHaveText(/basis points|基点/);
    await page.reload();
    await expect(combos.nth(2)).toHaveValue("monthly_change_bp");
    const file=await downloadFile(page,panel.getByRole("button",{name:en?"Export research snapshot":"导出研究快照",exact:true}));
    const row=JSON.parse(execFileSync("python3",["-c","import json,sys,zipfile,csv,io; z=zipfile.ZipFile(sys.argv[1]); rows=csv.DictReader(io.StringIO(z.read('data.csv').decode('utf-8-sig')));print(json.dumps(next(r for r in rows if r['period']=='2026-07')))",file],{encoding:"utf8"}));
    expect(row).toMatchObject({country:"hungary",period:"2026-07",indicator:"policy_rate",value:"-50",unit:"basis points",transformation:"monthly_change_bp"});
  });

  test(`annual fixed effects reproduce independently demeaned 110 country-years · ${locale}`, async ({page}) => {
    await page.goto(base+"&skill=panel_econometrics");
    const run=page.getByRole("button",{name: en?"Run panel model":"运行面板模型",exact:true});
    const save=page.getByRole("button",{name: en?"Export analysis results (JSON)":"导出分析结果（JSON）",exact:true});
    // Balanced 10-country × 11-year panel. Benchmarks use within-country or
    // double-demeaned observations and the closed-form two-predictor normal equations.
    for(const [effects, inflation, unemployment] of [
      ["country_year",-0.20398933826663207,-0.3704733529783259],
      ["country",0.023226900336178236,0.05404489272900669],
    ] as const) {
      await page.getByRole("combobox",{name:en?"Fixed effects":"固定效应",exact:true}).selectOption(effects);
      await expect(save).toHaveCount(0);
      await run.click();
      const data=JSON.parse(readFileSync(await downloadFile(page,save),"utf8"));
      expect(data.diagnostics.observations).toBe(110);
      expect(data.coefficients[0].coefficient).toBeCloseTo(inflation,7);
      expect(data.coefficients[1].coefficient).toBeCloseTo(unemployment,7);
      const chart=page.locator("figure").filter({has:page.locator('svg[aria-label*="95% CI"]')});
      await expect(chart).toHaveCount(2);
      await expect(chart.first().locator("figcaption")).toContainText(inflation.toFixed(4).replace("-", "−"));
    }
  });

  test(`five registered VAR country coefficients and blocked dynamic responses · ${locale}`, async ({page}) => {
    test.setTimeout(120000);
    await page.goto(base+"&skill=reduced_form_var&country=poland");
    const run=page.getByRole("button",{name:en?"Run VAR model":"运行 VAR 模型",exact:true});
    const save=page.getByRole("button",{name:en?"Download complete coefficients and results (JSON)":"下载完整系数与结果（JSON）",exact:true});
    for (const [country,lag] of [["poland",2],["romania",1],["czechia",2],["germany",2],["hungary",2]] as const) {
      await page.getByRole("combobox",{name:en?"Country":"国家",exact:true}).selectOption(country);
      await expect(save).toHaveCount(0);
      await run.click();
      const data=JSON.parse(readFileSync(await downloadFile(page,save),"utf8"));
      expect(data.country).toBe(country);
      expect(data.selected_lag).toBe(lag);
      const reference = varRegistry.records.find(row => row.profile_kind === "baseline_prespecified" && row.result.country === country)!.result;
      expect(data.sample).toEqual(reference.sample);
      expect(data.coefficient_matrices).toHaveLength(reference.coefficient_matrices.length);
      expect(data.deterministic_coefficients.map((r: {term: string}) => r.term)).toEqual(reference.deterministic_coefficients.map(r => r.term));
      const expected = [...reference.coefficient_matrices.flat(2), ...reference.deterministic_coefficients.flatMap(row => row.coefficients)];
      const calculated = [...data.coefficient_matrices.flat(2), ...data.deterministic_coefficients.flatMap((row: {coefficients: number[]}) => row.coefficients)];
      expect(calculated).toHaveLength(expected.length);
      expected.forEach((value,i) => expect(calculated[i]).toBeCloseTo(value,9));
      expect(data.variables[0]).toEqual({indicator:"hicp_monthly_index",transformation:"log_difference"});
      expect(data.irf).toBeNull();
      const cell=page.getByText(data.residual_covariance[0][0].toExponential(3),{exact:true}).first();
      await expect(cell).toBeVisible();
    }
    await page.getByRole("button", {name: en ? "Use current observations in a custom specification" : "用当前观测运行自定义规格", exact: true}).click();
    await expect(save).toHaveCount(0);
    await expect(page.getByText(en ? "This custom specification uses the current monthly observations." : "此自定义规格使用当前月度观测。", {exact:true})).toBeVisible();
    await run.click();
    const custom = JSON.parse(readFileSync(await downloadFile(page,save),"utf8"));
    expect(custom.specification_kind).toBe("custom");
    expect(custom.profile_id).toBeNull();
    expect(custom.sample.end_period > "2026-06").toBe(true);
    const original = varRegistry.records.find(record => record.profile_kind === "baseline_prespecified" && record.result.country === "hungary")!;
    expect(custom.coefficient_matrices).not.toEqual(original.result.coefficient_matrices);
    // Reloading the registered specification must restore its complete inputs
    // and lag search after changes to the user-defined window and criterion.
    await page.getByRole("button",{name: en ? "Load formal baseline" : "载入正式 baseline",exact:true}).nth(1).click();
    await expect(save).toHaveCount(0);
    await expect(page.getByText(en ? "This run reproduces the registered fit with its original observations." : "本次计算使用登记估计时的原始观测，复算登记系数。",{exact:true})).toBeVisible();
  });

  test(`editing an assumption keeps the input available and clears invalid results · ${locale}`, async ({page}) => {
    await page.goto(base+"&skill=composite_indicators&model=industrial_dependency&country=poland&model_scenario=germany_demand_slowdown&model_shock=-4");
    const field=page.locator("[data-transparent-research] input[type=number]");
    await field.fill("");
    await expect(page.locator("[data-rule-scenario-result]")).toHaveCount(0);
    await expect(field).toBeFocused();
    await field.pressSequentially("-12");
    await expect(field).toHaveValue("-12");
    await expect(page.locator("[data-rule-scenario-result]")).toContainText("Δ");
    await page.reload();
    await expect(field).toHaveValue("-12");
    await page.getByRole("combobox",{name:en?"Analysis model":"分析模型",exact:true}).selectOption("household_economic_pressure");
    const pressure=page.locator("[data-household-research] input[type=number]");
    await expect(page.locator("[data-pressure-scenario]")).toBeVisible();
    await pressure.fill("9");
    await expect(pressure).toHaveValue("9");
    await expect(page.locator("[data-pressure-scenario]")).toHaveCount(0);
    await expect(page).toHaveURL(url => url.searchParams.get("pressure_shock") === "9");
    await pressure.fill("1.5");
    await expect(page.locator("[data-pressure-scenario]")).toContainText("Δ");
    expect(new URL(page.url()).searchParams.has("model_shock")).toBe(false);
  });
}

const retryCases = [
  ["network_dependency", "network_ui_pack.json", "[data-trade-workbench] [data-trade-metric]"],
  ["panel_econometrics", "panel_runtime.json", "button:has-text('Run panel model')"],
  ["macro_driver_explorer", "macro_driver_dictionary.json", '[data-snapshot-scope="macro-drivers"] dl'],
  ["reduced_form_var", "var_country_readiness.json", "button:has-text('Run VAR model')"],
  ["event_window_analysis", "event-window-data.json", "[data-event-workbench-controls]"],
  ["event_window_analysis", "high_frequency_runtime.json", "button:has-text('Run event-window analysis')"],
] as const;
for (const [skill, filename, recovered] of retryCases) {
  test(`retry failed ${filename} in ${skill}`, async ({page}) => {
    const pattern="**/"+filename;
    await page.route(pattern,route=>route.abort());
    await page.goto("/en/models/?tab=run&skill="+skill);
    const retry=page.getByRole("button",{name:"Retry",exact:true});
    await expect(retry).toBeVisible();
    await page.unroute(pattern);
    await retry.click();
    await expect(retry).toHaveCount(0);
    await expect(page.locator(recovered).first()).toBeVisible();
  });
}
