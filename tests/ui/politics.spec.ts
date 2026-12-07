import { activeNotebookRaw } from "./notebook-storage";
import fs from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
import { parseNotebook } from "../../src/lib/researchNotebook";

for (const locale of ["zh-CN", "en"] as const) {
  const route=locale==='en'?'/en/politics/':'/politics/';
  test(`Politics filters, corrected vintage, missing seats, sources and notebook: ${locale}`, async ({page}) => {
    await page.goto(route+'?country=germany',{waitUntil:'networkidle'});
    const panel=page.locator('[data-politics-explorer]');
    await expect(panel.locator('[data-results-disclosure]')).not.toHaveAttribute('open','');
    await panel.locator('[data-results-disclosure] summary').focus();
    await page.keyboard.press('Enter');
    await expect(panel.locator('[data-results-disclosure]')).toHaveAttribute('open','');
    await expect(panel.locator('select').nth(1)).toHaveValue('el-de-bt-2025-02-23');
    await expect(panel.locator('table').first().locator('tbody tr')).toHaveCount(10); // Bundestag 1990, 1994 and 1998 added 2026-11-23
    await expect(panel.locator('[data-results-disclosure] table').locator('tbody tr')).toHaveCount(29);
    await panel.locator('select').nth(1).selectOption('el-de-bt-2021-09-26');
    await expect(panel.locator('[data-results-disclosure] table').locator('tbody tr')).toHaveCount(40);
    await expect(panel.locator('#politics-system')).toContainText('735');
    await expect(panel.locator('#politics-system')).toContainText('736');
    await expect(panel.locator('[data-results-disclosure] table')).toContainText('Nationaldemokratische Partei Deutschlands');
    await expect(panel.locator('[data-results-disclosure] table')).not.toContainText('Die Heimat');
    await panel.locator('select').nth(2).selectOption('seats');
    const missing=panel.locator('[data-results-disclosure] table').locator('tbody tr').filter({hasText:'Partei für Gesundheitsforschung'});
    await expect(missing.locator('td').first()).toHaveText('—');
    await panel.locator('[data-selected-election-collect] [data-notebook-add]').click();
    await expect(page.getByRole('banner')).toContainText('1');
    const notebook=parseNotebook((await activeNotebookRaw(page))!);
    expect(notebook.items[0].type).toBe('series_view');
    expect(notebook.items[0].metadata.filters).toMatchObject({election:'el-de-bt-2021-09-26',measure:'seats'});
    expect(notebook.items[0].metadata).not.toHaveProperty('rows');
    const sourceDetails=panel.locator('details').filter({has:page.getByText(locale==='en'?'Sources, provenance and downloads':'来源、出处与下载',{exact:true})});
    await sourceDetails.locator('summary').click();
    await expect(sourceDetails).toContainText('SHA-256');
    const response=await page.request.get('/research-data/political/germany/election_results.json');
    expect(response.ok()).toBe(true);expect((await response.json()).length).toBe(384); // 209 rows 2002–2025 + 175 rows 1990–1998 (second- and first-vote ballots)
    await page.reload({waitUntil:'networkidle'});
    await expect(panel.locator('select').nth(1)).toHaveValue('el-de-bt-2021-09-26');
    await expect(panel.locator('select').nth(2)).toHaveValue('seats');
    const language=locale==='en'?'中文':'English';await page.getByRole('link',{name:language,exact:true}).click();
    await expect(page.locator('[data-politics-explorer] select').nth(1)).toHaveValue('el-de-bt-2021-09-26');
  });
  test(`Politics charts, research details and two-election comparison: ${locale}`, async ({page}) => {
    await page.goto(route+'?election=el-de-bt-2025-02-23',{waitUntil:'networkidle'});
    const panel=page.locator('[data-politics-explorer]');
    await expect(panel.locator('[data-politics-chart="turnout"] [data-turnout-year]')).toHaveCount(10); // 1990–2025
    await expect(panel.locator('[data-politics-chart="turnout"] [data-turnout-year="2025"]')).toContainText('82.5%');
    // Only lists that won seats or reached 1% are charted; values are the published ones.
    await expect(panel.locator('[data-politics-chart="votes-seats"] [data-chart-list]')).toHaveCount(11);
    await expect(panel.locator('[data-politics-chart="votes-seats"] [data-chart-list]').first()).toContainText('164');
    await expect(panel.locator('[data-politics-research-details]')).toContainText('Sainte-Laguë/Schepers');
    await expect(panel.locator('[data-politics-research-details]')).toContainText('630');
    await expect(panel.locator('[data-compare-aggregates]')).toHaveCount(0);
    await panel.locator('[data-politics-compare] select').selectOption('el-de-bt-2021-09-26');
    await expect(panel.locator('[data-aggregate="turnout"]')).toContainText(locale==='en'?'−6.1 pp':'−6.1 个百分点');
    await expect(panel.locator('[data-aggregate="seats"]')).toContainText('+105');
    await expect(panel.locator('[data-aggregate="seats"]')).toContainText('735');
    // No identity is inferred: differently spelled labels stay on separate rows and no per-list change is shown.
    await panel.getByRole('button', {name:locale==='en'?'Election-specific ballot labels':'当届选票名称比较',exact:true}).click();
    const lists=panel.locator('[data-compare-lists]');
    await expect(lists.locator('tbody tr').filter({hasText:/^Die Linke/})).toHaveAttribute('data-label-row','one');
    await expect(lists.locator('tbody tr').filter({hasText:/^DIE LINKE/})).toHaveAttribute('data-label-row','one');
    await expect(lists.locator('thead th')).toHaveCount(5);
    await expect(panel.locator('[data-identity-limitation]')).toBeVisible();
    await panel.locator('[data-politics-cross-country]').scrollIntoViewIfNeeded(); // the shared country views load near the viewport
    await expect(panel.locator('[data-politics-cross-country] [data-country-comparison]')).toBeVisible();
    await expect(panel.locator('select').first().locator('option')).toHaveCount(1);
    expect(new URL(page.url()).searchParams.get('compare')).toBe('el-de-bt-2021-09-26');
    await page.reload({waitUntil:'networkidle'});
    await expect(panel.locator('[data-politics-compare] select')).toHaveValue('el-de-bt-2021-09-26');
    // Selecting the compared election as the main one drops the comparison instead of comparing an election with itself.
    await panel.locator('select').nth(1).selectOption('el-de-bt-2021-09-26');
    await expect(panel.locator('[data-compare-aggregates]')).toHaveCount(0);
    for(const text of ['forecast','probability','ranking']) await expect(panel.locator('[data-politics-compare]')).not.toContainText(text);
  });
  test(`Politics accessibility, canonical, mobile overflow and themes: ${locale}`, async ({page})=>{
    await page.goto(route,{waitUntil:'networkidle'});await page.evaluate(()=>document.fonts.ready);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href',`https://hy-central-europe-analysis.org${route}`);
    for(const scheme of ['light','dark'] as const){
      await page.emulateMedia({colorScheme:scheme});await expect(page.locator('html')).toHaveAttribute('data-theme',scheme);
      expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
      expect(await page.locator('body').evaluate(el=>el.scrollWidth<=innerWidth+2)).toBe(true);
    }
  });
  test(`Politics deliberate visual baseline: ${locale}`, async ({page},info)=>{
    await page.goto(route,{waitUntil:'networkidle'});await page.evaluate(()=>document.fonts.ready);
    await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});
    for(const scheme of ['light','dark'] as const){
      await page.emulateMedia({colorScheme:scheme});await expect(page.locator('html')).toHaveAttribute('data-theme',scheme);
      const name=`politics-${locale}-${scheme}.png`;
      if(!fs.existsSync(info.snapshotPath(name))&&info.config.updateSnapshots==='none')throw Error(`Missing deliberate Politics baseline ${name}`);
      await expect(page).toHaveScreenshot(name,{fullPage:true});
    }
  });
}

