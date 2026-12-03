import approval from "../../docs/research-extended-panel/approval.json";

type BilingualText = { en: string; zh: string };
export interface AnnualVariable {
  id: string;
  label: BilingualText;
  unit: string;
  definition: BilingualText;
  source: string;
  url: string;
}
export interface AnnualSeries extends AnnualVariable {
  observations: { country: string; year: number; value: number; flag?: string }[];
}
export interface AnnualExploration {
  variables: AnnualVariable[];
  disclosures: { variables: string[]; text: BilingualText; url: string }[];
  rows: { country: string; year: number; values: Record<string, number | null>; flags: Record<string, string> }[];
  presets: Record<"production" | "energy", { outcome: string; predictors: string[]; from: number; to: number }>;
}

// Owner decision for this specific exploratory projection and coefficient display.
export const EXPLORATORY_PANEL_APPROVED = approval.status === "owner_approved";

export async function loadAnnualExploration(): Promise<AnnualExploration> {
  const response = await fetch((process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/exploratory-annual-panel.json");
  if (!response.ok) throw new Error("Annual research sample unavailable");
  return response.json();
}
