import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {researchWorkspaces} from '../../src/content/researchWorkspaces';
import {researchCountries} from '../../src/lib/researchData';
import {newsLibraryMetadata} from '../../src/lib/newsLibraryMetadata';
import publication from '../../src/data/macro/var_dynamic_response_publication_boundary.json';
for(const prefix of ['', '/en'])test(`map-only homepage and relocated research discovery ${prefix||'zh'}`,async({page})=>{
 test.setTimeout(120000);await page.goto(prefix+'/');await expect(page.locator('[data-home-coverage],[data-home-research],[data-home-var-gate],.latest-signals-grid')).toHaveCount(0);
 for(const c of researchCountries){const b=page.locator('.home-country-selector').getByRole('button',{name:c.iso2,exact:true});await b.focus();await page.keyboard.press('Enter');await expect(b).toHaveAttribute('aria-pressed','true');await expect(page.locator('.home-map-actions a').first()).toHaveAttribute('href',`${prefix}/countries/${c.slug}/`);await expect(page.locator('.home-map-actions a').last()).toHaveAttribute('href',`${prefix}/map/?country=${c.slug}`);}
 await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});
 for(const scheme of ['light','dark'] as const){await page.emulateMedia({colorScheme:scheme});const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(axe.violations.filter(v=>['serious','critical'].includes(v.impact??''))).toEqual([]);}
 await page.goto(prefix+'/workspaces/');await expect(page.locator('[data-home-coverage]')).toHaveCount(0);
 expect(publication.formal_dynamic_response_publication_available).toBe(false);expect(publication.formal_irf_publication_available).toBe(false);for(const w of researchWorkspaces)await expect(page.locator(`a[href="${prefix}/workspaces/${w.id}/"]`)).toHaveCount(1);
 await page.goto(prefix+'/models/?tab=run&skill=reduced_form_var');await expect(page.locator('#reduced_form_var [role=note]').filter({hasText:'IRF'})).toContainText(prefix?'blocked':'禁止发布');
 for(const [id,country] of [['d4','poland'],['hu-2022-08-12-catl-debrecen','hungary'],['cz-2023-10-16-repowereu-plan','czechia']]){await page.goto(prefix+'/workspaces/');const link=page.locator(`[data-home-case="${id}"] h3 a`);await expect(link).toHaveAttribute('href',id==='d4'?`${prefix}/politics/poland/?research_study=d4`:`${prefix}/models/?tab=run&skill=event_window_analysis&country=${country}&event=${id}&section=case`);await link.click();if(id==='d4')await expect(page.locator('[data-research-study]')).toHaveAttribute('open','');else await expect(page.locator(`[data-case-study="${id}"]`)).toBeVisible();}
 await page.goto(prefix+'/news/');await expect(page.locator('[data-home-news-check] time')).toHaveAttribute('datetime',newsLibraryMetadata.latestBatchSourceCheckedAt);await expect(page.locator('[data-latest-signals-meta]')).toContainText(newsLibraryMetadata.latestNewsBatch);
});
