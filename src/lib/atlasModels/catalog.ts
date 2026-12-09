import decision from "../../../docs/research-unified-workspace/approval.json";

// The production checkpoint also checks the exact implementation hashes.
export const WORKSPACE_MODELS_APPROVED = decision.status === "owner_approved"
  && decision.scope === "unified_workspace_models_v1";

export const atlasModels = {
  "electricity-cost": {
    kind: "conditional_scenario",
    version: 1,
    stage: "research_prototype",
    question: {
      "zh-CN": "电价调整后，单位电价或固定用量的全年电费会变化多少？",
      en: "How would a price change affect the unit price or annual bill at fixed electricity use?",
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

// Comparison and analysis share the Models route. Keep only the active
// question's own inputs when moving between those two views.
const questionInputs: Record<AtlasModelId, string[]> = {
  "electricity-cost": ["country", "year", "sector", "shock", "annual_use", "first_half_share", "run"],
  "growth-unemployment": ["country", "growth_from", "growth_to", "growth_countries", "run"],
  "serbia-hicp-index": ["country", "period", "shock", "run"],
  "german-export-exposure": ["country", "year", "partner", "shock", "run"],
};

export function modelQuestionParams(query: URLSearchParams) {
  const skill = query.get("skill");
  const params = new URLSearchParams();
  if (isAtlasModelId(skill)) {
    params.set("skill", skill);
    for (const key of ["question", ...questionInputs[skill]]) {
      const value = query.get(key);
      if (value !== null) params.set(key, value);
    }
  }
  return params;
}
