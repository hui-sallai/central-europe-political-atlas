import { runElectricity, type ElectricityInput, type ElectricityObservation } from "./electricity";
import { runGrowthEmployment, type GrowthEmploymentInput, type GrowthEmploymentObservation } from "./growthEmployment";

import { atlasModels } from "./catalog";

export { atlasModels };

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
