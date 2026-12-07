import { createElement, Fragment, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "@playwright/test";
import { PoliticalCountryComparison } from "../../src/components/PoliticalCountryComparison";
import type { PoliticalElectionView } from "../../src/lib/politicalExplorer";

// The comparison view is exercised with synthetic fixtures here and with the admitted Czechia 2025 election on the live
// page below. Playwright compiles imported TSX to its own JSX objects; convert them to React elements for static markup.
type PwNode = { __pw_type: "jsx"; type: unknown; props: Record<string, unknown>; key?: string | null };
const isPw = (node: unknown): node is PwNode => !!node && typeof node === "object" && (node as PwNode).__pw_type === "jsx";
function toReact(node: unknown, index = 0): ReactNode {
  if (Array.isArray(node)) return node.map((child, i) => toReact(child, i));
  if (!isPw(node)) return node as ReactNode;
  if (typeof node.type === "function") return toReact((node.type as (props: unknown) => unknown)(node.props), index);
  const { children, ...rest } = node.props ?? {};
  const type = typeof node.type === "string" ? node.type : Fragment;
  return createElement(type, typeof node.type === "string" ? { ...rest, key: node.key ?? index } : { key: node.key ?? index }, ...(children === undefined ? [] : [toReact(children)]));
}
const view = (extra: Partial<PoliticalElectionView>): PoliticalElectionView => ({ electionId: "e", year: 2017, date: "2017-09-24", resultVintage: "final", validSecondVotes: 1000, totalSeats: 100, publishedTurnout: 76.2, eligibleVoters: 2000, voters: 1500, system: { family: "f", allocationMethod: "Method A", baseSeats: 100, voteType: "second_vote" }, notes: { en: "System note A.", "zh-CN": "制度说明甲。" }, sources: [], results: [{ contestantId: "a1", nativeLabel: "Liste Eins", secondVotes: 600, publishedVoteShare: 60.0, seats: 60, sourceId: "s" }], country: "alpha", countryName: { en: "Alpha", "zh-CN": "甲国" }, chamber: "Chamber A", voteLabel: { en: "Second votes", "zh-CN": "第二票" }, originalLanguage: "de", ...extra });
const a = view({});
const b = view({ electionId: "f", year: 2016, date: "2016-12-11", country: "beta", countryName: { en: "Beta", "zh-CN": "乙国" }, chamber: "Chamber B", originalLanguage: "ro", voteLabel: { en: "Chamber list votes", "zh-CN": "众议院名单票" }, totalSeats: null, publishedTurnout: null, system: { family: "g", allocationMethod: "not established", baseSeats: null, voteType: "chamber_list_vote" }, notes: { en: "System note B.", "zh-CN": "制度说明乙。" }, results: [{ contestantId: "b1", nativeLabel: "LISTA UNU", secondVotes: 450, publishedVoteShare: null, seats: 3, sourceId: "s" }, { contestantId: "b2", nativeLabel: "LISTA DOI", secondVotes: 5, publishedVoteShare: null, seats: null, sourceId: "s" }] });
const render = (locale: "zh-CN" | "en") => renderToStaticMarkup(createElement(Fragment, null, toReact(PoliticalCountryComparison({ a, b, locale }))));

for (const locale of ["zh-CN", "en"] as const) test(`cross-country view: side by side, caveated, never ranked or differenced (${locale})`, () => {
  const html = render(locale);
  expect(html).toContain(locale === "en" ? "held 1 year apart" : "相隔 1 年");
  expect(html).toContain(locale === "en" ? "The seat-allocation methods differ." : "席位分配方法也不同。");
  expect(html).toContain("System note A.".replace("System note A.", locale === "en" ? "System note A." : "制度说明甲。"));
  // Missing totals stay missing and derived shares are labelled.
  expect(html).toMatch(/data-fact="seats"[\s\S]*?(not established|尚未确定)/);
  expect(html).toContain('data-share-basis="derived"');
  expect(html).toContain('data-share-basis="published"');
  expect(html).toContain("45.0%");
  expect(html).not.toContain("LISTA DOI"); // below 1% and no seats: not charted
  expect((html.match(/<th scope="col">/g) ?? []).length).toBe(3 + 4 + 4);
  // No ranking or difference column, no forecast wording, and no raw enum values.
  expect(html).not.toMatch(/<th[^>]*>[^<]*(Rank|Difference|排名|差值)/i);
  expect(html).not.toMatch(/forecast|probab|预测|second_vote|chamber_list_vote/i);
  if (locale === "en") expect(html.replace(/<span lang="(de|ro)"[^>]*>[^<]*<\/span>/g, "")).not.toMatch(/[㐀-鿿]/u);
});

for (const locale of ["zh-CN", "en"] as const) test(`live politics page compares Germany 2025 with the admitted Czechia 2025 election, side by side and caveated (${locale})`, async ({ page }) => {
  await page.goto(locale === "en" ? "/en/politics/?country=germany" : "/politics/?country=germany", { waitUntil: "networkidle" });
  const panel = page.locator("[data-politics-explorer]");
  await expect(panel.locator("[data-cross-country-disabled]")).toHaveCount(0);
  await expect(panel.locator("select").first().locator("option")).toHaveCount(1); // Germany stays the primary country
  const comparison = panel.locator("[data-country-comparison]");
  await page.locator("[data-politics-cross-country]").scrollIntoViewIfNeeded(); // the shared country views load near the viewport
  await expect(comparison).toBeVisible();
  await expect(comparison.locator("[data-comparison-caveat]")).toBeVisible();
  await expect(comparison.locator("[data-country-lists='czechia']")).toContainText("ANO 2011");
  await expect(comparison.locator("[data-country-lists='czechia'] tbody tr").first()).toHaveAttribute("data-share-basis", "published");
  const facts = await comparison.locator("[data-country-facts]").innerText();
  expect(facts).toMatch(/630/); expect(facts).toMatch(/200/);
  const html = await comparison.innerHTML();
  expect(html).not.toMatch(/<th[^>]*>[^<]*(Rank|Difference|排名|差值)/i);
  expect(html).not.toMatch(/forecast|probab|预测/i);
  expect((await page.request.get("/research-data/political/czechia/election_results.json")).status()).toBe(200);
  await panel.getByText(locale === "en" ? "Sources, provenance and downloads" : "来源、出处与下载", { exact: true }).click();
  await expect(panel.locator("[data-politics-definitions]")).toContainText(locale === "en" ? "Derived vote share" : "计算得票率");
  await expect(panel.locator("[data-politics-definitions]")).toContainText("voters / eligible voters");
  expect((await page.request.get("/research-data/political/romania/election_results.json")).status()).toBe(200);
});

for (const locale of ["zh-CN", "en"] as const) test(`publication-gate status lists every country as admitted and shows no values (${locale})`, async ({ page }) => {
  await page.goto(locale === "en" ? "/en/politics/?country=germany" : "/politics/?country=germany", { waitUntil: "networkidle" });
  const status = page.locator("[data-politics-explorer] [data-admission-status]");
  await status.locator("summary").click();
  await expect(status.locator("[data-admission-state='admitted']")).toHaveCount(10);
  for (const country of ["croatia", "slovenia", "romania", "austria"]) await expect(status.locator(`[data-admission='${country}']`)).toHaveAttribute("data-admission-state", "admitted");
  await expect(status.locator("[data-admission='germany']")).toHaveAttribute("data-admission-state", "admitted");
  await expect(status.locator("[data-admission='czechia']")).toHaveAttribute("data-admission-state", "admitted");
  await expect(status.locator("[data-admission='poland']")).toHaveAttribute("data-admission-state", "admitted");
  await expect(status.locator("[data-admission='slovakia']")).toHaveAttribute("data-admission-state", "admitted");
  await expect(status.locator("[data-admission='hungary']")).toHaveAttribute("data-admission-state", "admitted");
  await expect(status.locator("[data-admission='serbia']")).toHaveAttribute("data-admission-state", "admitted");
  await expect(status.locator("[data-admission-state='blocked']")).toHaveCount(0);
  await expect(status.locator("[data-admission='hungary']")).toContainText("robots.txt");
  expect(await status.innerText()).not.toMatch(/\d{1,3}(,\d{3})+|\d+(\.\d+)?\s?%/);
  if (locale === "en") expect(await status.innerText()).not.toMatch(/[㐀-鿿]/u);
  expect((await page.request.get("/research-data/political/austria/election_results.json")).status()).toBe(200);
  expect((await page.request.get("/research-data/political/hungary/election_results.json")).status()).toBe(200);
});

for (const locale of ["zh-CN", "en"] as const) test(`Germany 2025 rule fields point to the sourced system description, and no admitted country shows a blocker cause (${locale})`, async ({ page }) => {
  await page.goto(locale === "en" ? "/en/politics/?country=germany" : "/politics/?country=germany", { waitUntil: "networkidle" });
  const details = page.locator("[data-national-research]");
  await details.locator("summary").click();
  await expect(details.locator("[data-system-description]")).toContainText(locale === "en" ? "5% rule" : "5%规则");
  await expect(details.locator("[data-system-description-source]").first()).toBeVisible();
  await expect(details).toContainText(locale === "en" ? "Not recorded as a separate structured field" : "未作为单独的结构字段记录");
  await expect(details).not.toContainText(locale === "en" ? "Not established in the authorised structured records" : "授权结构记录中尚未确立");
  const status = page.locator("[data-admission-status]");
  await status.locator("summary").click();
  await expect(status.locator("[data-admission='austria'] [data-admission-cause]")).toHaveCount(0);
  await expect(status.locator("[data-admission='czechia'] [data-admission-cause]")).toHaveCount(0);
  await expect(status.locator("[data-admission='hungary'] [data-admission-cause='reuse_restriction']")).toHaveCount(0);
  await expect(status.locator("[data-admission='germany'] [data-admission-cause]")).toHaveCount(0);
});

for (const locale of ["zh-CN", "en"] as const) test(`Czech view: real 2017–2025 election comparison, rule differences and Germany comparison (${locale})`, async ({ page }) => {
  const prefix = locale === "en" ? "/en" : "";
  await page.goto(`${prefix}/politics/?country=germany`, { waitUntil: "networkidle" });
  await page.locator('[data-politics-country-view="czechia"]').click();
  await page.waitForURL(`**${prefix}/politics/czechia/`);
  const panel = page.locator("[data-politics-explorer]");
  await expect(panel.locator("tbody th button")).toHaveCount(7); // 2002, 2006, 2010 and 2013 admitted 2026-11-21
  const details = panel.locator("[data-national-research]");
  await details.locator("summary").click();
  await expect(details).toContainText("11%");
  await panel.locator("select").nth(1).selectOption({ label: "2017" });
  await expect(panel.locator("#politics-system")).toContainText("Vol 58/2017-173");
  await expect(details).toContainText("20%");
  await page.getByLabel(locale === "en" ? "Compare 2017 with" : "将 2017 年与以下选举比较").selectOption({ label: "2021" });
  const compare = panel.locator("[data-compare-aggregates]");
  await expect(compare).toBeVisible();
  await expect(compare.locator('[data-aggregate="turnout"] td')).toHaveText(["60.84", "65.43", locale === "en" ? "+4.59 pp" : "+4.59 个百分点"]);
  // Only the seven register-verified party series are offered, after the empty choice.
  await expect(panel.locator("[data-politics-history] select").first().locator("option")).toHaveCount(8);
  await page.locator("[data-politics-cross-country]").scrollIntoViewIfNeeded(); // the shared country views load near the viewport
  await expect(panel.locator("[data-country-comparison]")).toBeVisible();
  await expect(panel.locator("[data-country-lists='germany']")).toBeVisible();
  await expect(panel).not.toContainText("Bundeswahlleiterin, Wiesbaden. Source links");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await panel.locator('[data-politics-country-view="germany"]').click();
  await page.waitForURL(`**${prefix}/politics/germany/`);
  await expect(page.locator("[data-politics-explorer] select").first().locator("option")).toHaveCount(1);
});

test("Czech identity: party series, whole coalition figures and verified comparison in both languages", async ({ page }) => {
  await page.goto("/en/politics/czechia/");
  const panel = page.locator("[data-czech-continuity]");
  await expect(panel.locator("[data-continuity-entity]")).toHaveCount(11);
  const ods = panel.locator('[data-continuity-entity="ODS"]');
  await expect(ods.locator('[data-continuity-status="coalition_member"]')).toHaveCount(2);
  await expect(ods.locator('[data-continuity-status="coalition_member"]').first()).toContainText("not attributed to members");
  await expect(panel.locator('[data-continuity-entity="ANO"]')).toContainText("seat rules changed");
  await expect(panel.locator("[data-continuity-unresolved] summary")).toContainText("Unresolved relationships");
  await page.goto("/en/politics/czechia/?election=el-cz-ps-2025-10-03&compare=el-cz-ps-2021-10-08");
  await expect(page.locator("[data-linked-comparison]")).toBeVisible();
  await expect(page.locator('[data-linked-unit="coalition"]')).toHaveCount(1);
  await expect(page.locator('[data-linked-unit="party"]')).toHaveCount(2);
  await expect(page.locator("[data-verified-table]")).toHaveCount(0);
  await page.goto("/politics/czechia/");
  await expect(page.locator("[data-czech-continuity] h2")).toHaveText("名单身份与连续性");
});

test("Poland: national results, whole coalition lists, register-verified series, comparison with Germany", async ({ page }) => {
  await page.goto("/en/politics/poland/");
  await expect(page.locator("h1")).toHaveText("Polish parliamentary elections");
  const explorer = page.locator("[data-politics-explorer]");
  await expect(explorer).toContainText("KOMITET WYBORCZY PRAWO I SPRAWIEDLIWOŚĆ");
  await expect(explorer).toContainText("Coalition list");
  await expect(page.locator("[data-politics-history] select").first().locator("option")).toHaveCount(6);
  await page.locator("[data-politics-cross-country]").scrollIntoViewIfNeeded(); // the shared country views load near the viewport
  await expect(page.locator("[data-country-comparison]")).toBeVisible();
  await expect(page.locator("[data-continuity-entity]")).toHaveCount(5);
  const po = page.locator('[data-continuity-entity="Platforma Obywatelska RP"]');
  await expect(po.locator('[data-continuity-status="no_list"]')).toHaveCount(2);
  await expect(po.locator('[data-continuity-status="no_list"]').first()).toContainText("whose members are not stated");
  await expect(page.locator("[data-continuity-unresolved] summary")).toContainText("5");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.goto("/politics/poland/");
  await expect(page.locator("h1")).toHaveText("波兰议会选举");
});

test("Slovakia: 2023 list results, stated kinds only, and comparison with three countries", async ({ page }) => {
  await page.goto("/en/politics/slovakia/");
  await expect(page.locator("h1")).toHaveText("Slovak parliamentary election");
  const explorer = page.locator("[data-politics-explorer]");
  await expect(explorer).toContainText("SMER - sociálna demokracia");
  await expect(explorer).toContainText("Coalition list");
  await page.locator("[data-politics-cross-country]").scrollIntoViewIfNeeded(); // the shared country views load near the viewport
  await expect(page.locator("[data-country-comparison]")).toBeVisible();
  for (const slug of ["germany", "czechia", "poland", "serbia"]) await expect(page.locator(`[data-politics-country-view="${slug}"]`)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.goto("/en/politics/poland/");
  await expect(page.locator('[data-continuity-entity="Prawo i Sprawiedliwość"] [data-identity-evidence]')).toContainText("not a register extract");
  await expect(page.locator('[data-continuity-entity="Prawo i Sprawiedliwość"] [data-identity-evidence] a')).toHaveCount(4);
  await page.goto("/politics/slovakia/");
  await expect(page.locator("h1")).toHaveText("斯洛伐克议会选举");
});

for (const locale of ["en", "zh-CN"] as const) test(`Hungary: whole chamber attributed, separate ballots, computed figures labelled, research reachable (${locale})`, async ({ page }) => {
  test.setTimeout(180000);
  const en = locale === "en";
  await page.goto(`${en ? "/en" : ""}/politics/hungary/`, { waitUntil: "networkidle" });
  await expect(page.locator("h1")).toHaveText(en ? "Hungarian parliamentary elections" : "匈牙利议会选举");
  const explorer = page.locator("[data-politics-explorer]");
  await expect(explorer).toContainText("Tisztelet és Szabadság Párt");
  await expect(explorer).toContainText(en ? "93 national list seats and 106 single-member district seats" : "93 个全国名单席位和 106 个单一选区席位");
  await expect(page.locator('[data-chart-list="ct-hu-ogy26-p02"] [data-chart-seats="whole_chamber"]')).toContainText(en ? "141 seats (list 45 + constituency 96)" : "141 席（名单 45 + 单选区 96）");
  await expect(explorer).toContainText(en ? "Turnout, computed from official counts" : "投票率，根据官方人数计算");
  await expect(page.locator("[data-politics-summary]")).toContainText(en ? "computed within this ballot" : "在此选票内计算");
  await expect(page.locator("[data-politics-summary]")).toContainText("79");
  await expect(page.locator('[data-chart-list="ct-hu-ogy26-p02"]')).toContainText("45");
  await expect(explorer).not.toContainText("Országos Örmény Önkormányzat", { ignoreCase: true });
  // Missing values read as a bare dash, and no list is pointed at a verified series Hungary does not have.
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
  const noLink = en ? "no verified link to another election" : "没有与其他届选举的已核实关联";
  await expect(explorer).toContainText(noLink);
  await expect(page.locator("body")).not.toContainText("—%");
  await expect(explorer).not.toContainText(en ? "see verified series comparison below" : "已核实序列比较见下方");
  // Across countries only whole-chamber seats are set side by side: Tisza 141 ÷ 199, never its 45 list seats ÷ 199.
  const hu = page.locator("[data-country-comparison] [data-country-lists='hungary']");
  await expect(hu).toContainText("141");
  await expect(hu).toContainText("70.9%");
  await expect(hu).not.toContainText("22.6%");
  await page.goto(`${en ? "/en" : ""}/politics/hungary/?election=el-hu-ogy-2022-04-03&vote_type=hu_nationality_list_vote`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-politics-explorer]")).toContainText("MAGYARORSZÁGI NÉMETEK ORSZÁGOS ÖNKORMÁNYZATA");
  await expect(page.locator("[data-politics-explorer]")).not.toContainText("MI HAZÁNK MOZGALOM");
  for (const slug of ["germany", "czechia", "poland", "slovakia", "serbia"]) await expect(page.locator(`[data-politics-country-view="${slug}"]`)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.goto(`${en ? "/en" : ""}/politics/hungary/?context=1&research_q=D`, { waitUntil: "networkidle" });
  const research = page.locator("[data-comparative-research]");
  await expect(research).toBeVisible({ timeout: 60000 });
  await expect(research.locator("[data-research-case]")).toHaveAttribute("data-research-case", "el-hu-ogy-2026-04-12");
  await expect(research.locator("[data-research-case]")).toHaveAttribute("data-research-case-status", "not_documented");
  await page.goto("/en/politics/?country=germany");
  await expect(page.locator('[data-politics-country-view="hungary"]')).toBeVisible();
});

test("a list keeps the verified series pointer only where a verified series holds it", async ({ page }) => {
  await page.goto("/en/politics/poland/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
  const explorer = page.locator("[data-politics-explorer]");
  await expect(explorer).toContainText("see verified series comparison below");
  await expect(explorer).toContainText("no verified link to another election");
});

for (const [route, country] of [["/en/politics/slovakia/", "slovakia"], ["/en/politics/poland/", "poland"], ["/politics/czechia/", "czechia"]] as const) test(`election-macro comparison across four countries from ${country}`, async ({ page }) => {
  await page.goto(route);
  await page.locator("[data-context-disclosure] > summary").click();
  const table = page.locator("[data-election-macro]");
  await expect(table).toBeVisible();
  await expect(table.locator("[data-macro-election]")).toHaveCount(31); // +4 Serbia (2020, 2022, 2023, 2026), comparison sets from 2026-11-15; +3 Hungary (2010, 2014, 2018), 2026-11-20; +4 Czechia (2002, 2006, 2010, 2013), 2026-11-21; +2 Hungary (2002, 2006), 2026-11-22; +1 Hungary 1998, 2026-11-23
  await expect(table.locator('[data-macro-election="el-sk-nrsr-2023-09-30"]')).toHaveAttribute("data-macro-status", "published");
  await expect(table.locator('[data-macro-election="el-sk-nrsr-2023-09-30"]')).toContainText("2022");
  await table.locator("select").first().selectOption("real_gdp_growth");
  await expect(table.locator('[data-macro-election="el-de-bt-2013-09-22"]')).toHaveAttribute("data-macro-status", "missing");
  await table.locator("select").nth(1).selectOption("retrospective_calendar_year");
  await expect(table.locator('[data-macro-election="el-sk-nrsr-2023-09-30"]')).toContainText("2023");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test("published before polling day: dated values stay separate from current figures", async ({ page }) => {
  await page.goto("/en/politics/slovakia/");
  await page.locator("[data-context-disclosure] > summary").click();
  const table = page.locator("[data-election-as-of]");
  await expect(table).toBeVisible();
  await expect(table.locator("[data-as-of-row]")).toHaveCount(20);
  const deficit = table.locator('[data-as-of-row="el-sk-nrsr-2023-09-30:fiscal_balance_gdp"]');
  await expect(deficit).toContainText("−2.0");
  await expect(deficit).toContainText("−1.6");
  await expect(table.locator('[data-as-of-row="el-cz-ps-2025-10-03:unemployment_rate"]')).toHaveAttribute("data-as-of-status", "not_established");
  await expect(table.locator('[data-as-of-row="el-de-bt-2025-02-23:hicp_inflation"]')).toContainText("flash estimate");
  await expect(table.locator('[data-as-of-row="el-sk-nrsr-2023-09-30:real_gdp_growth"]')).toContainText("Not held for this period");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

for (const locale of ["en", "zh-CN"] as const) test(`comparative research workflow answers each question from a shareable selection and exports evidence (${locale})`, async ({ page }) => {
  const en = locale === "en";
  await page.goto(`${en ? "/en" : ""}/politics/slovakia/?context=1`, { waitUntil: "networkidle" });
  const panel = page.locator("[data-comparative-research]");
  await expect(panel).toBeVisible({ timeout: 30000 });
  await expect(panel.locator("[data-research-boundary]")).toContainText(en ? "An association is not a cause" : "关联不等于因果");
  // A: all thirty elections (Serbia 2020, 2022, 2023 and 2026 from 2026-11-15; Hungary 2010, 2014 and 2018 from 2026-11-20; Czechia 2002–2013 from 2026-11-21; Hungary 2002 and 2006 from 2026-11-22), one row each, gaps stated.
  await expect(panel.locator("[data-research-a-table] [data-research-row]")).toHaveCount(31); // Hungary 1998 added 2026-11-23
  await expect(panel.locator('[data-research-row="el-de-bt-2013-09-22"] [data-research-cell="missing"]').first()).toBeVisible();
  await expect(panel.locator("[data-research-findings='A']")).toContainText(en ? "from 0.1 (Poland 2015) to 13.2 (Poland 2023)" : "从 0.1（波兰 2015）到 13.2（波兰 2023）");
  // B: unselecting a middle election removes its pairs and never joins its neighbours.
  await panel.locator("[data-research-question]").selectOption("B");
  await expect(panel.locator('[data-research-pair="el-pl-sejm-2019-10-13:el-pl-sejm-2023-10-15:hicp_inflation"]')).toContainText("+12");
  await panel.locator('[data-research-election="el-cz-ps-2021-10-08"]').uncheck();
  await expect(panel.locator('[data-research-pair*="el-cz-ps-2021-10-08"]')).toHaveCount(0);
  await expect(panel.locator('[data-research-pair*="el-cz-ps-2017-10-20:el-cz-ps-2025-10-03"]')).toHaveCount(0);
  await panel.locator('[data-research-election="el-cz-ps-2021-10-08"]').check();
  // The released view cannot produce a change between elections.
  await panel.locator("[data-research-view]").selectOption("released_before_election");
  await expect(panel.locator('[data-research-change="calculated"]')).toHaveCount(0);
  await panel.locator("[data-research-view]").selectOption("last_complete_year");
  // C: coefficients only where enough pairs exist, within one country.
  await panel.locator("[data-research-question]").selectOption("C");
  await expect(panel.locator('[data-research-association="germany:government_debt_gdp:turnout_change"]')).toHaveAttribute("data-research-association-status", "coefficient");
  await expect(panel.locator('[data-research-association="poland:government_debt_gdp:turnout_change"]')).toHaveAttribute("data-research-association-status", "direction_only");
  await expect(panel.locator("[data-research-c-direction]")).toBeVisible();
  // D: revision, different period and missing evidence stay distinct.
  await panel.locator("[data-research-question]").selectOption("D");
  await expect(panel.locator("[data-research-released]")).toHaveCount(20);
  await expect(panel.locator('[data-research-released="el-cz-ps-2025-10-03:unemployment_rate"]')).toHaveAttribute("data-research-released-status", "not_established");
  await expect(panel.locator('[data-research-released="el-sk-nrsr-2023-09-30:fiscal_balance_gdp"] [data-research-relation="same_period_revision"]').first()).toBeVisible();
  await expect(panel.locator('[data-research-released="el-de-bt-2025-02-23:fiscal_balance_gdp"] [data-research-relation="different_period"]').first()).toBeVisible();
  // The address reproduces a narrowed selection after reload.
  await panel.locator('[data-research-country="germany"]').uncheck();
  await page.waitForFunction(() => new URLSearchParams(location.search).get("research_q") === "D" && !new URLSearchParams(location.search).get("research_countries")?.includes("germany"));
  await page.reload({ waitUntil: "networkidle" });
  const again = page.locator("[data-comparative-research]");
  await expect(again.locator("[data-research-question]")).toHaveValue("D", { timeout: 30000 });
  await expect(again.locator('[data-research-country="germany"]')).not.toBeChecked();
  await expect(again.locator("[data-research-released]")).toHaveCount(15);
  // Both exports hold the evidence; the JSON records a digest and the selection.
  const [json] = await Promise.all([page.waitForEvent("download"), again.locator("[data-research-export-json]").click()]);
  expect(json.suggestedFilename()).toBe("election-comparative-research.json");
  const pkg = JSON.parse(await (await import("node:fs/promises")).readFile(await json.path(), "utf8"));
  expect(pkg.evidence_sha256).toMatch(/^[0-9a-f]{64}$/);
  expect(pkg.evidence.descriptive_only).toBe(true);
  expect(pkg.evidence.selection.countries).toEqual(["czechia", "hungary", "poland", "serbia", "slovakia"]);
  await expect(again.locator("[data-research-digest]")).toContainText(pkg.evidence_sha256);
  const [csv] = await Promise.all([page.waitForEvent("download"), again.locator("[data-research-export-csv]").click()]);
  expect(csv.suggestedFilename()).toBe("election-comparative-research.csv");
});

for (const locale of ["en", "zh-CN"] as const) test(`research deep link: Poland 2023 question D opens, restores and exports (${locale})`, async ({ page }) => {
  test.setTimeout(240000);
  const base = locale === "en" ? "/en/politics/poland/" : "/politics/poland/";
  await page.goto(`${base}?context=1&research_q=D`, { waitUntil: "networkidle" });
  const panel = page.locator("[data-comparative-research]");
  await expect(panel.locator("[data-research-question]")).toHaveValue("D", { timeout: 60000 });
  await expect(panel).toBeInViewport();
  expect(new URL(page.url()).searchParams.get("research_countries"), "an untouched deep link stays short").toBeNull();
  const box = panel.locator('[data-research-case="el-pl-sejm-2023-10-15"]');
  await expect(box).toHaveAttribute("data-research-case-status", "documented");
  await expect(box.locator("[data-research-case-row]")).toHaveCount(5);
  // The selection's gap is named, so it is not read as a gap in the inspected election.
  await expect(panel.locator('[data-research-availability="partial"]')).toContainText(locale === "en" ? "Czechia 2025" : "捷克 2025");
  await expect(panel.locator('[data-research-availability="partial"]')).toContainText(locale === "en" ? "Poland 2023" : "波兰 2023");
  const hicp = box.locator('[data-research-case-row="hicp_inflation"]');
  await expect(hicp.locator("[data-research-case-released]")).toContainText("9.5");
  await expect(hicp.locator("[data-research-case-released]")).toContainText("2023-08");
  await expect(hicp.locator('[data-research-case-view="last_complete_year"]')).toHaveAttribute("data-research-relation", "different_frequency");
  await expect(hicp.locator('[data-research-case-view="election_calendar_year"]')).toContainText("10.9");
  await expect(box).not.toContainText(/RCH_A|PC_ACT/);
  await expect(hicp.locator("[data-research-case-evidence] a")).toHaveAttribute("href", /2-19092023/);
  const debt = box.locator('[data-research-case-row="government_debt_gdp"]');
  await expect(debt.locator("[data-research-case-revision]")).toHaveAttribute("data-research-case-revision", "-0.3");
  await expect(debt.locator("[data-research-case-later]")).toContainText("49.3");
  await expect(box.locator('[data-research-case-row="real_gdp_growth"] [data-research-condition="no_current_series_at_frequency"]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // The export carries the question and case that are on the page.
  const [csv] = await Promise.all([page.waitForEvent("download"), panel.locator("[data-research-export-csv]").click()]);
  const text = await (await import("node:fs/promises")).readFile(await csv.path(), "utf8");
  expect(text).toMatch(/"as_of_case","poland","el-pl-sejm-2023-10-15","","government_debt_gdp".*"49\.1","48\.8","-0\.3"/);
  // Changing the question keeps the selection, and every question gives a result.
  await panel.locator('[data-research-country="germany"]').uncheck();
  await panel.locator("[data-research-question]").selectOption("B");
  await expect(panel.locator("[data-research-b-table]")).toBeVisible();
  await page.waitForFunction(() => { const q = new URLSearchParams(location.search); return q.get("research_q") === "B" && q.get("context") === "1" && !q.get("research_countries")?.includes("germany"); });
  await panel.locator("[data-research-question]").selectOption("C");
  await expect(panel.locator("[data-research-c-pairs]")).toBeVisible();
  // Without Germany, Czechia's six successive pairs (2002–2025, admitted 2026-11-21) give enough pairs: no partial notice.
  await expect(panel.locator("[data-research-availability]")).toHaveCount(0);
  await panel.locator("[data-research-question]").selectOption("A");
  await expect(panel.locator("[data-research-a-table]")).toBeVisible();
  // An election without dated releases says so; a pilot chosen here survives a reload.
  await panel.locator("[data-research-question]").selectOption("D");
  await panel.locator("[data-research-case-select]").selectOption("el-pl-sejm-2019-10-13");
  await expect(panel.locator("[data-research-case]")).toHaveAttribute("data-research-case-status", "not_documented");
  await expect(panel.locator('[data-research-condition="first_release_dates_not_recorded"]')).toHaveCount(5);
  await panel.locator("[data-research-case-select]").selectOption("el-cz-ps-2025-10-03");
  await page.waitForFunction(() => new URLSearchParams(location.search).get("research_case") === "el-cz-ps-2025-10-03");
  await page.reload({ waitUntil: "networkidle" });
  const again = page.locator("[data-comparative-research]");
  await expect(again.locator("[data-research-case]")).toHaveAttribute("data-research-case", "el-cz-ps-2025-10-03", { timeout: 60000 });
  await expect(again.locator("[data-research-case]")).toHaveAttribute("data-research-case-status", "partly_documented");
  await expect(again.locator('[data-research-case-row="unemployment_rate"]')).toHaveAttribute("data-research-case-row-status", "not_established");
  // The page's election parameter and a bare research_q keep working.
  await page.goto(`${base}?election=el-pl-sejm-2019-10-13&research_q=D`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-research-case]")).toHaveAttribute("data-research-case", "el-pl-sejm-2019-10-13", { timeout: 60000 });
  await page.goto(`${base}?context=1&research_q=C`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-research-question]")).toHaveValue("C", { timeout: 60000 });
  await page.goto(`${base}?context=1&research_q=nonsense`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-research-question]")).toHaveValue("A", { timeout: 60000 });
});

for (const locale of ["en", "zh-CN"] as const) test(`research case: one protocol, twelve pairs, reproducible export from any country page (${locale})`, async ({ page }) => {
  test.setTimeout(180000);
  const en = locale === "en";
  const digests: string[] = [];
  for (const country of ["poland", "hungary"]) {
    await page.goto(`${en ? "/en" : ""}/politics/${country}/?research_study=d4`, { waitUntil: "networkidle" });
    const study = page.locator("[data-research-study='d4-turnout-and-pre-election-conditions']");
    await expect(study).toBeVisible({ timeout: 60000 });
    await expect(study).toHaveAttribute("open", "");
    await expect(study.locator("[data-study-pair]")).toHaveCount(12);
    await expect(study.locator("[data-research-study-findings]")).toContainText(en ? "Turnout rose in 10 and fell in 2 of 12 pairs" : "12 组中投票率上升 10 组、下降 2 组");
    await expect(study.locator("[data-study-pair='el-hu-ogy-2022-04-03|el-hu-ogy-2026-04-12']")).toContainText(en ? "no verified identity" : "无已核实身份");
    await expect(study.locator("[data-study-model='calculated']")).toHaveCount(2);
    await expect(study).not.toContainText(/forecast|predict|rank|预测|排名/i);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    const [download] = await Promise.all([page.waitForEvent("download"), study.locator("[data-research-study-export-json]").click()]);
    const text = await (await import("node:fs")).promises.readFile((await download.path())!, "utf8");
    const json = JSON.parse(text);
    expect(json.evidence.pairs).toHaveLength(12);
    digests.push(json.evidence_sha256);
    await expect(study.locator("[data-research-study-digest]")).toContainText(json.evidence_sha256);
  }
  expect(digests[0]).toBe(digests[1]);
});
