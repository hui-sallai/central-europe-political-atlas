"use client";

import { useEffect, useState } from "react";
import { localeNumber, type Locale } from "@/i18n/config";
import { fatsCellStatus, fatsEligibilityLabel, fatsReasonLabel } from "@/lib/fatsLabels";
import { fatsExplorerHref } from "@/lib/fatsNavigation";
import { fatsObservation, loadFatsResearch, type FatsStore } from "@/lib/fatsResearch";
import { fdiAttribution, fdiBreakdown, fdiSource, fdiStatusLabel, loadFdiStore, type FdiStore } from "@/lib/fdiResearch";
import { productSelection } from "@/lib/tradeProductContext";
import { loadTradeProducts, tradeExplorerHref, tradeReasonLabel, tradeResult, tradeSourceQuery, type TradeStore } from "@/lib/tradeProductResearch";
import { TradeProductSources } from "./TradeProductSources";

type Props = {country:string; industry:string; year:number; locale:Locale};
type LinkedStores = {fdi:FdiStore; fats:FatsStore; trade:TradeStore};

function SectorComparison({country, industry, year, locale, fats, fdi, trade}: Props & LinkedStores) {
  const en = locale === "en";
  const framework = year >= 2021 ? "ifats_ebs" : "ifats_fats";
  const fatsIndustry = framework === "ifats_ebs" && industry === "C29" ? "C29_C30" : industry;
  const controller = industry === "C29" ? "DE" : "CN_X_HK";
  const controllerName = controller === "DE" ? (en ? "Germany" : "德国") :
    (en ? "China excluding Hong Kong" : "中国（不含香港）");
  const rows = fdiBreakdown(fdi,country,"inward","activity").filter(r => r.nace_r2 === industry && r.period === String(year));
  const position = rows.length === 1 ? rows[0] : null;
  const source = fdiSource(fdi, "pos_activity");
  const cpa = industry.slice(1);
  const cpaSelection = productSelection("cpa", cpa, "exports", "value");
  const exports = tradeResult(trade, cpaSelection, country, year);
  const cpaSource = tradeSourceQuery(trade, cpaSelection, country);
  const relatedGoods = industry === "C27" ? ["8507", "850760"] : industry === "C26" ? ["8541", "8542"] : [];
  const sources = [...new Set([...(cpaSource ? [cpaSource] : []), ...exports.inputs.map(i=>i.query)])];
  return <div data-figaro-linked-sectors className="space-y-4 text-sm">
    <section>
      <h5 className="font-semibold">{en ? "Enterprise activity by ultimate control" : "按最终控制者划分的企业活动"} · FATS {fatsIndustry} · {year}</h5>
      {fatsIndustry !== industry && <p>{en ? "The published EBS industry combines motor vehicles with other transport equipment (C29_C30). FIGARO C29 covers motor vehicles, trailers and semi-trailers."
        : "EBS 将汽车制造和其他运输设备合并为 C29_C30；FIGARO C29 仅涵盖汽车、挂车及半挂车。"}</p>}
      <p>{en ? "The first column measures all foreign-controlled enterprises against the entire industry. The second measures the selected controller within foreign-controlled enterprises in that industry."
        : "第一列份额以全行业活动为分母，第二列份额以该行业全部外国控制企业活动为分母。"}</p>
      <table className="research-data-table mt-2 w-full text-left">
        <thead><tr><th scope="col">{en ? "Activity" : "企业活动"}</th><th scope="col">{en ? "Foreign-controlled (%)" : "外国控制企业份额（%）"}</th>
          <th scope="col">{controllerName} · {en ? "ultimate control (%)" : "最终控制份额（%）"}</th></tr></thead>
        <tbody>{(["employment", "value_added"] as const).map(measure=><tr key={measure}>
          <th scope="row">{measure === "employment" ? (en ? "Employment" : "就业") : (en ? "Value added" : "增加值")}</th>
          {[undefined,controller].map(ctrl=>{
            const selection = {framework, industry:fatsIndustry, measure, controller:ctrl} as const;
            const o = fatsObservation(fats, selection, country, year);
            return <td key={ctrl ?? "all"}><a className="underline" href={fatsExplorerHref(locale,{...selection,countries:[country],year})}>
              {localeNumber(o.share,locale,{maximumFractionDigits:2})}</a>
              <small className="block">{o.share === null ? fatsReasonLabel(o.reason,locale) :
                (ctrl ? fatsReasonLabel(o.reason,locale) : fatsEligibilityLabel(o.eligibility,locale))}</small>
              {[o.numerator, o.denominator].some(c=>c?.flag) && <small className="block">{fatsCellStatus(o.numerator,locale)} / {fatsCellStatus(o.denominator,locale)}</small>}
            </td>;
          })}
        </tr>)}</tbody>
      </table>
      <p className="mt-1 text-xs text-[var(--muted)]">{fats.manifest.disclosure[locale]}</p>
    </section>
    <section>
      <h5 className="font-semibold">{en ? "Worldwide inward investment position" : "全球来源的内向投资头寸"} · FDI · {industry} · {year}</h5>
      <p>{industry === "C27" ? (en ? "The admitted FDI activity extract has no separate C27 position." : "已准入的 FDI 行业数据未单列 C27 头寸。") :
        <>{localeNumber(position?.value,locale)} {en ? "million EUR" : "百万欧元"} · {fdiStatusLabel(position?.status ?? "missing",locale)}
          {position?.obs_flag && " (" + position.obs_flag + ")"}</>}</p>
      <p>{en ? "The industry breakdown covers all entities and all immediate counterparts together. It supplies no investment position for an individual partner in this industry."
        : "行业分项合计全部实体及全球直接对手方，无法据此取得该行业对单一伙伴的头寸。"}</p>
      <a className="underline" href={source.url}>Eurostat {source.table} · {source.retrieved.slice(0,10)}</a>
      <p className="mt-1 text-xs text-[var(--muted)]">{fdiAttribution(fdi,locale)}</p>
    </section>
    <section>
      <h5 className="font-semibold">{en ? "Gross merchandise exports" : "商品出口总额"} · Comext CPA 2.2 {cpa} · {year}</h5>
      <p><a className="underline" href={tradeExplorerHref(locale,cpaSelection,[country],year)}>{localeNumber(exports.value,locale)} EUR</a> · {en ? "goods only, FOB statistical value" : "仅货物，FOB 统计价值"}
        {exports.value === null && " · " + tradeReasonLabel(exports.reason,locale)}</p>
      {relatedGoods.length > 0 && <div className="mt-2"><p>{en ? "Related products by HS and import partner. Product codes and NACE industries have different coverage."
        : "按 HS 与进口伙伴查看相关商品。产品编码与 NACE 行业覆盖不同。"}</p><ul>{relatedGoods.map(code=>
          <li key={code}>HS {code} · {["CN","JP","KR"].map((p,i)=><span key={p}>{i ? " / " : ""}
            <a className="underline" href={tradeExplorerHref(locale,productSelection("hs46",code,"imports","partner_share",p),[country],year)}>{p}</a>
          </span>)}</li>)}</ul></div>}
      <TradeProductSources store={trade} queries={sources} locale={locale}/>
    </section>
  </div>;
}

export function FigaroSectorEvidence(props: Props) {
  const [stores, setStores] = useState<LinkedStores | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(()=>{
    let active = true;
    Promise.all([loadFatsResearch(), loadFdiStore(), loadTradeProducts()]).then(([fats,fdi,trade]) => {
      if (active) setStores({fats,fdi,trade});
    }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  },[attempt]);
  const en = props.locale === "en";
  if (stores) return <SectorComparison {...props} {...stores}/>;
  if (failed) return <p role="alert">{en ? "The linked research data could not be loaded." : "无法载入关联研究数据。"}{" "}
    <button className="underline" onClick={()=>{setFailed(false);setAttempt(v=>v+1);}}>{en ? "Retry" : "重试"}</button></p>;
  return <p role="status">{en ? "Loading the published comparison data…" : "正在加载已公布的对照数据…"}</p>;
}
