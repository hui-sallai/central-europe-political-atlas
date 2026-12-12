import {readFileSync} from "node:fs";
import {localeNumber, type Locale} from "@/i18n/config";
import {decodeEnergy, energyPeriods, energySeries, energyValue} from "@/lib/energyResearch";
import {decodeFunding, fundingHistory, fundingLabels, fundingLines} from "@/lib/fundingResearch";
import {latestAvailable} from "@/lib/freshness";
import {workspaceToolLink} from "./workspaceLinks";
import {researchCountries, researchObservations, researchProjects} from "@/lib/researchData";
import {annualPoints, type AnnualHistory} from "@/lib/annualComparison";
import annualHistory from "../../public/research-data/annual_history_runtime.json";
import type {ElectricityPrice} from "./EnergyIndustry";
import {sourceDictionaryRows} from "@/lib/sourceDictionary";
import {implementationEvidence} from "@/lib/eventImplementationEvidence";
import {
  caseChronology, caseWindows, coverageMatrix, eventMappings, fundingApplicability, fundingProgrammes,
  fundingRecords, indicatorCatalogue, investmentRecords, limitationLibrary, mappingsFor, researchCases,
  researchThemes, thematicMeta, type ThemeId, type FundingRecord,
} from "@/lib/thematicResearch";
import {ThematicWorkspace} from "./ThematicWorkspace";
import type {ThematicCaseData} from "./ThematicCase";

function electricityPrices(): ElectricityPrice[] {
  const ids = new Set(["industrial_electricity_price", "household_electricity_price"]);
  const history = annualHistory as unknown as AnnualHistory;
  return annualPoints(researchObservations.filter(o => ids.has(o.indicator)), {
    sources: history.sources,
    records: history.records.filter(row => ids.has(row[1])),
  }).filter(row => (row.unit === "欧元/kWh" || row.unit === "EUR/kWh") && row.status !== "pending" && row.value !== null)
    .map(({country_slug, indicator, year, value, source_name}) => ({country_slug, indicator, year, value, source_name}));
}

// Project only the headline values into the static page. Full stores stay behind their disclosures.
function highlights(theme: ThemeId, locale: Locale) {
  const lang = locale === "en" ? 1 : 0;
  const energy = theme === "energy_dependency_transition" ?
    decodeEnergy(JSON.parse(readFileSync("public/research-data/energy_observations.json", "utf8"))) : null;
  const funding = theme === "eu_funding_development" ?
    decodeFunding(JSON.parse(readFileSync("public/research-data/eu_funding_observations.json", "utf8"))) : null;
  return Object.fromEntries(researchCountries.map(({slug, iso2: geo}) => {
    if (energy) {
      const year = energyPeriods(energy, geo, "energy_import_dependency_total", "TOTAL").at(-1);
      const series = ["energy_import_dependency_total", "energy_import_dependency_gas", "renewable_share_overall"] as const;
      return [slug, year ? series.map(id => {
        const {value, status, unit} = energyValue(energy, geo, id, energySeries[id].initial, year);
        const flag = status === "provisional" ? (lang ? " · provisional" : " · 暂定值") : "";
        return {id, label: energySeries[id].label[lang], period: String(year),
          figure: value === null ? null : localeNumber(value, locale) + unit + flag,
          href: workspaceToolLink("/data/", locale, {tab:"energy", geo, series:id, year})};
      }) : []];
    }
    if (funding) {
      const lines = fundingLines(funding, geo);
      return [slug, lines.flatMap(line => {
        const {series, programme, fund, category} = line;
        const ipa = geo === "RS" && (series === "ipa2_serbia_indicative" || (series === "ipa2_serbia_total" && category === "TOTAL"));
        const cohesion = series === "cohesion_payment_rate" && fund === "COHESION" && programme === "2021-2027";
        const grants = series === "rrf_received_pc_allocation" && fund === "GRNT" && programme === "2021-2026";
        if (!ipa && !cohesion && !grants) return [];
        const point = fundingHistory(funding, line).at(-1);
        if (!point) return [];
        const scope = ipa ? "" : programme + " · " + (cohesion ? (lang ? "Cohesion" : "凝聚政策") : (lang ? "Grants" : "赠款")) + " · ";
        const unit = ipa ? (lang ? " million EUR" : " 百万欧元") : "%";
        const asOf = point.period.startsWith("2026") ? (lang ? " · as of acquisition" : " · 截至采集日") : "";
        return [{id: series, label: scope + fundingLabels[series][lang], period: point.period + asOf,
          figure: point.value === null ? null : localeNumber(point.value, locale, {maximumFractionDigits: 1}) + unit,
          href: workspaceToolLink("/data/", locale, {tab:"eu_funding", geo, series, programme, fund, category, period:point.period})}];
      })];
    }
    if (theme === "industrial_policy_strategic_investment") {
      const labels = {manufacturing_share_gdp: ["制造业增加值占 GDP 比重", "Manufacturing value added as a share of GDP"],
        automotive_export_share: ["汽车制造业（NACE C29）占各行业出口比重", "Exports by vehicle manufacturers (NACE C29) as a share of all industries’ exports"]};
      return [slug, Object.entries(labels).flatMap(([id, label]) => {
        const row = latestAvailable(slug, id);
        if (row?.value == null) return [];
        return [{id, label:label[lang], period:String(row.year), figure:localeNumber(row.value, locale) + row.unit,
          href:workspaceToolLink("/data/", locale, {tab:"annual", country:slug, indicator:id, from:row.year, to:row.year})}];
      })];
    }
    return [slug, []];
  }));
}

