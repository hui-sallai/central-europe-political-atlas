"use client";

import dynamic from "next/dynamic";
import { researchMethodName } from "@/content/researchMethods";
import { useState } from "react";
import { localizedRoute, type Locale } from "@/i18n/config";
import { getCountry } from "@/lib/data";
import type { Country } from "@/types/Country";
import { FigaroDisclosure as ResearchDisclosure } from "./FigaroShared";
import type { ElectricityPrice } from "./EnergyIndustry";
import attribution from "../../public/research-data/energy_funding_attribution.json";

const Energy = dynamic(() => import("./EnergyResearch").then(m => m.EnergyResearch));
const Funding = dynamic(() => import("./FundingResearch").then(m => m.FundingResearch));
const EnergyIndustry = dynamic(() => import("./EnergyIndustry").then(m => m.EnergyIndustry));

type Group = "energy" | "eu_funding";
type Place = { id: string; name: string };
type Props = {
  group: Group;
  locale: Locale;
  countries: Place[];
  view: "workspace" | "country" | "case" | "explorer";
  prices?: ElectricityPrice[];
  search?: string;
};

function Sources({group, geo, locale}: {group: Group; geo: string; locale: Locale}) {
  const en = locale === "en";
  const extracts = attribution.extracts.filter(row => {
    if (row.store !== group + "_observations.json") return false;
    if (row.extract.endsWith(":" + geo)) return true;
    if (group === "energy") return false;
    const serbianProgramme = row.extract === "cohesion:njgb-mwca" || row.extract === "commission:ipa2-isp-serbia";
    return geo === "RS" ? serbianProgramme : row.extract.startsWith("cohesion:") && !serbianProgramme;
  });
  return <div className="space-y-2 break-words text-sm" data-energy-funding-source>
    <p>{attribution.disclosure[locale]}</p>
    <details>
      <summary className="cursor-pointer">{en ? "Source queries and dates" : "来源查询与日期"}</summary>
      <ul>{extracts.map(row => <li className="my-2" key={row.extract}>
        <a className="underline" href={row.url}>{row.extract}</a>
        {row.dataset_updated_at && <> · {en ? "Updated" : "来源更新"} {row.dataset_updated_at.slice(0,10)}</>}
        {" · "}{en ? "Accessed" : "访问日期"} {row.retrieved_at.slice(0,10)}
      </li>)}</ul>
      <a className="underline" href="/research-data/energy_funding_attribution.json">{en ? "Source register and terms (JSON)" : "来源登记与使用条款（JSON）"}</a>
    </details>
  </div>;
}

function Selection({group, locale, countries, view, prices, search}: Props) {
  const en = locale === "en";
  const options = countries.map(c => ({...c, geo: getCountry(c.id)!.iso2}));
  const [chosen, setChosen] = useState("");
  const requested = new URLSearchParams(search).get("geo");
  const country = view === "explorer" ? options.find(c => c.geo === requested) :
    options.find(c => c.geo === chosen) ?? (options.length === 1 ? options[0] : undefined);
  const aidQuestion = view === "explorer" && group === "eu_funding" && country?.geo === "RS" &&
    new URLSearchParams(search).get("question") === "aid" &&
    (new URLSearchParams(search).get("series") ?? "ipa2_serbia_indicative") === "ipa2_serbia_indicative";
  function change(geo: string) {
    if (view !== "explorer") { setChosen(geo); return; }
    const url = new URL(location.href);
    if (group === "eu_funding" && country && (geo === "RS") !== (country.geo === "RS")) {
      for (const key of ["series","programme","fund","category","period"]) url.searchParams.delete(key);
    }
    url.searchParams.set("geo",geo);
    history.pushState(history.state,"",url);
    dispatchEvent(new PopStateEvent("popstate"));
  }
  const workspace = group === "energy" ? "energy_dependency_transition" : "eu_funding_development";
  return <div className="min-w-0 space-y-4" data-research-group={group}>
    {!aidQuestion && (options.length > 1 ? <label className="block max-w-sm text-sm">
      {en ? "Reporting country" : "报告国"}
      <select className="field-control mt-1 block w-full" value={country?.geo ?? ""} onChange={e => change(e.currentTarget.value)}>
        <option value="" disabled>{en ? "Choose a country" : "选择国家"}</option>
        {options.map(c => <option key={c.geo} value={c.geo}>{c.name}</option>)}
      </select>
    </label> : <p className="font-semibold">{country?.name}</p>)}
    {requested && !country && <p role="alert">{en ? "Unknown reporting country" : "无法识别报告国"} · {requested}</p>}
    {country && <>
      {group === "energy" && view !== "case" ?
        <Energy key={country.geo} locale={locale} geo={country.geo} view={view} search={search}
          industryPanel={view === "workspace" ? year => <EnergyIndustry country={country.id} geo={country.geo}
            year={year} locale={locale} prices={prices ?? []}/> : undefined}/> :
        <Funding key={country.geo} locale={locale} geo={country.geo} view={view}/>}
      {(view === "explorer" || view === "country") && <a className="inline-block underline"
        href={localizedRoute("/workspaces/" + workspace + "/",locale) + "?country=" + country.id + "#" + group + "-workspace"}>
        {group === "energy" ? (en ? "Industrial energy use and prices" : "工业用能与价格") :
          (en ? "Funding stages and documented cases" : "资金阶段与政策案例")}
      </a>}
      {!aidQuestion && <Sources group={group} geo={country.geo} locale={locale}/>}
    </>}
  </div>;
}

export function EnergyFundingExplorer({countries,group,locale,search}: Pick<Props,"group"|"locale"|"search"> & {countries:Country[]}) {
  const en = locale === "en";
  const title = group === "energy" ? (en ? "Energy (Eurostat)" : "能源（欧盟统计局）") :
    researchMethodName("/data/?tab=eu_funding", locale);
  return <section className="mt-6 space-y-4" aria-label={title}>
    <h2 className="text-2xl font-semibold">{title}</h2>
    <Selection group={group} locale={locale} view="explorer" search={search}
      countries={countries.map(c => ({id:c.slug, name:en ? c.name : c.name_zh}))}/>
  </section>;
}

export function EnergyFundingContext(props: Props) {
  const en = props.locale === "en";
  const title = props.view === "case" ? (en ? "National receipts and cohesion stages for this case" : "案例所在国的收款与凝聚政策资金阶段") :
    props.group === "energy" ? (en ? "Energy dependency, generation and suppliers" : "能源依赖、发电结构与供应国") :
    (en ? "EU funding by stage and programme" : "分阶段、分计划查看欧盟资金");
  return <ResearchDisclosure id={props.group + "-" + props.view} title={title}>
    {props.view === "case" && <p className="text-sm">{en ?
      "National statistics provide context. They cannot identify payments to an individual project or establish its outcomes." :
      "全国统计提供背景，无法据此识别单个项目的收款或判定项目成效。"}</p>}
    <Selection {...props}/>
  </ResearchDisclosure>;
}
