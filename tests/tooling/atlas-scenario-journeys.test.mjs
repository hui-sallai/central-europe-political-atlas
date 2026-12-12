import assert from "node:assert/strict";
import test from "node:test";
import { loadAtlasModule as load } from "../../scripts/atlas-models/load.mjs";

const { calculateScenario, scenarioDefinitions, getSensitivityShockValues } = load("src/lib/scenarioFramework.ts");
const { calculateLiveScenario } = load("src/lib/liveScenario.ts");
const { modelCards, modelOutputs, normalizeModelInput, eligibleModelYears, calculateModelOutputForYear } = load("src/lib/modelFramework.ts");
const countries = load("src/data/countries/countries.json").records;
const gaps = {
  inflation_resurgence: "serbia", eu_funds_delay: "serbia",
  energy_price_shock: "germany", germany_demand_slowdown: "germany",
};

for (const definition of scenarioDefinitions) {
  test(`${definition.scenario_id}: exact zero identity and registered or precision-corrected live sensitivity for all ten countries`, () => {
    assert.equal(countries.length, 10);
    for (const country of countries) {
      const make = shockValue => ({definition, countrySlug:country.slug, shockValue, cards:modelCards, outputs:modelOutputs});
      const zero = calculateLiveScenario(make(0));
      if (country.slug === gaps[definition.scenario_id]) {
        assert.deepEqual(zero, calculateScenario(make(0)));
        assert.equal(zero.scenario_score, null);
      } else {
        assert.equal(zero.status, "available");
        assert.equal(zero.score_change, 0);
        assert.equal(zero.scenario_score, zero.baseline_score);
        assert.equal(zero.adjusted_input.adjusted_value, zero.adjusted_input.baseline_value);
        assert.equal(zero.adjusted_input.normalized_adjusted, zero.adjusted_input.normalized_baseline);
      }
      for (const shock of getSensitivityShockValues(definition)) {
        const registered = calculateScenario(make(shock));
        const live = calculateLiveScenario(make(shock));
        if (definition.scenario_id === "energy_price_shock" && registered.status === "available") {
          assert.deepEqual(live, {
            ...registered, formula_version: "scenario_transmission_v090_live_energy_v1",
            scenario_score: live.scenario_score, score_change: live.score_change,
            adjusted_input: { ...registered.adjusted_input, adjusted_value: live.adjusted_input.adjusted_value,
              normalized_adjusted: live.adjusted_input.normalized_adjusted },
          });
        } else assert.deepEqual(live, registered);
      }
    }
  });
}

