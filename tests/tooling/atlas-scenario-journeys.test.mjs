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