for (const locale of ['zh-CN','en'] as const) test(`Party history: official series, gaps, seat caveat and export (${locale})`, async ({page}) => {
  const prefix=locale==='en'?'/en':'';
  await page.goto(`${prefix}/politics/?country=germany`,{waitUntil:'networkidle'});
  const history=page.locator('[data-politics-history]');
  const series=history.locator('select').first();
  await expect(series).toHaveValue('');
  await expect(history.locator('[data-history-empty]')).toBeVisible();
  await expect(history.locator('[data-history-table]')).toHaveCount(0);
  await expect(history.locator('[data-history-export]')).toHaveCount(0);
  const linke=await series.locator('option').filter({hasText:/^Die Linke ·/}).getAttribute('value');
  await series.selectOption(linke!);
  await expect(history.locator('[data-history-year]')).toHaveCount(7);
  await expect(history.locator('[data-history-year="2002"]')).toContainText('PDS');
  await expect(history.locator('[data-history-year="2021"]')).toContainText('DIE LINKE');
  await expect(history.locator('[data-history-year="2021"]')).toContainText('4.9%');
  await expect(history.locator('[data-history-overview]')).toContainText(locale==='en'?'other names':'其他名称');
  await expect(history.locator('[data-history-research]')).toContainText('ct-de-');
  // A party that did not stand in every election shows gaps, never zero.
  const afd=await series.locator('option').filter({hasText:/^AfD ·/}).getAttribute('value');
  await series.selectOption(afd!);
  await expect(history.locator('[data-history-state="no_list"]')).toHaveCount(3);
  await expect(history.locator('[data-history-year="2009"] td').nth(1)).toHaveText('—');
  await history.locator('select').nth(1).selectOption('seats');
  await expect(history.locator('[data-seat-caveat]')).toBeVisible();
  expect(new URL(page.url()).searchParams.get('series')).toBe(afd);
  const download=page.waitForEvent('download');
  await history.locator('[data-history-export]').click();
  const file=await (await download).path();
  const csv=fs.readFileSync(file!,'utf8');
  expect(csv.split('\n')).toHaveLength(5);
  expect(csv).toContain('identity_verification_status');
  expect(csv).toContain('verified_official_longitudinal_series');
  expect(csv).not.toMatch(/el-de-bt-2009/);
  await page.reload({waitUntil:'networkidle'});
  await expect(series).toHaveValue(afd!);
  await expect(history.locator('select').nth(1)).toHaveValue('seats');
  await page.getByRole('link',{name:locale==='en'?'中文':'English',exact:true}).click();
  await expect(series).toHaveValue(afd!);
  await expect(history.locator('select').nth(1)).toHaveValue('seats');
  await series.selectOption('');
  await expect(history.locator('[data-history-empty]')).toBeVisible();
  expect(new URL(page.url()).searchParams.has('series')).toBe(false);
});