export function ThematicExplorer({themeId,locale}:{themeId:ThemeId;locale:Locale}) {
  const theme=researchThemes.find(t=>t.theme_id===themeId)!;
  const language=locale==="en"?"en":"zh";
  const publisher=(original:string)=>locale==="en" ? sourceDictionaryRows.find(s=>s.nameZh===original)?.nameEn??original : original;
  const cases:ThematicCaseData[]=researchCases.filter(c=>c.theme_ids.includes(themeId)).map(record=>{
    const investments=investmentRecords.filter(i=>record.investment_records.includes(i.record_id));
    const funding=fundingRecords.filter(f=>record.funding_records.includes(f.record_id));
    const eventIds=new Set([...record.event_ids,...investments.flatMap(i=>i.event_ids),...funding.flatMap(f=>f.event_id?[f.event_id]:[])]);
    const windows=caseWindows(record.case_id);
    const series=[...record.series,...windows.flatMap(w=>w.series)];
    return {record,windows,chronology:caseChronology(record.case_id)??{dated:[],undated:[]},investments,funding,
      events:eventMappings.filter(e=>eventIds.has(e.event_id)).map(({event_id,country,date,source_name,source_url,summary})=>({event_id,country,date,source_name,source_url,summary})),
      catalogue:indicatorCatalogue.filter(e=>series.some(s=>e.indicator_id===s.indicator_id&&e.layer===s.layer)),
      milestones:implementationEvidence.filter(m=>m.event_id===record.extends?.event_id || record.implementation_milestones?.includes(m.id) || funding.some(f=>f.implementation_milestone===m.id)),
      projects:researchProjects.filter(p=>investments.some(i=>i.project_id===p.id)).map(({id,source_name,source_url})=>({id,source_name:publisher(source_name),original_source_name:source_name,source_url})),
    };
  });
  const funding=themeId==="eu_funding_development"?fundingRecords.map(record=>{
    const source=record.source as FundingRecord["source"] & {url?:string};
    const milestone=implementationEvidence.find(m=>m.id===record.implementation_milestone);
    const event=eventMappings.find(e=>e.event_id===record.event_id);
    return {...record,sourceUrl:source.url??milestone?.url??event?.source_url,sourceTitle:milestone?.institution[language]??source.ref??(event?publisher(event.source_name):undefined),
      programmeTitle:fundingProgrammes[record.programme]?.label[language]??record.programme};
  }):[];
  const investments=investmentRecords.filter(i=>i.theme_ids.includes(themeId));
  const cited=new Set(investments.flatMap(i=>[i.project_id,...i.event_ids,...i.stages.flatMap(s=>s.evidence.implementation_milestones??[])]));
  const citations=[
    ...researchProjects.filter(p=>cited.has(p.id)&&p.source_url).map(p=>({id:p.id,publisher:publisher(p.source_name),url:p.source_url!})),
    ...eventMappings.filter(e=>cited.has(e.event_id)).map(e=>({id:e.event_id,publisher:publisher(e.source_name),url:e.source_url})),
    ...implementationEvidence.filter(m=>cited.has(m.id)&&m.url).map(m=>({id:m.id,publisher:m.institution[language],url:m.url!})),
  ];
  const mappings=mappingsFor(themeId);
  const catalogue=indicatorCatalogue.filter(c=>theme.indicators.some(i=>i.indicator_id===c.indicator_id&&i.layers.includes(c.layer))||mappings.some(m=>m.indicators.some(i=>i.indicator_id===c.indicator_id)));
  return <ThematicWorkspace locale={locale} theme={theme} cases={cases} countries={researchCountries.map(c=>({id:c.slug,name:locale==="en"?c.name:c.name_zh}))}
    prices={themeId === "energy_dependency_transition" ? electricityPrices() : []}
    highlights={highlights(themeId,locale)}
    coverage={coverageMatrix.filter(c=>c.theme_id===themeId)} mappings={mappings} catalogue={catalogue} limitations={limitationLibrary}
    investments={investments} citations={citations} funding={funding} applicability={funding.length?fundingApplicability:[]}
    programmes={Object.fromEntries(Object.entries(fundingProgrammes).map(([id,p])=>[id,p.label[language]]))}
    themeNav={researchThemes.map(t=>({id:t.theme_id,title:t.title[language]}))} stages={Object.fromEntries([...thematicMeta.funding_stages,...thematicMeta.investment_stages,...Object.entries({...thematicMeta.stage_status,...thematicMeta.evidence_status}).map(([id,label])=>({id,label}))].map(s=>[s.id,s.label[language]]))}/>;
}
