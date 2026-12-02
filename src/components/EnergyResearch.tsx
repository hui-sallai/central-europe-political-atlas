"use client";

import { useEffect, useState, type ReactNode } from "react";
import { localeNumber, localizedRoute, type Locale } from "@/i18n/config";
import {
  energyCategories, energyPeriods, energySeries, energyValue, loadEnergy, unidentifiedOrigin,
  type EnergySeries, type EnergyStatus, type EnergyStore,
} from "@/lib/energyResearch";
import { ResearchTimeSeriesChart } from "./ResearchTimeSeriesChart";

interface Props {
  geo: string;
  locale: Locale;
  view: "explorer" | "country" | "workspace";
  search?: string;
  industryPanel?: (year: number) => ReactNode;
}

export function energyHref(locale: Locale, geo: string, series: EnergySeries, category?: string, year?: number) {
  const params = new URLSearchParams({tab: "energy", geo, series});
  if (category) params.set("category", category);
  if (year !== undefined) params.set("year", String(year));
  return localizedRoute("/data/", locale) + "?" + params;
}

const categoriesZh: Record<string, string> = {
  "C0000X0350-0370": "固体化石燃料", C0220: "褐煤", P1000: "泥炭及其产品", G3000: "天然气",
  O4000XBIO: "石油及石油产品（不含生物燃料）", RA000: "可再生能源及生物燃料", RA100: "水力",
  RA300: "风力", RA420: "太阳能光伏", "R5110-5150_W6000RI": "初级固体生物燃料", R5300: "沼气",
  W6100_6220: "不可再生废弃物", N900H: "核热", H8000: "热能", BIOE: "生物能源", FE: "化石能源", E7000: "电力",
  FC_IND_IS_E: "钢铁", FC_IND_CPC_E: "化工与石化", FC_IND_NFM_E: "有色金属", FC_IND_NMM_E: "非金属矿物",
  FC_IND_TE_E: "运输设备", FC_IND_MAC_E: "机械", FC_IND_FBT_E: "食品、饮料和烟草", FC_IND_PPP_E: "造纸、纸浆和印刷",
  EI_GDP_CLV05: "链式物量 GDP（2005 年参照）", EI_GDP_CLV10: "链式物量 GDP（2010 年参照）",
  EI_GDP_CLV15: "链式物量 GDP（2015 年参照）", EI_GDP_PPS: "购买力标准 GDP",
  NSP: "未指定", AFR_OTH: "非洲其他地区", AME_OTH: "美洲其他地区", ASI_OTH: "亚洲其他地区",
  ASI_NME_OTH: "近东及中东其他地区", EUR_OTH: "欧洲其他地区", EX_SU_OTH: "原苏联其他地区",
};
const regions = new Intl.DisplayNames("zh-CN", {type: "region"});
function categoryName(store: EnergyStore, series: EnergySeries, code: string, en: boolean) {
  const spec = energySeries[series];
  if (!("dimension" in spec) || !spec.dimension) return "";
  const original = store.labels[spec.dimension][code] ?? code;
  const zh = categoriesZh[code] ?? (spec.dimension === "partner" && /^[A-Z]{2}$/.test(code)
    ? regions.of(code === "EL" ? "GR" : code) : undefined);
  const name = en ? original.replace("Final consumption - industry sector - ", "").replace(" - energy use", "") : zh ?? original;
  return unidentifiedOrigin(code) ? name + (en ? " · Origin not identified" : " · 来源国不明") : name;
}

const statusLabels: Record<EnergyStatus, [string,string]> = {
  provisional: ["暂定值 (p)", "Provisional (p)"],
  unidentified: ["无法识别", "Not identifiable"],
  missing: ["无公布值", "No published value"],
  "zero-denominator": ["分母为零", "Zero denominator"],
  available: ["", ""],
};

