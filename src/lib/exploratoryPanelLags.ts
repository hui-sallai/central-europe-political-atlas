import { analyzeExploratoryPanel, type ExploratoryAnalysis, type ExploratoryPanelRow } from "./exploratoryPanel";
import type { PanelSpecification } from "@/types/PanelAnalysis";

export type PanelLag = 0 | 1 | 2;
export type PanelLags = Partial<Record<string, PanelLag>>;

type Comparisons = { current: ExploratoryAnalysis; lagged: ExploratoryAnalysis };

function rejectedSelection(): Comparisons {
  const analysis: ExploratoryAnalysis = {
    result: null, reason: "selection",
    sample: { expected: 0, included: 0, byCountry: [], missingByVariable: {} },
  };
  return { current: analysis, lagged: analysis };
}

/** Compare X(t) with X(t−k) on the same outcome country-years from the bounded annual projection. */
export function comparePanelLags(
  rows: ExploratoryPanelRow[], spec: PanelSpecification, lags: PanelLags, enabled: boolean,
): Comparisons {
  if (Object.entries(lags).some(([id, k]) =>
    !spec.explanatory_variables.includes(id) || (k !== 0 && k !== 1 && k !== 2))) return rejectedSelection();

  const maxLag = Math.max(0, ...spec.explanatory_variables.map(id => lags[id] ?? 0));
  if (maxLag === 0) {
    const current = analyzeExploratoryPanel(rows, spec, enabled);
    return { current, lagged: current };
  }

  const byCountry = new Map<string, Map<number, ExploratoryPanelRow>>();
  for (const row of rows) {
    if (!spec.countries.includes(row.country) || row.year < spec.start_year - maxLag || row.year > spec.end_year) continue;
    const history = byCountry.get(row.country) ?? new Map<number, ExploratoryPanelRow>();
    if (history.has(row.year)) return rejectedSelection();
    history.set(row.year, row);
    byCountry.set(row.country, history);
  }

  const currentRows: ExploratoryPanelRow[] = [];
  const laggedRows: ExploratoryPanelRow[] = [];
  for (const [country, history] of byCountry) {
    for (const [year, row] of history) {
      if (year < spec.start_year) continue;
      const current: ExploratoryPanelRow = { country, year, values: { [spec.outcome]: row.values[spec.outcome] } };
      const lagged: ExploratoryPanelRow = { country, year, values: { ...current.values } };

      for (const id of spec.explanatory_variables) {
        const lag = lags[id] ?? 0;
        // A missing intervening cell, including an excluded source-break year, interrupts the series.
        let connected = true;
        for (let offset = 0; offset <= lag; offset++) {
          if (!Number.isFinite(history.get(year - offset)?.values[id])) {
            connected = false;
            break;
          }
        }
        current.values[id] = connected ? row.values[id] : null;
        lagged.values[id] = connected ? history.get(year - lag)!.values[id] : null;
      }
      currentRows.push(current);
      laggedRows.push(lagged);
    }
  }
  const current = analyzeExploratoryPanel(currentRows, spec, enabled);
  return { current, lagged: enabled ? analyzeExploratoryPanel(laggedRows, spec, true) : current };
}
