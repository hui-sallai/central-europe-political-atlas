import assert from "node:assert/strict";
import test from "node:test";
import { loadAtlasModule } from "../../scripts/atlas-models/load.mjs";

async function readEndpoint(path) {
  const { GET } = loadAtlasModule(`src/app/${path}.json/route.ts`);
  return GET().json();
}

test("event exports credit only data-traced providers and carry applicable notices", () => {
  const { eventWindowCredit } = loadAtlasModule("src/lib/atlasModels/attribution.ts");
  const rows = [
    { observation_id: "a", source: "Eurostat prc_hicp_minr" },
    { observation_id: "b", source: "BIS / contributing central bank", source_url: "https://data.bis.org/" },
    { observation_id: "c", source: "World Bank Commodity Price Data (Pink Sheet)" },
    { observation_id: "d", source: "Eurostat prc_hicp_minr" },
  ];
  const eu = eventWindowCredit(["a", "d"], rows);
  assert.deepEqual(eu.datasets, [{ source: "Eurostat prc_hicp_minr", source_url: undefined }]);
  assert.equal(eu.credits.length, 1);
  assert.match(eu.credits[0].disclaimer.en, /Eurostat/);
  const bis = eventWindowCredit(["b"], rows);
  assert.equal(bis.datasets[0].source_url, rows[1].source_url);
  assert.match(bis.credits[0].translation_notice["zh-CN"], /BIS/);
  const wb = eventWindowCredit(["c"], rows);
  assert.match(wb.credits[0].downstream_terms, /worldbank\.org/);
  assert.equal(eventWindowCredit(["a", "b"], rows).credits.length, 2);
});

test("electricity prices retain the actual semester links and both source tables", async () => {
  const { attribution, records } = await readEndpoint("atlas-model-data/electricity-cost");
  assert.match(attribution.terms_url, /^https:\/\/ec\.europa\.eu\/eurostat\/help\/copyright-notice/);
  assert.match(attribution.disclaimer.en, /Eurostat/);
  assert.match(attribution.disclaimer["zh-CN"], /Eurostat/);
  for (const row of records) {
    const table = row.source_dataset.split(" ").at(-1);
    assert.ok(attribution.datasets.includes("https://doi.org/10.2908/" + table.toUpperCase()));
    assert.ok(new URL(row.numerator_source_url).pathname.endsWith("/" + table));
    assert.ok(new URL(row.denominator_source_url).pathname.endsWith("/" + table));
  }
});

test("WDI model rows identify the two providers and carry the licence and downstream terms", async () => {
  const { attribution, records } = await readEndpoint("atlas-model-data/growth-unemployment");
  assert.match(attribution.source, /World Development Indicators/);
  assert.match(attribution.providers["SL.UEM.TOTL.ZS"], /ILOEST/);
  assert.match(attribution.providers["NY.GDP.MKTP.KD.ZG"], /OECD/);
  assert.equal(attribution.licence_url, "https://creativecommons.org/licenses/by/4.0/");
  assert.match(attribution.terms_url, /worldbank\.org\/ext\/en\/legal\/terms-conditions\/datasets/);
  assert.deepEqual(new Set(records.map(r => r.source_indicator)), new Set(Object.keys(attribution.providers)));
});

test("each registered VAR vintage credits only the tables behind that profile", async () => {
  const profiles = await readEndpoint("var-registered-inputs");
  const tableFor = new Map(loadAtlasModule("public/research-data/high_frequency_runtime.json").records
    .map(row => [row[3], row[10].split(" ").at(-1)]));
  for (const { rows, attribution } of profiles) {
    const tables = new Set(rows.map(row => tableFor.get(row[1])));
    assert.deepEqual(new Set(attribution.datasets.map(url => new URL(url).pathname.split("/").at(-3))), tables);
    assert.match(attribution.disclaimer.en, /Eurostat/);
  }
});
