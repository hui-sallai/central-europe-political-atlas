import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { loadAtlasModule, projectRoot } from "./load.mjs";

const { atlasModels, runAtlasModel } = loadAtlasModule("src/lib/atlasModels/index.ts");
const help = `Usage (Node 24+)
  node scripts/atlas-models/run.mjs list
  node scripts/atlas-models/run.mjs electricity-cost --country serbia --year 2024 --sector household --shock 20 [--kwh 3000] [--first-half-share 0.5]
  node scripts/atlas-models/run.mjs growth-unemployment --countries all --from 2016 --to 2025
  node scripts/atlas-models/run.mjs serbia-hicp-index --month 2026-09 --shock 2
  node scripts/atlas-models/run.mjs german-export-exposure --year 2025 --partner usa --shock=-5

Use household or non_household for --sector. Use --shock=-20 for a price cut.
Use all or comma-separated Atlas country slugs for --countries.
Results are JSON. Capture stdout to save a run; diagnostics go to stderr.`;

function numeric(value, flag, optional = false) {
  if (optional && value === undefined) return undefined;
  if (typeof value !== "string" || !value.trim() || !Number.isFinite(Number(value))) {
    throw new Error(`Expected a finite number for --${flag}.`);
  }
  return Number(value);
}

function modelParameters(id, args) {
  if (id === "electricity-cost") {
    const flags = ["country", "year", "sector", "shock", "kwh", "first-half-share"];
    const { values } = parseArgs({ args, options: stringOptions(flags) });
    return {
      country: values.country, sector: values.sector, year: numeric(values.year, "year"),
      shockPercent: numeric(values.shock, "shock"), annualKwh: numeric(values.kwh, "kwh", true),
      firstHalfShare: numeric(values["first-half-share"], "first-half-share", true),
    };
  }
  if (id === "serbia-hicp-index") {
    const { values } = parseArgs({ args, options: stringOptions(["month", "shock"]) });
    return { period: values.month, shockPercentagePoints: numeric(values.shock, "shock") };
  }
  if (id === "german-export-exposure") {
    const { values } = parseArgs({ args, options: stringOptions(["year", "partner", "shock"]) });
    return { year: numeric(values.year, "year"), partner: values.partner, shockPercent: numeric(values.shock, "shock") };
  }
  const { values } = parseArgs({ args, options: stringOptions(["countries", "from", "to"]) });
  if (!values.countries) throw new Error("Specify --countries all or a comma-separated country list.");
  const countries = values.countries === "all"
    ? loadAtlasModule("src/data/countries/countries.json").records.map(row => row.slug).sort()
    : values.countries.split(",").map(slug => slug.trim());
  return { countries, startYear: numeric(values.from, "from"), endYear: numeric(values.to, "to") };
}

function stringOptions(names) {
  return Object.fromEntries(names.map(name => [name, { type: "string" }]));
}

function execute([id, ...args]) {
  if (!id || id === "--help" || id === "-h") return help;
  if (id === "list" && args.length === 0) return atlasModels;
  if (!Object.hasOwn(atlasModels, id)) throw new Error("Unknown model. Use list to see available models.");
  const parameters = modelParameters(id, args);
  let sourceSha256;
  function observations(modelId) {
    const bytes = readFileSync(join(projectRoot, atlasModels[modelId].sourceFile));
    sourceSha256 = createHash("sha256").update(bytes).digest("hex");
    return JSON.parse(bytes).records;
  }
  const run = runAtlasModel({ id, parameters }, {
    electricity: () => observations("electricity-cost"), panel: () => observations("growth-unemployment"),
    hicp: () => observations("serbia-hicp-index"), trade: () => observations("german-export-exposure"),
  });
  return { ...run, sourceSha256 };
}

try {
  const output = execute(process.argv.slice(2));
  console.log(typeof output === "string" ? output : JSON.stringify(output, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
