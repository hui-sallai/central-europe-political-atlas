import { runElectricity, type ElectricityInput, type ElectricityObservation } from "./electricity";
import { runGrowthEmployment, type GrowthEmploymentInput, type GrowthEmploymentObservation } from "./growthEmployment";

import {
  runSerbiaHicp, runGermanExportExposure, type HicpRows, type SerbiaHicpInput,
  type GermanTradeGroup, type GermanExportInput,
} from "./scenarioAlternatives";
import { atlasModels } from "./catalog";

export { atlasModels };

export type AtlasModelRequest =
  | { id: "electricity-cost"; parameters: ElectricityInput }
  | { id: "growth-unemployment"; parameters: GrowthEmploymentInput }
  | { id: "serbia-hicp-index"; parameters: SerbiaHicpInput }
  | { id: "german-export-exposure"; parameters: GermanExportInput };

interface ObservationSources {
  electricity(): readonly ElectricityObservation[];
  panel(): readonly GrowthEmploymentObservation[];
  hicp?(): HicpRows;
  trade?(): readonly GermanTradeGroup[];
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
    case "serbia-hicp-index": {
      if (!sources.hicp) throw new Error("Missing monthly HICP observations.");
      const { period, shockPercentagePoints } = request.parameters;
      return {
        id, model: atlasModels[id], parameters: request.parameters,
        result: runSerbiaHicp(sources.hicp(), period, shockPercentagePoints),
      };
    }
    case "german-export-exposure": {
      if (!sources.trade) throw new Error("Missing trade observations.");
      const { year, partner, shockPercent } = request.parameters;
      return {
        id, model: atlasModels[id], parameters: request.parameters,
        result: runGermanExportExposure(sources.trade(), year, partner, shockPercent),
      };
    }
    default:
      throw new Error("Unknown Atlas model.");
  }
}
