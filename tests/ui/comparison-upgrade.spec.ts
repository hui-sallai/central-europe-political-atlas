import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

test('multi-country annual history uses explicit countries and indicator',async({page})=>{
 await page.goto('/en/models/?tab=compare&compare_countries=austria,croatia,germany,poland');const panel=page.locator('[data-national-comparison]');await expect(panel.locator('fieldset input:checked')).toHaveCount(4);await panel.getByLabel('Comparison frame',{exact:true}).selectOption('side_by_side');await panel.getByLabel('Reference period',{exact:true}).selectOption('2025');await panel.getByLabel('Indicator',{exact:true}).selectOption('annual:hicp_inflation');await expect(panel.locator('[data-interactive-series]').first()).toBeVisible();
});
test('2–10-country selection, actual historical range and complete CSV remain source-linked', async ({ page }) => {
  await page.goto('/en/models/?tab=compare');
  const panel = page.locator('[data-national-comparison]');
  const countries = panel.locator('fieldset input[type="checkbox"]');
  const checkedCountries = panel.locator('fieldset input:checked');

  await expect(panel).toBeVisible();
  await expect(countries).toHaveCount(10);
  await expect(panel.locator('fieldset input[type="checkbox"]:enabled')).toHaveCount(10);
  await expect(checkedCountries).toHaveCount(0);
  for (const box of await countries.all()) await box.check();
  await expect(checkedCountries).toHaveCount(10);

  for (const box of await countries.all()) await box.uncheck();
  for (const name of ['Austria', 'Croatia']) {
    await panel.getByRole('checkbox', { name, exact: true }).check();
  }
  await panel.getByLabel('From period', { exact: true }).fill('2000');
  await panel.getByLabel('To period', { exact: true }).fill('2002');
  const waiting = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'Export actual observations (CSV)', exact: true }).click();
  const csv = await fs.readFile((await (await waiting).path())!, 'utf8');
  expect(csv).toContain('source_url');
  expect(csv).toContain('descriptive annual history');
  for (const row of csv.trim().split('\r\n').slice(1)) {
    expect(Number(row.split(',')[1].replaceAll('"', ''))).toBeGreaterThanOrEqual(2000);
  }
});
test('failed history request preserves published snapshot observations without claiming official absence',async({page})=>{
 await page.route('**/research-data/annual_history_runtime.json',route=>route.fulfill({status:503,body:'Unavailable'}));await page.goto('/en/models/?tab=compare&compare_countries=austria,croatia');const panel=page.locator('[data-national-comparison]');await expect(panel).toContainText('Some sources could not be loaded');await expect(panel.locator('[data-interactive-series]').first()).toBeVisible();await expect(panel.locator('table').first()).toContainText('2025');
});

test('scenario displays inputs, assumptions and sensitivity without changing calculations', async ({ page }) => {
  await page.goto('/scenarios/');
  await page.getByRole('button', { name: '运行情景分析', exact: true }).click();
  const answer = page.locator('[data-scenario-result] [data-answer-sentence]');
  await expect(answer).toContainText('假设年度通胀率提高 2 个百分点');
  await expect(answer).toContainText('22 → 32 / 100');
  const chart = page.getByRole('img', { name: /不同假设下的得分/ });
  await expect(chart).toBeVisible();
  await expect(chart.locator('[data-axis-title="y"]')).toHaveText('模型得分（0–100）');
  const record = page.locator('[data-scenario-calculation]');
  await expect(record.locator('table')).toBeHidden();
  await record.locator('summary').click();
  await expect(record.getByRole('region', {name: '情景输入对照'})).toBeVisible();
  await expect(record.locator('tbody tr').filter({hasText: 'HICP'}).locator('td')).toHaveText(['2025','3.3','5.3','%']);
  await expect(record.locator('tbody tr').filter({hasText: '失业率'}).locator('td')).toHaveText(['2025','3.1','3.1','%']);
  await expect(page.getByText('在年度 HICP 通胀率上加指定百分点，失业率固定。', { exact: false })).toBeVisible();
});

test('scenario shows framework unavailability reasons instead of a generic placeholder', async ({ page }) => {
  await page.goto('/scenarios/');
  await page.getByRole('combobox', { name: '国家', exact: true }).selectOption('serbia');
  await page.getByRole('combobox', { name: '情景', exact: true }).selectOption('eu_funds_delay');
  await page.getByRole('button', { name: '运行情景分析', exact: true }).click();
  const gap = page.locator('[data-scenario-gap]');
  await expect(gap.getByRole('status')).toContainText('塞尔维亚适用入盟前援助');
  await expect(gap.getByRole('status')).toContainText('应付日期、实付日期和金额');
  await expect(gap.getByRole('link', {name:'查看入盟前援助分配额'})).toHaveAttribute('href', /series=ipa2_serbia_indicative/);
  await expect(page.locator('[data-scenario-result]')).toHaveCount(0);
  await expect(page.getByRole('img', { name: /不同假设下的得分/ })).toHaveCount(0);
});

test('panel result charts show existing intervals on explicitly separate axes', async ({ page }) => {
  await page.goto('/en/models/?skill=panel_econometrics');
  await page.getByRole('button', { name: 'Run panel model', exact: true }).click();
  await expect(page.getByText('Conditional associations, not causal effects.', { exact: false })).toBeVisible();
  const intervals = page.getByRole('img', { name: /95% CI/ });
  await expect(intervals.first()).toBeVisible();
  expect(await intervals.count()).toBeGreaterThan(1);
  await expect(page.getByText('Each coefficient has its own axis;', { exact: false })).toBeVisible();
});