const descriptions: Record<string, [string,string]> = {
  nrg_ind_id: ["进口依赖度为净进口占可用能源总量的比重。天然气依赖度可能超过 100%，也可能为负。", "Import dependency is net imports divided by gross available energy. Gas dependency can exceed 100% or fall below zero."],
  nrg_ind_ren: ["按欧盟 SHARES 方法计算可再生能源在相应消费口径中的占比。电力消费口径与国内发电量口径不同。", "Eurostat uses the EU SHARES methodology for each consumption category. The electricity consumption measure has a different basis from domestic generation."],
  nrg_ind_ei: ["能源强度衡量单位 GDP 所需的能源。比较时须使用相同的 GDP 计价口径。", "Energy intensity measures energy required per unit of GDP. Comparisons require the same GDP valuation basis."],
  energy_gic_mix: ["分母为国内能源消费总量（千吨油当量）。燃料分类含重叠的总类和子类，不能相加。", "Shares use total gross inland consumption (thousand tonnes of oil equivalent). Fuel groups and subgroups overlap and cannot be added."],
  electricity_mix: ["分母为总发电量（吉瓦时）。可再生能源总类包含风力、光伏等子类，不能重复相加。", "Shares use gross electricity production (GWh). Renewables include wind and solar, so the aggregate and its components cannot be added."],
  energy_self_sufficiency: ["一次能源生产量除以国内能源消费总量，两者均以千吨油当量计。", "Primary production divided by gross inland consumption, both in thousand tonnes of oil equivalent."],
  nrg_bal_c: ["分母为全部工业的终端用能（千吨油当量），不含非能源用途。所列行业不是完整分项。", "Shares use total industrial final energy consumption (thousand tonnes of oil equivalent), excluding non-energy uses. The listed branches are a subset."],
  nrg_ti_gas: ["按申报来源计算占天然气进口总量的比重（太焦耳，高位热值）。申报方可能是贸易或中转国。灰色表示无法确定具体来源国。", "Shares use total gas imports (TJ, gross calorific value) by reported origin. A named supplier may be a trading or transit country. Grey denotes unidentified origin."],
};

