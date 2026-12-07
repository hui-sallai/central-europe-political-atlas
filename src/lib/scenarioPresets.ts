import { scenarioDefinitions } from "@/lib/scenarioFramework";
import type { ScenarioPreset } from "@/types/AnalysisSkill";

export const scenarioPresets: ScenarioPreset[] = scenarioDefinitions.map((definition) => ({
  scenario_id: definition.scenario_id,
  target_skill: definition.reference_model_id,
  predefined_parameters: {
    shock: definition.default_shock_value,
    unit: definition.shock_unit,
    minimum: definition.shock_min,
    maximum: definition.shock_max,
  },
  explanation: definition.description,
}));
