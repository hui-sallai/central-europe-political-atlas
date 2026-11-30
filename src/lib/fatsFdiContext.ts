import type { FdiRow, FdiStore } from "./fdiResearch";

// Each counterpart basis has its own world denominator in the SAME partner extract.
export function inwardPartnerShares(store: FdiStore, country: string, year: number, economy: string) {
  const selected = store.records.filter(row => row.query_id === "pos_partner" && row.country_slug === country &&
    row.period === String(year) && row.entity === "TOTAL" && row.unit === "MIO_EUR" && row.nace_r2 === "FDI" &&
    store.code_semantics.stk_flow[row.stk_flow ?? ""]?.side === "net_inward" &&
    store.code_semantics.fdi_item[row.fdi_item ?? ""]?.instrument === "total" &&
    store.code_semantics.fdi_item[row.fdi_item ?? ""]?.direction === "inward");
  function figure(basis: "immediate" | "ultimate") {
    const rows = selected.filter(row => store.code_semantics.counterp[row.counterp ?? ""] === basis);
    const cell = (partner: string) => {
      const matches = rows.filter(row => row.partner === partner);
      return matches.length === 1 ? matches[0] : undefined;
    };
    const numerator = cell(economy), denominator = cell("WRL_REST");
    const published = (r?: FdiRow) => r && ["official","provisional","official_flagged"].includes(r.status) &&
      !/[cn]/i.test(r.obs_flag ?? "") && Number.isFinite(r.value) ? r.value : null;
    const n = published(numerator), d = published(denominator);
    return { numerator, denominator, share: n !== null && d !== null && d > 0 ? 100 * n / d : null };
  }
  return { immediate: figure("immediate"), ultimate: figure("ultimate") };
}
