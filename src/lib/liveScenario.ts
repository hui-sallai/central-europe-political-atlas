import { calculateScenario, SCENARIO_FORMULA_VERSION } from "./scenarioFramework";
import type { ScenarioCalculationContext, ScenarioResult } from "@/types/Scenario";

/** Live runs retain the registered scope, bounds, inputs and evidence. Frozen v090 files are never recalculated here. */
export function calculateLiveScenario(context: ScenarioCalculationContext): ScenarioResult {
  const result = calculateScenario(context);
  const input = result.adjusted_input;
  if (result.status !== "available" || result.baseline_score === null || !input) return result;
  const energy = result.scenario_id === "energy_price_shock";
  if (!energy && result.shock_value !== 0) return result;

  const normalization = context.cards.find(card => card.model_id === result.model_id)?.inputs
    .find(item => item.indicator_id === input.indicator_id)?.normalization;
  if (!normalization) return result;
  const formula_version = energy ? `${SCENARIO_FORMULA_VERSION}_live_energy_v1` : result.formula_version;
  if (result.shock_value === 0) {
    const saturated = input.baseline_value <= normalization.lower || input.baseline_value >= normalization.upper;
    return {
      ...result, formula_version,
      scenario_score: result.baseline_score,
      score_change: 0,
      adjusted_input: { ...input, adjusted_value: input.baseline_value, normalized_adjusted: input.normalized_baseline },
      saturation_status: saturated ? "normalization_boundary_reached" : "not_saturated",
    };
  }

  // Electricity is recorded to four or five decimals. Normalizing a three-decimal price
  // can reverse a small increase. Match modelFramework's per-input rounding instead.
  const baseline = context.outputs.find(row => row.country_slug === result.country_slug && row.model_id === result.model_id);
  if (!baseline) return result;
  const price = input.baseline_value * (1 + input.shock_value / 100);
  const { lower, upper, invert } = normalization;
  const linear = (price - lower) / (upper - lower) * 100;
  const normalized = Math.min(100, Math.max(0, invert ? 100 - linear : linear));
  const priceContribution = Number((normalized * input.weight).toFixed(1));
  const availableWeight = baseline.inputs.reduce((sum, item) => sum + item.weight, 0);
  const total = baseline.inputs.reduce((sum, item) => sum + (
    item.indicator_id === input.indicator_id ? priceContribution : item.weighted_contribution
  ), 0);
  const score = Number((total / availableWeight).toFixed(1));
  return {
    ...result, formula_version,
    scenario_score: score,
    score_change: Number((score - result.baseline_score).toFixed(1)),
    adjusted_input: {
      ...input,
      // Suppress floating point tails in the exported price only after calculating the score.
      adjusted_value: Number(price.toPrecision(15)),
      normalized_adjusted: Number(normalized.toFixed(1)),
    },
    saturation_status: normalized === 0 || normalized === 100 ? "normalization_boundary_reached" : "not_saturated",
  };
}
