import type { Event } from "@/types/Event";
import type { Bi } from "./eventAnalysisLinks";
import { implementationFor } from "./eventImplementationEvidence";
import { computeEventWindow, eventWindowEligibility, type HighFrequencyPoint } from "./eventWindowEngine";
import { monthlyIndicators } from "./monthlyComparison";

const INDUSTRY = monthlyIndicators.industrial_production_index;
const ENERGY_ID = "hicp_energy_annual_rate:yoy_rate";
type PolicyIndicator = { id: string; label: Bi; context: Bi; url: string; unit: string; defaultStage: string };
type PolicyCase = { country: string; indicator: PolicyIndicator; stages: string[] };

const cases = new Map<string, PolicyCase>([
  ["cz-2023-10-16-repowereu-plan", {
    country: "czechia",
    indicator: {
      id: ENERGY_ID, defaultStage: "cz-e2-05-repowereu-prefinancing", unit: "%",
      label: { en: "Energy HICP, year-on-year change", zh: "能源 HICP 同比变动" },
      context: { en: "Eurostat measures the annual change in national household energy prices each month. Energy markets, regulated prices and other policies also affect this series.",
        zh: "欧盟统计局按月记录全国居民能源消费价格同比变动。能源市场、价格管制和其他政策也会影响这一序列。" },
      url: "https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table",
    },
    stages: ["cz-e2-01-submission", "cz-e2-03-council-adoption", "cz-e2-05-repowereu-prefinancing",
      "cz-e2-07-grid-milestone-suspended", "cz-e2-10-grid-milestone-fulfilled"],
  }],
  ["hu-2022-08-12-catl-debrecen", {
    country: "hungary",
    indicator: {
      id: "industrial_production_index", defaultStage: "hu-e21-13-permit-fourth-amendment", unit: "2021 = 100",
      label: { en: "National industrial production index", zh: "全国工业生产指数" },
      context: { en: "Eurostat's seasonally and calendar-adjusted index covers national industry (NACE B–D). Plant output, realised investment and jobs require separate project-level evidence.",
        zh: "欧盟统计局的指数涵盖全国工业（NACE B–D），经过季节和日历调整。工厂产出、实际投资和就业须以项目层面证据核实。" },
      url: `https://ec.europa.eu/eurostat/databrowser/view/${INDUSTRY.dataset}/default/table`,
    },
    stages: ["hu-e2-01-announcement", "hu-e2-05-permit-modified", "hu-e21-13-permit-fourth-amendment", "hu-e21-15-occupancy-first-phase"],
  }],
]);

export function policyIndicator(eventId: string): PolicyIndicator | null {
  return cases.get(eventId)?.indicator ?? null;
}

export function policyStages(eventId: string) {
  const policy = cases.get(eventId);
  if (!policy) return [];
  return implementationFor(eventId).filter(milestone => policy.stages.includes(milestone.id) && milestone.url
    && milestone.scope === "event_specific" && (milestone.date_precision === "month" || milestone.date_precision === "day")
    && milestone.event_date && (milestone.status === "verified" || (milestone.status === "announced" && milestone.stage === "announcement")));
}

type PolicyPoint = HighFrequencyPoint & { data_status?: string };
const industryDefinition = `${INDUSTRY.dataset}:${JSON.stringify(INDUSTRY.parameters)}`;

function eligible(point: PolicyPoint) {
  if (!Number.isFinite(point.value) || point.availability_reason || point.shared_series) return false;
  if (point.indicator === ENERGY_ID) {
    return point.unit === "%" && point.value_semantics === "yoy_rate" && point.transformation === "yoy_rate"
      && point.applicability_scope === "country" && point.definition_version === "prc_hicp_minr:NRG:RCH_A"
      && (!point.derivation_status || point.derivation_status === "valid")
      && (!point.temporal_alignment_status || point.temporal_alignment_status === "aligned");
  }
  return point.indicator === "industrial_production_index" && point.data_status === "official"
    && point.unit === INDUSTRY.unit && point.seasonal_adjustment === INDUSTRY.adjustment
    && point.value_semantics === INDUSTRY.semantics && point.transformation === "level" && point.definition_version === industryDefinition;
}

function observations(series: PolicyPoint[], country: string, indicator: string) {
  const result = new Map<string, PolicyPoint>();
  for (const point of series) {
    if (point.country !== country || point.indicator !== indicator || !eligible(point)) continue;
    // The existing macro workbench appends a chart-country suffix to each source observation ID.
    // These HICP observations are country-specific in the source already.
    const suffix = `:${country}`;
    const sourceId = indicator === ENERGY_ID && point.observation_id.endsWith(suffix)
      ? point.observation_id.slice(0, -suffix.length) : point.observation_id;
    result.set(point.period, { ...point, observation_id: sourceId });
  }
  return result;
}

const validMonths = (n: number) => Number.isInteger(n) && n >= 1 && n <= 24;

/** Documentary dates anchor descriptive periods. Never replace the registered event date or the published case window. */
export function policyWindow(event: Event, stageId: string, series: PolicyPoint[], comparatorCountry: string | null, preMonths: number, postMonths: number) {
  const policy = cases.get(event.event_id);
  const milestone = policyStages(event.event_id).find(stage => stage.id === stageId);
  if (!policy || event.country_slug !== policy.country || !milestone?.event_date || !eventWindowEligibility(event).eligible
    || !validMonths(preMonths) || !validMonths(postMonths) || comparatorCountry === event.country_slug) return null;

  const anchor = { ...event, date: milestone.event_date, title: milestone.document_ref };
  const main = observations(series, event.country_slug, policy.indicator.id);
  const other = comparatorCountry ? observations(series, comparatorCountry, policy.indicator.id) : null;
  const options = { preMonths, postMonths };
  const reference = computeEventWindow(anchor, [...main.values()].filter(point => !other || other.has(point.period)), options);
  const comparator = other && comparatorCountry
    ? computeEventWindow({ ...anchor, country_slug: comparatorCountry }, [...other.values()].filter(point => main.has(point.period)), options)
    : null;
  const rows = reference.points.map(point => {
    const left = main.get(point.period), right = other?.get(point.period);
    return { period: point.period, offset: point.relative_month, reference: left?.value ?? null, referenceId: left?.observation_id ?? null,
      comparator: right?.value ?? null, comparatorId: right?.observation_id ?? null };
  });
  const spansPolishUnitChange = policy.indicator.id === "industrial_production_index" && comparatorCountry === "poland"
    && rows[0].period < "2021-01" && rows[rows.length - 1].period >= "2021-01";
  const limitation: Bi | null = spansPolishUnitChange ? {
    en: "Poland changed its industrial statistical unit in 2021 from a legal-unit approximation to a kind-of-activity unit. The selected window spans that transition.",
    zh: "波兰在 2021 年将工业统计单位从法人单位近似口径改为活动种类单位。所选窗口跨越这一口径变化。",
  } : null;
  return { milestone, reference, comparator, rows, limitation, comparable: reference.gate !== "insufficient_data" };
}
