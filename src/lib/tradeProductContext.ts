import { fatsObservation, type FatsFramework, type FatsStore } from "./fatsResearch";
import { fdiBreakdown, type FdiStore } from "./fdiResearch";
import { tradeResult, type TradeSelection, type TradeStore } from "./tradeProductResearch";

export const bridgeProducts = ["20", "21", "26", "27", "272", "28", "29", "291", "293", "30"] as const;
export type BridgeProduct = (typeof bridgeProducts)[number];

export function productSelection(classification: TradeSelection["classification"], product: string,
  flow: TradeSelection["flow"], metric: TradeSelection["metric"], partner = "WORLD"): TradeSelection {
  return { classification, product, flow, partner, metric };
}

// Match published sector definitions without manufacturing an FDI counterpart where no code was admitted.
export function tradeSectorBridge(trade: TradeStore, fats: FatsStore, fdi: FdiStore, country: string, year: number, product: BridgeProduct) {
  const division = product.slice(0, 2);
  const framework: FatsFramework = year >= 2021 ? "ifats_ebs" : "ifats_fats";
  const combinedTransport = framework === "ifats_ebs" && (division === "29" || division === "30");
  const nace = combinedTransport ? "C29_C30" : "C" + division;
  const activityCode = nace === "C27" || nace === "C30" ? null : nace;
  const activityRows = activityCode ? fdiBreakdown(fdi, country, "inward", "activity").filter(row =>
    row.period === String(year) && row.nace_r2 === activityCode) : [];
  const selection = { framework, industry: nace };
  return {
    cpa: product, nace, activityCode,
    activity: activityRows.length === 1 ? activityRows[0] : null,
    broaderActivity: combinedTransport || product.length > 2,
    employment: fatsObservation(fats, { ...selection, measure: "employment" }, country, year),
    valueAdded: fatsObservation(fats, { ...selection, measure: "value_added" }, country, year),
    exports: tradeResult(trade, productSelection("cpa", product, "exports", "product_share"), country, year),
    imports: tradeResult(trade, productSelection("cpa", product, "imports", "product_share"), country, year),
  };
}

// The two systems use different codes for the same selected economy. Aggregates have no country substitution.
export function comextControllerPartner(controller: string): string {
  const codes: Record<string, string> = { CN_X_HK: "CN", UK: "GB", RS: "XS" };
  return codes[controller] ?? controller;
}
