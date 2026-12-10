import { calculateScenario } from "./scenarioFramework";
import type { ScenarioCalculationContext, ScenarioResult } from "@/types/Scenario";

/** An unchanged input reproduces the frozen baseline; intermediate rounding applies only to an actual adjustment. */
export function calculateLiveScenario(context: ScenarioCalculationContext): ScenarioResult {
  const result = calculateScenario(context);
  const input = result.adjusted_input;
  if (result.shock_value !== 0 || result.status !== "available" || result.baseline_score === null || !input) return result;
  const normalization = context.cards.find(card => card.model_id === result.model_id)?.inputs
    .find(item => item.indicator_id === input.indicator_id)?.normalization;
  const saturated = normalization && (input.baseline_value <= normalization.lower || input.baseline_value >= normalization.upper);
  return {
    ...result,
    scenario_score: result.baseline_score,
    score_change: 0,
    adjusted_input: { ...input, adjusted_value: input.baseline_value, normalized_adjusted: input.normalized_baseline },
    saturation_status: saturated ? "normalization_boundary_reached" : "not_saturated",
  };
}