for (const locale of ['zh-CN','en'] as const) test(`Overview context entry preserves election and query (${locale})`, async ({page}) => {
  const route=`${locale==='en'?'/en':''}/politics/`;
  await page.goto(route+'?election=el-de-bt-2021-09-26&measure=seats&compare=el-de-bt-2025-02-23&comparison_mode=labels&series=invalid&series_measure=votes',{waitUntil:'networkidle'});
  await expect(page.locator('[data-politics-history] select').first()).toHaveValue('');
  await page.locator('[data-context-entry]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-context-disclosure]')).toHaveAttribute('open','');
  await expect(page.locator('[data-context-election="el-de-bt-2021-09-26"]')).toBeVisible();
  await expect.poll(()=>new URL(page.url()).searchParams.get('context')).toBe('1');
  for(const [key,value] of Object.entries({election:'el-de-bt-2021-09-26',measure:'seats',compare:'el-de-bt-2025-02-23',comparison_mode:'labels',series_measure:'votes'})) expect(new URL(page.url()).searchParams.get(key)).toBe(value);
  await page.reload({waitUntil:'networkidle'});
  await expect(page.locator('[data-context-disclosure]')).toHaveAttribute('open','');
  await page.getByRole('link',{name:locale==='en'?'中文':'English',exact:true}).click();
  await expect(page.locator('[data-context-disclosure]')).toHaveAttribute('open','');
  for(const [key,value] of Object.entries({election:'el-de-bt-2021-09-26',measure:'seats',compare:'el-de-bt-2025-02-23',comparison_mode:'labels',series_measure:'votes',context:'1'})) expect(new URL(page.url()).searchParams.get(key)).toBe(value);
  expect(await page.locator('body').evaluate(el=>el.scrollWidth<=innerWidth+2)).toBe(true);
});

for (const locale of ['zh-CN','en'] as const) test(`Jump navigation opens the political-economic context (${locale})`, async ({page}) => {
  await page.goto(`${locale==='en'?'/en':''}/politics/?country=germany`,{waitUntil:'networkidle'});
  const nav=page.locator('[data-politics-jump-nav]');
  await expect(nav.locator('a')).toHaveCount(4);
  await expect(page.locator('[data-context-disclosure]')).not.toHaveAttribute('open','');
  await nav.locator('[data-jump="politics-context-disclosure"]').click();
  await expect(page.locator('[data-context-disclosure]')).toHaveAttribute('open','');
  expect(new URL(page.url()).hash).toBe('#politics-context-disclosure');
  for (const id of ['politics-system','politics-compare-title','politics-history-title']) await expect(page.locator(`#${id}`)).toHaveCount(1);
});