function EnergyView({store, geo, locale, view, search, industryPanel}: Props & {store: EnergyStore}) {
  const en = locale === "en";
  const language = en ? 1 : 0;
  const t = (zh: string, english: string) => en ? english : zh;
  const explorer = view === "explorer";
  const [profileYear, setProfileYear] = useState(2024);
  const params = new URLSearchParams(search);
  const ids = Object.keys(energySeries) as EnergySeries[];
  const requested = params.get("series") ?? "energy_import_dependency_total";
  const series = ids.find(key => key === requested);
  const category = params.get("category") ?? (series ? energySeries[series].initial : "");
  const options = series ? energyCategories(store, geo, series) : [];
  const years = series ? energyPeriods(store, geo, series, category) : [];
  const date = explorer ? params.get("year") ?? String(years.at(-1) ?? "") : String(profileYear);
  const year = Number(date);
  const valid = series && options.includes(category) && years.some(y => String(y) === date);
  const label = (id: EnergySeries) => energySeries[id].label[language];
  const query = (id: EnergySeries) => store.queries.find(q => q.geo === geo && q.table === energySeries[id].table);
  const get = (id: EnergySeries, code = energySeries[id].initial, y = year) => energyValue(store, geo, id, code, y);
  const unitText = (u: string) => u === "KGOE_TEUR" ? t("千克油当量 / 千欧元", "kg oil equivalent / €1,000")
    : u === "KGOE_TEUR_PPS" ? t("千克油当量 / 千欧元（购买力标准）", "kg oil equivalent / €1,000 (PPS)") : u;
  function display(result: ReturnType<typeof get>) {
    const status = statusLabels[result.status][language];
    if (result.value === null) return status;
    return localeNumber(result.value, locale, {maximumFractionDigits: 3}) + (result.unit === "%" ? "%" : " " + unitText(result.unit)) + (status ? " · " + status : "");
  }
  function change(id: EnergySeries, code: string, y: number) {
    const period = energyPeriods(store, geo, id, code);
    const href = energyHref(locale, geo, id, code, period.includes(y) ? y : period.at(-1));
    history.pushState(history.state, "", href);
    dispatchEvent(new PopStateEvent("popstate"));
  }
  const unavailable = (value: string) => <option disabled value={value}>{value} · {t("不可用", "unavailable")}</option>;
  const yearInput = (periods: number[]) => <label className="min-w-0">{t("参照年份", "Reference year")}
    <select className="field-control mt-1 block w-full" value={date} onChange={e => {
      const y = Number(e.target.value);
      if (explorer && series) change(series, category, y);
      else setProfileYear(y);
    }}>
      {!periods.some(y => String(y) === date) && unavailable(date)}
      {periods.slice().reverse().map(y => <option key={y} value={y}>{y}</option>)}
    </select>
  </label>;
  const method = (id: EnergySeries) => "denominator" in energySeries[id]
    ? t("Atlas 计算比率", "Atlas ratio") : t("Eurostat 公布值", "Published by Eurostat");
  function definition(id: EnergySeries) {
    const text = (descriptions[id] ?? descriptions[energySeries[id].table])[language];
    if (id !== "gas_supplier_share") return text;
    const limits = geo === "AT" ? t("奥地利 2009–2024 年的来源全部未指定。", "Austria reports all origins as unspecified in 2009–2024.")
      : geo === "PL" ? t("波兰自 2023 年起大量使用地区汇总。", "Poland reports large regional aggregates from 2023.")
      : ["RO","SI","HR"].includes(geo) ? t("该国的边境来源记录无法确定实际生产国。", "Border reporting obscures the producing country here.") : "";
    return [text, limits, t("若俄罗斯申报量为零且来源不明的份额超过 10%，或边境申报掩盖实际来源，俄罗斯份额标为无法识别。", "A reported Russian zero is marked not identifiable when unknown origins exceed 10% or border reporting obscures the origin.")].join(" ");
  }
  function historyChart(id: EnergySeries, code: string) {
    const periods = energyPeriods(store, geo, id, code);
    if (!periods.length) return null;
    const points = store.periods.filter(y => y >= periods[0] && y <= periods.at(-1)!).map(y => {
      const cell = get(id, code, y);
      return {x:y, y:cell.value, unit:unitText(cell.unit), status:statusLabels[cell.status][language] || method(id),
        source: "Eurostat · " + energySeries[id].table, sourceUrl:query(id)?.url};
    });
    const title = [new Intl.DisplayNames(locale, {type:"region"}).of(geo), label(id), categoryName(store, id, code, en)].filter(Boolean).join(" · ");
    return <ResearchTimeSeriesChart title={title} xKind="number" xLabel={t("年份","Year")} yLabel={points[0].unit}
      interactive detailTable containerRole="group" legend={false}
      series={[{id, label:title, color: unidentifiedOrigin(code) ? "#818891" : "#246a87", points}]} />;
  }
  function breakdown(id: EnergySeries) {
    const gas = id === "gas_supplier_share";
    const rows = energyCategories(store, geo, id).map(code => ({code, result:get(id,code)}))
      .filter(({code, result}) => !gas || code === "RU" || !!result.value);
    if (gas) rows.sort((a,b) => (b.result.value ?? 0) - (a.result.value ?? 0));
    return <div className="space-y-2" data-energy-gas={gas ? "" : undefined}>
      <p>{definition(id)}</p>
      <h4 className="font-semibold">{label(id)} · {year} · {method(id)} · {energySeries[id].table}</h4>
      {gas && <p>{t("列出有申报进口量的来源及俄罗斯。","Origins with reported imports and Russia are shown.")}</p>}
      <ul className="space-y-2">{rows.map(({code, result}) => <li key={code}>
        <a className="flex flex-wrap justify-between gap-x-2 underline" href={energyHref(locale,geo,id,code,year)}>
          <span>{categoryName(store,id,code,en)}</span><span className="metric-number">{display(result)}</span>
        </a>
        {gas && result.value !== null && result.value > 0 && <div aria-hidden="true" className="mt-1 h-1.5 rounded"
          style={{width: result.value + "%", background: unidentifiedOrigin(code) ? "#818891" : "var(--accent)"}}/>}
      </li>)}</ul>
    </div>;
  }

  if (!explorer) {
    const headlines: EnergySeries[] = ["energy_import_dependency_total","energy_import_dependency_gas","energy_self_sufficiency","renewable_share_overall","renewable_share_electricity","energy_intensity"];
    const groups: EnergySeries[] = ["energy_gic_mix","electricity_mix","gas_supplier_share"];
    if (view === "workspace") {
      headlines.push("industry_gas_share","industry_electricity_share");
      groups.push("industry_energy_by_branch");
    }
    return <div className="space-y-4 text-sm" data-energy-profile>
      <div className="max-w-xs">{yearInput(energyPeriods(store, geo, "energy_import_dependency_total","TOTAL"))}</div>
      <p>{definition("energy_import_dependency_total")} {definition("renewable_share_electricity")}</p>
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">{headlines.map(id => {
        const code = energySeries[id].initial;
        const periods = energyPeriods(store, geo, id, code);
        const latest = periods.at(-1);
        if (!periods.includes(year)) return <div key={id}>
          <p>{label(id)} · {year} · {statusLabels.missing[language]}</p>
          {latest && <a className="underline" href={energyHref(locale,geo,id,code,latest)}>{periods[0]}–{latest}</a>}
        </div>;
        return <div key={id}>
          <a className="underline" href={energyHref(locale,geo,id,code,year)}>{label(id)}{id === "energy_intensity" && " · " + categoryName(store,id,code,en)}</a>
          <p className="metric-number font-semibold">{year} · {display(get(id))}</p>
          <p className="text-xs">{method(id)} · {energySeries[id].table}</p>
          {latest && latest > 2024 && year === 2024 && <a className="underline" href={energyHref(locale,geo,id,code,latest)}>{latest} · {display(get(id,code,latest))}</a>}
        </div>;
      })}</div>
      {historyChart("energy_import_dependency_total", "TOTAL")}
      {groups.map(id => <details key={id}>
        <summary className="cursor-pointer font-semibold">{label(id)} · {year}</summary>
        {breakdown(id)}
      </details>)}
      {industryPanel?.(year)}
    </div>;
  }
  const current = valid && series ? get(series,category) : null;
  const source = series && query(series);
  return <div className="space-y-4 text-sm" data-energy-explorer>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="min-w-0">{t("能源指标","Energy indicator")}
        <select value={requested} className="field-control mt-1 block w-full min-w-0" onChange={e => {
          const id = e.target.value as EnergySeries;
          change(id,energyCategories(store,geo,id).includes(category) ? category : energySeries[id].initial,year);
        }}>
          {!series && unavailable(requested)}
          {ids.map(id => <option key={id} value={id}>{label(id)}</option>)}
        </select>
      </label>
      {series && (options.length > 1 || !options.includes(category)) && <label className="min-w-0">
        {series === "gas_supplier_share" ? t("申报来源","Reported origin") : series === "energy_intensity" ? t("GDP 计价口径","GDP valuation")
          : series === "industry_energy_by_branch" ? t("工业分支","Industrial branch") : t("能源品种","Energy product")}
        <select value={category} className="field-control mt-1 block w-full min-w-0" onChange={e => change(series,e.target.value,year)}>
          {!options.includes(category) && unavailable(category)}
          {options.map(code => <option key={code} value={code}>{categoryName(store,series,code,en) || label(series)} · {code}</option>)}
        </select>
      </label>}
      {series && years.length > 0 && yearInput(years)}
    </div>
    {!valid && <p role="alert">{t("所选指标、分类或年份没有公布值，请调整选择。","No published observation for this indicator, category or year. Adjust the selection.")}</p>}
    {current && series && <>
      <p data-energy-value className="text-xl font-semibold metric-number">{year} · {display(current)}</p>
      <p>{method(series)} · {energySeries[series].table}</p>
      {series !== "gas_supplier_share" && <p>{definition(series)}</p>}
      <details>
        <summary className="cursor-pointer">{t("本年来源观测","Source observations for this year")}</summary>
        {current.inputs.map((input,index) => <p className="mt-2 break-all" key={input.id}>
          {current.calculated && (index ? t("分母","Denominator") : t("分子","Numerator"))} {input.id} · {localeNumber(input.value,locale,{maximumFractionDigits:16})} {input.unit} {input.flag}
        </p>)}
        {source && <a className="underline" href={source.url}>Eurostat · {source.table} · {t("获取日期","Retrieved")} {source.retrieved_at.slice(0,10)}</a>}
      </details>
      {series === "gas_supplier_share" && breakdown(series)}
    </>}
    {series && years.length > 0 && historyChart(series,category)}
  </div>;
}

export function EnergyResearch(props: Props) {
  const [store, setStore] = useState<EnergyStore>();
  const [failed,setFailed] = useState(false);
  const en = props.locale === "en";
  useEffect(() => {
    if (failed) return;
    let active = true;
    loadEnergy().then(value => { if (active) setStore(value); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [failed]);
  if (failed) return <p role="alert">{en ? "Energy data could not be loaded." : "能源数据加载失败。"} <button className="underline" onClick={() => setFailed(false)}>{en ? "Try again" : "重试"}</button></p>;
  return store ? <EnergyView store={store} {...props}/> : <p role="status">{en ? "Loading energy data…" : "正在加载能源数据…"}</p>;
}
