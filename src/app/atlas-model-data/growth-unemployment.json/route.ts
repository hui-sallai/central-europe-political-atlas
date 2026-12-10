import { growthCredit } from "@/lib/atlasModels/attribution";
import panel from "@/data/panel/panel_observations.json";
import type { GrowthEmploymentObservation } from "@/lib/atlasModels/growthEmployment";

export const dynamic = "force-static";

function modelFields(row: GrowthEmploymentObservation): GrowthEmploymentObservation {
  return {
    observation_id: row.observation_id,
    country: row.country,
    year: row.year,
    indicator: row.indicator,
    value: row.value,
    unit: row.unit,
    source: row.source,
    source_url: row.source_url,
    source_indicator: row.source_indicator,
    definition_version: row.definition_version,
    comparability_status: row.comparability_status,
    data_status: row.data_status,
    updated_at: row.updated_at,
  };
}

export function GET() {
  const records = panel.records.filter(row => row.source === "World Bank Data API" && (
    (row.indicator === "real_gdp_growth" && row.source_indicator === "NY.GDP.MKTP.KD.ZG")
    || (row.indicator === "unemployment_rate" && row.source_indicator === "SL.UEM.TOTL.ZS")
  )).map(modelFields);
  return Response.json({ records, attribution: growthCredit });
}
