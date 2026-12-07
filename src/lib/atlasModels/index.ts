import { runElectricity, type ElectricityInput, type ElectricityObservation } from "./electricity";
import { runGrowthEmployment, type GrowthEmploymentInput, type GrowthEmploymentObservation } from "./growthEmployment";

/** This entry point also works with preloaded records in a future workbench. */
export const atlasModels = {
  "electricity-cost": {
    kind: "conditional_scenario",
    version: 1,
    stage: "research_prototype",
    question: {
      "zh-CN": "用电量相同时，电价调整会让一年电费变化多少？",
      en: "How would a retail price change affect annual spending at the same electricity use?",
    },
    sourceFile: "src/data/observations/observations.json",
  },
  "growth-unemployment": {
    kind: "historical_association",
    version: 1,
    stage: "research_prototype",
    question: {
      "zh-CN": "经济增长较快的年份，失业率通常怎样变化？",
      en: "How did unemployment change in years with faster economic growth?",
    },
    sourceFile: "src/data/panel/panel_observations.json",
  },
} as const;

export type AtlasModelRequest =
  | { id: "electricity-cost"; parameters: ElectricityInput }
  | { id: "growth-unemployment"; parameters: GrowthEmploymentInput };

interface ObservationSources {
  electricity(): readonly ElectricityObservation[];
  panel(): readonly GrowthEmploymentObservation[];
}

export function runAtlasModel(request: AtlasModelRequest, sources: ObservationSources) {
  const id = request.id;
  switch (id) {
    case "electricity-cost":
      return {
        id, model: atlasModels[id], parameters: request.parameters,
        result: runElectricity(sources.electricity(), request.parameters),
      };
    case "growth-unemployment":
      return {
        id, model: atlasModels[id], parameters: request.parameters,
        result: runGrowthEmployment(sources.panel(), request.parameters),
      };
    default:
      throw new Error("Unknown Atlas model.");
  }
}
