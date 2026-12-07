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

export type AtlasModelId = keyof typeof atlasModels;

export function isAtlasModelId(value: string | null): value is AtlasModelId {
  return value !== null && Object.hasOwn(atlasModels, value);
}
