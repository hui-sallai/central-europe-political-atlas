"use client";

import { useState } from "react";
import { figaroIndustries, figaroValue } from "@/lib/figaroResearch";
import { localeNumber, type Locale } from "@/i18n/config";
import { FigaroDisclosure, FigaroSource, figaroHref, figaroIndustryLabel, figaroPartnerLabel, useFigaro } from "./FigaroShared";

type Reporter = { iso2: string; name: string };
type Props = { reporters: Reporter[]; referenceYear: number | null; locale: Locale };
const origins = ["DE", "EU_EX_DE", "CN", "US", "JP", "KR", "RU", "REST_ORIGINS"];

function OriginLinks({ reporters, referenceYear, locale }: Props) {
  const en = locale === "en";
  const [picked, setPicked] = useState("");
  const [industry, setIndustry] = useState("TOTAL");
  const [pickedYear, setYear] = useState<number | null>(null);
  const reporter = reporters.length === 1 ? reporters[0] : reporters.find(item => item.iso2 === picked);
  const { store, error, retry } = useFigaro(!!reporter);
  const picker = reporters.length > 1 && <label className="block">
    {en ? "Exporting economy" : "出口经济体"}
    <select className="field-control ml-2" value={reporter?.iso2 ?? ""} onChange={event => setPicked(event.target.value)}>
      <option value="">{en ? "Choose an economy" : "选择经济体"}</option>
      {reporters.map(item => <option key={item.iso2} value={item.iso2}>{item.name}</option>)}
    </select>
  </label>;
  if (!reporter) return picker;
  if (!store) return <>{picker}<p role="status">{error ? <button className="underline" onClick={retry}>
    {en ? "Reload FIGARO data" : "重新加载 FIGARO 数据"}</button> :
    (en ? "Loading FIGARO observations…" : "正在加载 FIGARO 观测数据…")}</p></>;

  const latest = store.periods[store.periods.length - 1];
  const year = pickedYear ?? referenceYear ?? latest;
  const geo = reporter.iso2;
  if (geo === "RS") return <>{picker}<p>{en
    ? "Serbia has no published value-added origin links. FIGARO reports its exposure to the EU27 as a group."
    : "塞尔维亚缺少已公布的增加值来源联系。FIGARO 提供其对欧盟27国整体的经济敞口。"}</p>
    <a className="underline" href={figaroHref(locale, { geo, series: "gvc_partner_exposure_gdp", industry: "TOTAL", counterpart: "EU27_2020", year: latest })}>
      {en ? "Explore EU27 exposure" : "查看对欧盟27国的敞口"} · {latest} {en ? "(first estimate)" : "（初步估计）"}
    </a><FigaroSource store={store} geo={geo} tables={["naio_10_fgtex"]} locale={locale}/></>;

  const options = figaroIndustries(store, "gvc_fva_origin_share", geo);
  const availableYear = store.periods.includes(year);
  return <div data-figaro-origin-network className="space-y-3">
    {picker}
    <p>{en ? "These links show where value added originated in an economy’s exports of goods and services. Each share uses that exporting industry's gross exports at basic prices as its denominator."
      : "这些联系表示一国货物与服务出口中的增加值来源。每项份额的分母都是该出口行业按基本价格计量的出口总额。"}</p>
    <div className="flex flex-wrap gap-3">
      <label className="min-w-0 flex-1">{en ? "Exporting industry" : "出口行业"}
        <select className="field-control block w-full" value={industry} onChange={event => setIndustry(event.target.value)}>
          {options.map(code => <option value={code} key={code}>{figaroIndustryLabel(store, code, locale)}</option>)}
        </select></label>
      <label>{en ? "FIGARO reference year" : "FIGARO 参照年份"}
        <select className="field-control block" value={year} onChange={event => setYear(Number(event.target.value))}>
          {!availableYear && <option value={year}>{year} · {en ? "outside FIGARO coverage" : "超出 FIGARO 年份范围"}</option>}
          {store.periods.map(period => <option key={period} value={period}>{period}{period === 2024 ? (en ? " (first estimate)" : "（初步估计）") : ""}</option>)}
        </select></label>
    </div>
    {availableYear ? <div className="overflow-x-auto"><table className="research-data-table w-full text-left text-sm">
      <caption className="text-left">{reporter.name} · {year} · {en ? "Foreign value added in gross exports (Atlas ratios)" : "国外增加值占出口总额比重（Atlas 计算）"}</caption>
      <thead><tr><th scope="col">{en ? "Origin → exporting economy" : "增加值来源 → 出口经济体"}</th><th scope="col">{en ? "Share of gross exports (%)" : "占出口总额（%）"}</th></tr></thead>
      <tbody>{origins.filter(origin => origin !== geo).map(origin => {
        const result = figaroValue(store, "gvc_fva_origin_share", geo, industry, origin, year);
        const href = figaroHref(locale, { geo, series: "gvc_fva_origin_share", industry, counterpart: origin, year });
        return <tr key={origin}><th scope="row"><a className="underline" href={href}>{figaroPartnerLabel(store, origin, locale)} → {reporter.name}</a></th>
          <td>{localeNumber(result.value, locale, { maximumFractionDigits: 2 })}</td></tr>;
      })}</tbody>
    </table></div> : <p role="status">{en ? "Choose a published FIGARO year to inspect these links." : "请选择已公布的 FIGARO 年份查看来源联系。"}</p>}
    <FigaroSource store={store} geo={geo} tables={["naio_10_fgfoem", "naio_10_fgte"]} locale={locale}/>
  </div>;
}

export function FigaroOriginNetwork(props: Props) {
  return <FigaroDisclosure id="figaro-origins" title={props.locale === "en" ? "Value-added origin links (FIGARO)" : "增加值来源联系（FIGARO）"}>
    <OriginLinks {...props}/>
  </FigaroDisclosure>;
}