test("every supported slider position and both clamped endpoints use the registered units and baseline", () => {
  const defaults = load("public/research-data/scenario_results.json").records;
  const counts = { available: 0, unavailable: 0, clamped: 0, saturated: 0, repeated: 0 };
  for (const definition of scenarioDefinitions) {
    for (const { slug: countrySlug } of countries) {
      const run = shockValue => calculateLiveScenario({ definition, countrySlug, shockValue, cards: modelCards, outputs: modelOutputs });
      const published = defaults.find(row => row.country_slug === countrySlug && row.scenario_id === definition.scenario_id);
      let previous = null;
      for (let shock = definition.shock_min; shock <= definition.shock_max; shock += definition.shock_step) {
        const result = run(shock);
        counts[result.status]++;
        assert.equal(result.shock_boundary_status, "within_range");
        assert.equal(result.shock_value, shock);
        if (shock === definition.default_shock_value) {
          const frozen = calculateScenario({ definition, countrySlug, shockValue: shock, cards: modelCards, outputs: modelOutputs });
          for (const key of ["status", "baseline_score", "scenario_score", "score_change"]) assert.equal(frozen[key], published[key]);
          const liveScore = definition.scenario_id === "energy_price_shock"
            ? ({ romania: 33.7, austria: 38.6, croatia: 18.7 }[countrySlug] ?? published.scenario_score)
            : published.scenario_score;
          assert.equal(result.status, published.status);
          assert.equal(result.baseline_score, published.baseline_score);
          assert.equal(result.scenario_score, liveScore);
        }
        if (result.status === "unavailable") {
          assert.equal(countrySlug, gaps[definition.scenario_id]);
          assert.equal(result.scenario_score, null);
          assert.equal(result.score_change, null);
          continue;
        }
        const adjusted = result.adjusted_input;
        const baseline = result.baseline_input_values.find(i => i.indicator_id === definition.adjusted_indicator_id);
        assert.equal(adjusted.baseline_value, baseline.value);
        assert.equal(adjusted.unit, baseline.unit);
        assert.equal(result.score_change, Number((result.scenario_score - result.baseline_score).toFixed(1)));
        if (shock !== 0) assert.ok(result.score_change > 0);
        if (result.saturation_status === "normalization_boundary_reached") {
          const { lower, upper } = modelCards.find(c => c.model_id === result.model_id).inputs
            .find(i => i.indicator_id === definition.adjusted_indicator_id).normalization;
          assert.ok(adjusted.adjusted_value <= lower || adjusted.adjusted_value >= upper);
          counts.saturated++;
        }
        if (previous && result.scenario_score === previous.scenario_score) {
          assert.equal(previous.saturation_status, "normalization_boundary_reached");
          assert.equal(result.saturation_status, "normalization_boundary_reached");
          counts.repeated++;
        }
        previous = result;
      }
      for (const [outside, endpoint, status] of [
        [definition.shock_min - definition.shock_step, definition.shock_min, "clamped_to_min"],
        [definition.shock_max + definition.shock_step, definition.shock_max, "clamped_to_max"],
      ]) {
        const bounded = run(outside), exact = run(endpoint);
        assert.equal(bounded.requested_shock_value, outside);
        assert.equal(bounded.shock_value, endpoint);
        assert.equal(bounded.shock_boundary_status, status);
        assert.equal(bounded.scenario_score, exact.scenario_score);
        assert.equal(bounded.score_change, exact.score_change);
        assert.deepEqual(bounded.adjusted_input, exact.adjusted_input);
        counts.clamped++;
      }
    }
  }
  assert.deepEqual(counts, { available: 504, unavailable: 56, clamped: 80, saturated: 16, repeated: 11 });
});


test("live power prices retain the full input, baseline contribution rounding and monotonicity at every eligible year", () => {
  const definition = scenarioDefinitions.find(row => row.scenario_id === "energy_price_shock");
  const card = modelCards.find(row => row.model_id === definition.reference_model_id);
  const price = card.inputs.find(row => row.indicator_id === definition.adjusted_indicator_id);
  const covered = new Set();
  for (const country of countries) {
    for (const year of eligibleModelYears(country.slug, card.inputs)) {
      const baseline = calculateModelOutputForYear(country, card, year);
      const input = baseline.inputs.find(row => row.indicator_id === price.indicator_id);
      let previous = baseline.score;
      for (const shockValue of [0, 0.00001, 0.01, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50]) {
        const run = calculateLiveScenario({ definition, countrySlug:country.slug, shockValue, cards:[card], outputs:[baseline] });
        if (baseline.score === null || !input) {
          assert.equal(run.status, "unavailable");
          assert.equal(run.adjusted_input, null);
          continue;
        }
        covered.add(country.slug);
        const adjusted = input.raw_value * (1 + shockValue / 100);
        const normalized = normalizeModelInput(adjusted, price);
        const contributions = baseline.inputs.map(i => i === input
          ? Number((normalized * price.weight).toFixed(1)) : i.weighted_contribution);
        const totalWeight = baseline.inputs.reduce((sum, i) => sum + i.weight, 0);
        const expected = Number((contributions.reduce((sum, value) => sum + value, 0) / totalWeight).toFixed(1));
        assert.equal(run.scenario_score, expected);
        assert.equal(run.adjusted_input.normalized_adjusted, Number(normalized.toFixed(1)));
        assert.ok(Math.abs(run.adjusted_input.adjusted_value - adjusted) < 1e-14);
        assert.ok(run.adjusted_input.adjusted_value >= input.raw_value);
        assert.ok(run.scenario_score >= previous);
        previous = run.scenario_score;
      }
    }
  }
  assert.equal(covered.size, 9);
});
