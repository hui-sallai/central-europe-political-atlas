import assert from "node:assert/strict";
import test from "node:test";
import { loadAtlasModule as load } from "../../scripts/atlas-models/load.mjs";

const { calculateScenario, scenarioDefinitions, getSensitivityShockValues } = load("src/lib/scenarioFramework.ts");
const { calculateLiveScenario } = load("src/lib/liveScenario.ts");
const { modelCards, modelOutputs } = load("src/lib/modelFramework.ts");
const countries = load("src/data/countries/countries.json").records;
const gaps = {
  inflation_resurgence: "serbia", eu_funds_delay: "serbia",
  energy_price_shock: "germany", germany_demand_slowdown: "germany",
};

for (const definition of scenarioDefinitions) {
  test(`${definition.scenario_id}: exact zero identity and unchanged registered nonzero scenarios for all ten countries`, () => {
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
        assert.deepEqual(calculateLiveScenario(make(shock)), calculateScenario(make(shock)));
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
          for (const key of ["status", "baseline_score", "scenario_score", "score_change"]) assert.equal(result[key], published[key]);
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
