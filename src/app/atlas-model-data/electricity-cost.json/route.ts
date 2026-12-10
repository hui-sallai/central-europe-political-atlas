import { electricityCredit } from "@/lib/atlasModels/attribution";
import electricity from "@/data/observations/observations.json";
import type { ElectricityObservation } from "@/lib/atlasModels/electricity";

export const dynamic = "force-static";

type StoredPrice = Omit<ElectricityObservation, "calculation_year"> & { calculation_year?: number | null };

function modelFields(row: StoredPrice): ElectricityObservation {
  return {
    id: row.id,
    country: row.country,
    country_slug: row.country_slug,
    year: row.year,
    indicator: row.indicator,
    value: row.value,
    unit: row.unit,
    source: row.source,
    source_dataset: row.source_dataset,
    status: row.status,
    applicability_status: row.applicability_status,
    comparability_status: row.comparability_status,
    review_required: row.review_required,
    calculation_year: row.calculation_year ?? undefined,
    calculation_formula: row.calculation_formula,
    numerator: row.numerator,
    denominator: row.denominator,
    numerator_source_url: row.numerator_source_url,
    denominator_source_url: row.denominator_source_url,
  };
}

export function GET() {
  const records = electricity.records.filter(row => row.source === "eurostat" && (
    (row.indicator === "household_electricity_price" && row.source_dataset === "Eurostat nrg_pc_204")
    || (row.indicator === "industrial_electricity_price" && row.source_dataset === "Eurostat nrg_pc_205")
  )).map(modelFields);
  return Response.json({ records, attribution: electricityCredit(["nrg_pc_204", "nrg_pc_205"]) });
}
