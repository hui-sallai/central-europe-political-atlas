"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { WORKSPACE_MODELS_APPROVED, type AtlasModelId } from "@/lib/atlasModels/catalog";
import type { ElectricityObservation } from "@/lib/atlasModels/electricity";
import type { GrowthEmploymentObservation } from "@/lib/atlasModels/growthEmployment";
import type { GermanTradeGroup, HicpRows } from "@/lib/atlasModels/scenarioAlternatives";
import { GermanExportForm, SerbiaHicpForm } from "./ScenarioAlternativeForms";
import type { Country } from "@/types/Country";
import { AtlasElectricityForm } from "./AtlasElectricityForm";
import { AtlasGrowthForm } from "./AtlasGrowthForm";

type ModelData =
  | { id: "electricity-cost"; records: ElectricityObservation[] }
  | { id: "growth-unemployment"; records: GrowthEmploymentObservation[] }
  | { id: "serbia-hicp-index"; records: HicpRows }
  | { id: "german-export-exposure"; records: GermanTradeGroup[] };

const sourceFiles = {
  "serbia-hicp-index": { path: "/research-data/high_frequency_runtime.json", schema: "high-frequency-runtime-v1.31" },
  "german-export-exposure": { path: "/research-data/network_ui_pack.json", schema: "trade-network-ui-pack-v1.3" },
} as const;

export function AtlasModelWorkbench({ id, countries, initialCountry }: {
  id: AtlasModelId; countries: Country[]; initialCountry?: string;
}) {
  const en = useLocale() === "en";
  const [data, setData] = useState<ModelData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!WORKSPACE_MODELS_APPROVED) return;
    const request = new AbortController();
    async function load() {
      const source = id === "serbia-hicp-index" || id === "german-export-exposure" ? sourceFiles[id] : null;
      const path = source?.path ?? `/atlas-model-data/${id}.json`;
      const response = await fetch((process.env.NEXT_PUBLIC_BASE_PATH ?? "") + path, { signal: request.signal });
      if (!response.ok) throw new Error("Model input unavailable");
      const payload = await response.json();
      if (source && payload.schema_version !== source.schema) throw new Error("Unsupported input definition");
      if (!Array.isArray(payload.records) || !payload.records.length) throw new Error("Missing model input");
      if (!request.signal.aborted) setData({ id, records: payload.records });
    }
    void load().catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, [id, attempt]);

  if (!WORKSPACE_MODELS_APPROVED) return <p role="status">{en ? "This research specification is awaiting approval." : "此研究规格正在等待准入批准。"}</p>;
  if (failed) return <p className="mt-6 text-sm" role="alert">
    {en ? "Could not load the data. " : "数据未能加载。"}
    <button type="button" className="underline" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>
      {en ? "Retry" : "重试"}
    </button>
  </p>;
  if (!data || data.id !== id) return <p role="status" className="mt-6 text-sm">{en ? "Loading data…" : "正在加载数据…"}</p>;
  switch (data.id) {
    case "serbia-hicp-index": return <SerbiaHicpForm records={data.records}/>;
    case "german-export-exposure": return <GermanExportForm records={data.records}/>;
    case "electricity-cost": return <AtlasElectricityForm countries={countries} records={data.records} initialCountry={initialCountry}/>;
    case "growth-unemployment": return <AtlasGrowthForm countries={countries} records={data.records}/>;
  }
}
