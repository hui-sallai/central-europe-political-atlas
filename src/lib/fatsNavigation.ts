import { localizedRoute, type Locale } from "@/i18n/config";
import type { FatsSelection } from "./fatsResearch";

export function fatsExplorerHref(locale: Locale, options: FatsSelection & {
  countries: readonly string[];
  year?: number;
  value?: "share" | "level";
}): string {
  const params = new URLSearchParams({
    tab: "fats",
    fats_framework: options.framework,
    fats_measure: options.measure,
    fats_industry: options.industry,
    fats_countries: options.countries.join(","),
  });
  if (options.controller) params.set("fats_controller", options.controller);
  if (options.year !== undefined) params.set("fats_year", String(options.year));
  if (options.value === "level") params.set("fats_value", options.value);
  return localizedRoute("/data/", locale) + "?" + params;
}
