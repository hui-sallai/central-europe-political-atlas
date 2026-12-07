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
  "serbia-hicp-index": {
    kind: "conditional_scenario",
    version: 1,
    stage: "research_prototype",
    question: {
      "zh-CN": "如果塞尔维亚某个月的同比通胀率更高，当月 HICP 指数会是多少？",
      en: "What would Serbia’s monthly HICP index be at a higher year-on-year inflation rate?",
    },
    sourceFile: "public/research-data/high_frequency_runtime.json",
  },
  "german-export-exposure": {
    kind: "conditional_scenario",
    version: 1,
    stage: "research_prototype",
    question: {
      "zh-CN": "一个目的地减少购买德国货物，德国货物出口总额会变化多少？",
      en: "How would German goods exports change if one destination bought less?",
    },
    sourceFile: "public/research-data/network_ui_pack.json",
  },
} as const;

export type AtlasModelId = keyof typeof atlasModels;

export function isAtlasModelId(value: string | null): value is AtlasModelId {
  return value !== null && Object.hasOwn(atlasModels, value);
}
