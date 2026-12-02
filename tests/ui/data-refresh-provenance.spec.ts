import fs from 'node:fs';
import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
for(const prefix of ['', '/en']){
 const en=!!prefix;
 test(`approved refresh history, exact revisions and date distinctions ${prefix||'zh'}`,async({page})=>{
  await page.goto(`${prefix}/data/?tab=high_frequency&country=austria&indicator=hicp_monthly_index&from=2026&to=2026&history=0`,{waitUntil:'networkidle'});
  await expect(page.locator('[data-refresh-history]')).toHaveCount(0);await page.locator('details.mt-8 > summary').click();const waiting=page.waitForEvent('download');await page.locator('[data-technical-provenance-export]').click();const manifest=JSON.parse(fs.readFileSync((await(await waiting).path())!,'utf8'));expect(manifest.runs).toHaveLength(12);
  expect(manifest.runs.map((run: {id: string}) => run.id).sort()).toEqual([
    'eu-funding-20261202', 'eurostat-comext-products-20261201', 'eurostat-energy-20261202', 'eurostat-fats-20261130', 'eurostat-fdi-20261128', 'eurostat-figaro-gvc-20261202', 'historical-recovery-20261110',
    'monthly-eurostat-20261019', 'serbia-20261020', 'serbia-20261114', 'serbia-mfin-20261115',
    'single-vintage-reference-20261116',
  ]);
  expect(manifest.runs).toContainEqual(expect.objectContaining({
    id: 'eurostat-comext-products-20261201', unit: 'eurostat-comext-products', frequencies: ['annual'],
    added: 681686, revised: 0, seriesCount: 29924, storeSeriesCount: 29924, changes: [],
  }));
  expect(manifest.runs).toContainEqual(expect.objectContaining({
    id: 'eurostat-figaro-gvc-20261202', unit: 'eurostat-figaro-gvc', frequencies: ['annual'],
    added: 535365, revised: 0, seriesCount: 35691, storeSeriesCount: 35691, changes: [],
  }));
  expect(manifest.runs).toContainEqual(expect.objectContaining({
    id: 'eurostat-fats-20261130', unit: 'eurostat-fats', frequencies: ['annual'],
    added: 233362, revised: 0, seriesCount: 36277, storeSeriesCount: 38234,
  }));
  expect(manifest.runs).toContainEqual(expect.objectContaining({id:'eurostat-fdi-20261128',unit:'eurostat-fdi',frequencies:['annual'],added:35707}));expect(JSON.stringify(manifest)).toContain('historical-recovery-20261110');expect(JSON.stringify(manifest)).toContain('serbia-mfin-20261115');expect(JSON.stringify(manifest)).toContain('7799');expect(JSON.stringify(manifest)).toContain('143.39');expect(JSON.stringify(manifest)).toContain('143.41');expect(JSON.stringify(manifest)).not.toContain('hf-mh-20260930');
  const panel=page.locator('[data-observation-provenance]');await panel.locator(':scope > summary').click();await panel.getByRole('combobox').selectOption('high_frequency|hicp_monthly_index|2026-08');await expect(panel.locator('[data-provenance-dates]')).toContainText(en?'Not recorded; Atlas dates are not substituted':'未记录；不使用 Atlas 日期替代');await expect(panel.locator('[data-provenance-dates]')).toContainText('monthly-eurostat-20261019');
  await panel.locator('[data-revision-evidence] > summary').click();await expect(panel.locator('[data-revision-evidence]')).toContainText('143.39');await expect(panel.locator('[data-revision-evidence]')).toContainText('143.41');await expect(panel).toContainText(en?'do not automatically re-estimate':'不会自动重估');
  for(const dark of [false,true]){await page.evaluate(d=>document.documentElement.classList.toggle('dark',d),dark);const axe=await new AxeBuilder({page}).include('[data-observation-provenance]').analyze();expect(axe.violations.filter(v=>['serious','critical'].includes(v.impact??''))).toEqual([]);}expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
 });
 test(`annual pending observations never inherit a global application date ${prefix||'zh'}`,async({page})=>{
  await page.goto(`${prefix}/data/?country=serbia&indicator=hicp_inflation&from=2025&to=2025&history=0&sors=0`,{waitUntil:'networkidle'});await page.locator('details.mt-8 > summary').click();const p=page.locator('[data-observation-provenance]');await p.locator(':scope > summary').click();await expect(p.locator('[data-provenance-dates]')).toContainText('—');await expect(p.locator('[data-provenance-dates]')).toContainText(en?'No approved change evidence':'无已批准变更证据');await expect(p.locator('[data-provenance-dates]')).not.toContainText('serbia-20261020');await expect(page.locator('[data-coverage-summary="indicator"]')).toBeVisible();
 });
 test(`SORS annual and monthly provenance preserves original values and descriptive boundaries ${prefix||'zh'}`,async({page})=>{
  await page.goto(`${prefix}/data/?country=serbia&indicator=exports_goods_services&from=2000&to=2025&history=0`,{waitUntil:'networkidle'});await page.locator('details.mt-8 > summary').click();const p=page.locator('[data-observation-provenance]');await p.locator(':scope > summary').click();await expect(p.getByRole('combobox').locator('option[value="serbia_sors_annual|exports_goods_services_rsd|2023"]')).toHaveCount(1);await p.getByRole('combobox').selectOption('serbia_sors_annual|exports_goods_services_rsd|2023');await expect(p).toContainText('mill. RSD');await expect(p).toContainText('mill. EUR');await expect(p).toContainText('BIS');await expect(p).toContainText('2026-10-19T');await expect(p).toContainText(en?'not EU NUTS':'不等同于 EU NUTS');await p.locator('[data-revision-evidence] > summary').click();await expect(p.locator('[data-revision-evidence]')).toContainText('41,430.2491');await expect(p.locator('[data-revision-evidence]')).toContainText('41,430.2832');
  await page.goto(`${prefix}/data/?tab=high_frequency&country=serbia&sors_series=average_net_earnings_monthly`,{waitUntil:'networkidle'});await page.locator('details.mt-8 > summary').click();const monthly=page.locator('[data-sors-layer="monthly"] [data-observation-provenance]');await monthly.locator(':scope > summary').click();await expect(monthly).toContainText('RSD');await expect(monthly).toContainText(en?'SORS descriptive layer':'SORS 描述性层');await expect(monthly).toContainText(en?'Series cross-country flag':'序列跨国可比标记');
 });
}
