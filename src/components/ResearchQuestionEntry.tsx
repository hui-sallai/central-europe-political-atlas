"use client";

import Link from "next/link";
import { useState } from "react";
import { localizedRoute } from "@/i18n/config";
import { useLocale } from "@/i18n/LocaleProvider";
import { atlasModels, modelQuestionParams, type AtlasModelId } from "@/lib/atlasModels/catalog";
import { germanExportQuestion } from "@/lib/germanExportPresentation";
import { useScenarioParameters } from "./useScenarioParameters";

type Surface = "research" | "analysis" | "scenarios";

export function ResearchQuestionEntry({ surface }: { surface: Surface }) {
  const locale = useLocale();
  const en = locale === "en";
  const t = (zh: string, english: string) => en ? english : zh;
  const [selected, setSelected] = useState("");
  const { query } = useScenarioParameters();
  const skill = surface === "analysis" ? query.get("skill") : null;
  const scenario = surface === "scenarios" ? query.get("scenario") ?? query.get("preset") ?? query.get("model_scenario") : null;
  const market = skill === "german-export-exposure" ? query.get("partner") ?? "usa" : "usa";

  // Carry only parameters with the same meaning on both sides of a handoff.
  function modelHref(id: AtlasModelId, fields: Record<string, string>) {
    if (skill === id) {
      const current = modelQuestionParams(query);
      current.set("tab", "run");
      return "/models/?" + current;
    }
    const params = new URLSearchParams({ tab: "run", skill: id, ...fields });
    const country = query.get("country");
    if (id === "electricity-cost" && country) params.set("country", country);
    const industrialBill = id === "electricity-cost" && scenario === "energy_price_shock";
    if (industrialBill) params.set("sector", "non_household");
    const sameShock = industrialBill || (id === "serbia-hicp-index" && country === "serbia" && scenario === "inflation_resurgence") ||
      (id === "german-export-exposure" && country === "germany" && scenario === "germany_demand_slowdown");
    const shock = query.get("shock") ?? query.get("model_shock");
    if (sameShock && shock !== null) params.set("shock", shock);
    return "/models/?" + params;
  }

  const choices = [
    { id: "growth", question: atlasModels["growth-unemployment"].question[locale],
      method: t("国家和年份固定效应回归", "Country and year fixed-effects regression"),
      inputs: t("国家样本、起止年份", "Countries and start/end years"),
      action: t("选择样本并估计", "Choose a sample and estimate"), href: modelHref("growth-unemployment", {}) },
    { id: "electricity", question: atlasModels["electricity-cost"].question[locale],
      method: t("按消费档的含税电价与用电量计算支出", "Spending from tax-inclusive tariff-band prices and consumption"),
      inputs: t("国家、年份、用户类型、电价涨跌幅、用电量及其半年分布", "Country, year, customer type, price change, usage and seasonal split"),
      action: t("打开电价计算", "Open electricity calculation"), href: modelHref("electricity-cost", {run:"1"}) },
    { id: "exports", question: germanExportQuestion(market, locale),
      method: t("按目的地出口额计算德国货物总出口的变化", "Change in total German goods exports from sales to one destination"),
      inputs: t("出口年份、外国市场及该市场购买额的降幅", "Export year, foreign market and decline in its purchases"),
      action: t("打开出口情景", "Open export scenario"), href: modelHref("german-export-exposure", {country:"germany", partner:market, run:"1"}) },
    { id: "prices", question: atlasModels["serbia-hicp-index"].question[locale],
      method: t("从上年同月 HICP 指数和假设同比率换算当月指数", "Monthly HICP index implied by last year’s index and an assumed annual inflation rate"),
      inputs: t("月份、同比增幅（百分点）", "Month and increase in the annual rate (percentage points)"),
      action: t("打开物价情景", "Open price scenario"), href: modelHref("serbia-hicp-index", {country:"serbia", run:"1"}) },
    { id: "industry", question: t("工业电价上涨时，产业依赖指数会变多少？", "How would higher industrial electricity prices change the industrial dependency score?"),
      method: t("按既有指数权重重算分数（0–100）", "Recalculate the 0–100 index using its existing weights"),
      inputs: t("国家、工业电价涨幅；基线取模型已核实年份", "Country and industrial price increase; baseline years follow the verified inputs"),
      action: t("打开指数情景", "Open score scenario"),
      href: scenario === "energy_price_shock" ? "/scenarios/?" + query : "/scenarios/?" + new URLSearchParams({
        scenario: "energy_price_shock", country: query.get("country") ?? "poland", run: "1",
      }) },
    { id: "aid", question: t("查看入盟前援助分配额", "View pre-accession aid allocations"),
      method: t("查阅塞尔维亚 IPA II 指示性分配记录", "Published indicative IPA II allocations for Serbia"),
      inputs: t("分配年份；金额为计划分配", "Allocation year; amounts refer to planned funding"),
      action: t("查看分配记录", "View allocation records"), href: "/data/?tab=eu_funding&geo=RS&series=ipa2_serbia_indicative" },
    { id: "elections", question: t("两届德国联邦选举之间，各党的第二票得票率怎样变化？", "How did parties’ second-vote shares change between two German federal elections?"),
      method: t("按官方政党序列比较已公布得票率（百分点）", "Difference in published shares within verified party series (percentage points)"),
      inputs: t("基准届次、比较届次", "Reference and comparison elections"),
      action: t("比较两届选举", "Compare two elections"), href: "/politics/?election=el-de-bt-2002-09-22&compare=el-de-bt-2025-02-23&comparison_mode=verified#politics-compare-title" },
  ];
  const choice = choices.find(item => item.id === selected);
  const section = choice?.href.startsWith("/models/") ? "#analysis-controls" : choice?.href.startsWith("/scenarios/") ? "#scenario-controls" : "";
  const title = t("按研究问题选择", "Choose a research question");
  const controls = <div className="mt-3 max-w-3xl">
    <label className="block">
      <span className="sr-only">{title}</span>
      <select className="field-control max-w-full" value={selected} onChange={event => setSelected(event.target.value)}>
        <option value="">{t("选择一个具体问题", "Select a question")}</option>
        {choices.map(item => <option value={item.id} key={item.id}>{item.question}</option>)}
      </select>
    </label>
    {choice && <div className="mt-3" aria-live="polite">
      <dl className="space-y-1 text-sm">
        <div><dt className="inline font-semibold">{t("方法", "Method")} · </dt><dd className="inline">{choice.method}</dd></div>
        <div><dt className="inline font-semibold">{t("可选参数", "Parameters")} · </dt><dd className="inline">{choice.inputs}</dd></div>
      </dl>
      <Link prefetch={false} href={localizedRoute(choice.href + section, locale)} className="mt-3 inline-block rounded cta-dark px-4 py-2 font-semibold">{choice.action}</Link>
    </div>}
  </div>;
  return surface === "research" ? <section data-question-entry className="mt-6" aria-labelledby="research-question-heading">
    <h2 id="research-question-heading" className="text-xl font-semibold">{title}</h2>{controls}
  </section> : <details data-question-entry className="mt-4"><summary className="w-fit cursor-pointer font-semibold text-[var(--accent)]">{title}</summary>{controls}</details>;
}
