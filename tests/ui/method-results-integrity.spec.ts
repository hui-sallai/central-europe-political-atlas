import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import lp from "../../src/data/local-projections/lp_results.json";

test("annual panel exports only the most recently run input configuration", async ({ page }) => {
  await page.goto("/en/models/?tab=run&skill=panel_econometrics");
  const run = page.getByRole("button", { name: "Run panel model", exact: true });
  const downloadResult = page.getByRole("button", { name: "Export analysis results (JSON)", exact: true });
  await run.click();
  await expect(downloadResult).toBeVisible();
  await page.getByRole("combobox", { name: "Fixed effects", exact: true }).selectOption("country");
  await expect(downloadResult).toHaveCount(0);
  await run.click();
  const pending = page.waitForEvent("download");
  await downloadResult.click();
  const file = await (await pending).path();
  const result = JSON.parse(readFileSync(file!, "utf8"));
  expect(result.specification.fixed_effects).toBe("country");
  expect(result.coefficients.length).toBeGreaterThan(0);
});

test("country LP CSV matches the selected component, horizon and interval, and retains historical pointwise columns", async ({ page }) => {
  await page.goto("/en/models/?tab=run&skill=local_projections&country=germany");
  await page.getByRole("combobox", { name: "Shock component", exact: true }).selectOption("cbi");
  await page.getByRole("combobox", { name: "Chart horizon", exact: true }).selectOption("6");
  const frozen = lp.records.find(model => model.country === "germany" && model.outcome_id === "hicp_price_level")!;
  for (const mode of ["simultaneous", "pointwise"] as const) {
    await page.getByRole("combobox", { name: "Uncertainty type", exact: true }).selectOption(mode);
    const confidence = page.getByRole("combobox", { name: "Confidence level", exact: true });
    if (mode === "pointwise") await confidence.selectOption("90");
    else await expect(confidence).toBeDisabled();
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download current response table (CSV)", exact: true }).click();
    const file = await (await pending).path();
    const [header, ...lines] = readFileSync(file!, "utf8").trim().split("\n");
    const keys = header.split(",");
    expect(lines).toHaveLength(7);
    for (const [horizon, line] of lines.entries()) {
      const row = Object.fromEntries(line.split(",").map((value, i) => [keys[i], value]));
      const source = frozen.horizons[horizon];
      expect(row.model_id).toBe(frozen.model_id);
      expect(Number(row.horizon)).toBe(horizon);
      expect(row.component).toBe("cbi");
      expect(row.uncertainty_type).toBe(mode);
      expect(row.confidence_level).toBe(mode === "pointwise" ? "90" : "95");
      expect(Number(row.lower_95)).toBeCloseTo(source.ci95_cbi[0], 12);
      expect(Number(row.upper_95)).toBeCloseTo(source.ci95_cbi[1], 12);
      const interval = mode === "pointwise" ? source.ci90_cbi : source.simultaneous_ci95_cbi;
      expect(Number(row.displayed_lower)).toBeCloseTo(interval[0], 12);
      expect(Number(row.displayed_upper)).toBeCloseTo(interval[1], 12);
    }
  }
});
