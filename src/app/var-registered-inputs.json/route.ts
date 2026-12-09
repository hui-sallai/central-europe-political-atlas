import { varCredit } from "@/lib/atlasModels/attribution";
import registry from "@/data/macro/var_model_registry.json";

export const dynamic = "force-static";

// Preserve the raw vintage used by each registered fit, including lagged
// observations before the first transformed month. Later revisions belong
// to the separate, user-defined specifications.
export function GET() {
  const profiles = registry.records.map(({ result }) => {
    const rows = new Map<string, [string, string, string, number | null]>();
    for (const {indicator, points} of result.input_series) {
      for (const point of points) {
        point.source_observation_ids.forEach((id, i) => {
          rows.set(id, [id, indicator, id.slice(-7), point.raw_values[i]]);
        });
      }
    }
    const windowEnd = [result.sample.end_period, ...result.sample.dropped_periods].sort().at(-1);
    return {country: result.country, id: result.profile_id, windowEnd, rows: Array.from(rows.values()), attribution: varCredit(result.input_series)};
  });
  return Response.json(profiles);
}
