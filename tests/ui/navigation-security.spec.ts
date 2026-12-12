import { expect, test } from "@playwright/test";
import { allowedSlug, atlasItemTarget, countryProfileHref, externalSourceLink, EXTERNAL_SOURCE_REL } from "../../src/lib/safeNavigation";

// Pure unit tests for the navigation boundary (no page needed). Invalid input must never produce an href.
const ATLAS = "https://hy-central-europe-analysis.org";
const hostile = [
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "file:///etc/passwd",
  "http://example.com",
  "https://user:pass@example.com/",
  "https://example.com/?token=abc",
  "https://example.com/?api_key=abc",
  "https://example.com/?API-KEY=abc&x=1",
  "https://example.com/?secret=1",
  "https://example.com/?password=1",
  "https://example.com/\r\nSet-Cookie:x=1",
  "https://exa\tmple.com/",
  "https://example.com/\u0000",
  " https://example.com/",
  "https://example.com/ ",
  "//example.com/path",
  "",
  "not a url",
];

test("external source links: hostile and malformed URLs never become hrefs", () => {
  for (const value of [...hostile, 42, null, undefined, {}]) expect(externalSourceLink(value), String(value)).toBeNull();
});

test("external source links: valid https URLs are canonicalised and expose their host", () => {
  expect(externalSourceLink("https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_manr/default/table?lang=en")).toEqual({ href: "https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_manr/default/table?lang=en", host: "ec.europa.eu" });
  expect(externalSourceLink("https://EXAMPLE.com/a b")).toEqual({ href: "https://example.com/a%20b", host: "example.com" });
  // malformed percent-encoding is kept literally by URL parsing; the result is still a canonical https href
  expect(externalSourceLink("https://example.com/%E0%A4%A")?.href).toBe("https://example.com/%E0%A4%A");
  expect(EXTERNAL_SOURCE_REL).toBe("noreferrer");
});

test("Atlas item targets: only the exact Atlas origin and allowed paths", () => {
  for (const value of [...hostile,
    "https://example.com/data/",
    "https://hy-central-europe-analysis.org.evil.com/data/",
    "http://hy-central-europe-analysis.org/data/",
    "https://user:pass@hy-central-europe-analysis.org/data/",
    "https://hy-central-europe-analysis.org/",
    "https://hy-central-europe-analysis.org/admin/",
    "https://hy-central-europe-analysis.org//evil.com/data/",
    "https://hy-central-europe-analysis.org/data/?token=abc",
    "https://hy-central-europe-analysis.org/data/%E0%A4%A",
    `${ATLAS}/data/\r\n`,
  ]) expect(atlasItemTarget(value), String(value)).toBeNull();
});

test("Atlas item targets: legitimate query and hash state is preserved as a relative href", () => {
  expect(atlasItemTarget(`${ATLAS}/en/workspaces/inflation_monetary_policy/?countries=hungary&from=2021&to=2026`)).toEqual({ pathname: "/en/workspaces/inflation_monetary_policy/", search: "?countries=hungary&from=2021&to=2026", hash: "" });
  expect(atlasItemTarget(`${ATLAS}/data/?country=poland&indicator=hicp_inflation#annual`)).toEqual({ pathname: "/data/", search: "?country=poland&indicator=hicp_inflation", hash: "#annual" });
  expect(atlasItemTarget(`${ATLAS}/countries/hungary/`)?.pathname).toBe("/countries/hungary/");
});

test("country compare: only allowlisted slugs become profile hrefs", () => {
  const allowed = ["poland", "czechia", "germany"];
  expect(countryProfileHref("poland", allowed)).toBe("/countries/poland");
  expect(allowedSlug("czechia", allowed)).toBe("czechia");
  for (const value of ["hungary", "unknown", "../admin", "..%2Fadmin", "poland/../admin", "poland/", "/poland", "\"><script>alert(1)</script>", "pol'and", "<poland>", "%70oland", "javascript:alert(1)", "", " poland", "POLAND", null, undefined, 1]) {
    expect(countryProfileHref(value, allowed), String(value)).toBeNull();
    expect(allowedSlug(value, allowed), String(value)).toBeNull();
  }
});

test("profile handoff excludes hostile country identities and allows an explicit valid pair", async ({ page }) => {
  for (const value of ["../admin", "javascript:alert(1)", "poland/../x"]) {
    await page.goto(`/countries/hungary/?compare=${encodeURIComponent(value)}`, { waitUntil: "networkidle" });
    await expect(page.locator("[data-country-profile]").getByRole("alert")).toContainText("不受支持");
    const link = page.getByRole("link", { name: "经济数据与国家比较", exact: true });
    await expect(link).toHaveAttribute("href", "/data/?country=hungary");
    const href = await link.getAttribute("href");
    expect(href).not.toContain(".."); expect(href).not.toMatch(/javascript:/i);
  }
  await page.goto("/countries/hungary/?compare=slovakia", { waitUntil: "networkidle" });
  const link = page.getByRole("link", { name: "经济数据与国家比较", exact: true });
  await expect(link).toHaveAttribute("href", "/data/?compare_countries=hungary%2Cslovakia");
  await link.click();
  const sample = page.locator("[data-national-comparison] #comparison-filters fieldset");
  await expect(sample.locator("input[type=checkbox]:checked")).toHaveCount(2);
  for (const name of ["匈牙利", "斯洛伐克"]) {
    await expect(sample.getByRole("checkbox", { name, exact: true })).toBeChecked();
  }
});

test("thematic workspace: country query text never reaches evidence link hrefs", async ({ page }) => {
  const theme = "/en/workspaces/fdi_production_networks/";
  for (const value of ["javascript:alert(1)", "hungary,javascript:alert(1)", "\"><script>alert(1)</script>", "data:text/html,x"]) {
    await page.goto(`${theme}?countries=${encodeURIComponent(value)}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("alert").filter({ hasText: "Unrecognised country selection" })).toBeVisible();
    const hrefs = await page.locator("main a[href]").evaluateAll(links => links.map(link => link.getAttribute("href") ?? ""));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) expect(href, value).not.toMatch(/javascript|script|alert|data:/i);
  }
  await page.goto(`${theme}?countries=hungary,poland`, { waitUntil: "networkidle" });
  await expect(page.getByRole("alert").filter({ hasText: "Unrecognised country selection" })).toHaveCount(0);
  const series = await page.locator("[data-theme-series]").evaluateAll(links => links.map(link => link.getAttribute("href") ?? ""));
  expect(series.length).toBeGreaterThan(0);
  for (const href of series) {
    const selected = new URL(href, "https://atlas.invalid").searchParams.get("compare_countries")?.split(",") ?? [];
    expect(selected.length).toBeGreaterThan(0);
    for (const country of selected) expect(["hungary", "poland"]).toContain(country);
  }
});
