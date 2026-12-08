"use client";

import { localizedRoute } from "@/i18n/config";
import { useLocale } from "@/i18n/LocaleProvider";
import { atlasModels, modelQuestionParams } from "@/lib/atlasModels/catalog";
import { panelGate } from "@/lib/panelData";
import { germanExportQuestion } from "@/lib/germanExportPresentation";
import { useScenarioParameters } from "./useScenarioParameters";

const modelFor = {
  growth: "growth-unemployment", electricity: "electricity-cost",
  exports: "german-export-exposure", prices: "serbia-hicp-index",
} as const;
type Question = keyof typeof modelFor | "industry" | "aid" | "elections";
type Surface = "research" | "analysis" | "scenarios";

function questionHref(id: Question, surface: Surface, query: URLSearchParams) {
  const skill = surface === "analysis" ? query.get("skill") : null;
  const preset = surface === "scenarios" ? query.get("scenario") ?? query.get("preset") ?? query.get("model_scenario") : null;
  const comparing = surface === "analysis" && query.get("tab") === "compare";
  const selected = comparing ? query.get("compare_countries") : query.get("countries");
  const country = query.get("country") ?? (selected && !selected.includes(",") ? selected : null);
  const energyPreset = preset === "energy_price_shock";
  const industrialBill = skill === "electricity-cost" && query.get("sector") === "non_household";
  const shock = query.get("shock") ?? query.get("model_shock");
  let path: string;
  let params: URLSearchParams;
  if (id === "aid") {
    path = "/data/";
    params = new URLSearchParams({tab:"eu_funding", geo:"RS", series:"ipa2_serbia_indicative"});
  } else if (id === "elections") {
    path = "/politics/";
    params = new URLSearchParams({election:"el-de-bt-2002-09-22", compare:"el-de-bt-2025-02-23", comparison_mode:"verified"});
  } else if (id === "industry") {
    path = "/scenarios/";
    params = new URLSearchParams({scenario:"energy_price_shock", country:country ?? "poland", run:"1"});
    // An industrial price rise has the same units on both sides. A household
    // tariff or a purchase decline belongs to a different question.
    if (shock !== null && (energyPreset || (industrialBill && shock.trim() && Number(shock) >= 0 && Number(shock) <= 50))) params.set("shock", shock);
  } else {
    path = "/models/";
    params = skill === modelFor[id] ? modelQuestionParams(query) : new URLSearchParams();
    params.set("tab", "run");
    params.set("skill", modelFor[id]);
    params.set("run", "1");
    if (id === "electricity" || id === "growth") {
      if (country) params.set("country", country);
    }
    if (id === "growth" && skill !== modelFor.growth) {
      if (selected && new Set(selected.split(",")).size >= panelGate.minimum_countries) {
        params.set("growth_countries", selected);
      }
      for (const end of ["from", "to"]) {
        const period = comparing && query.get("compare_frequency") === "annual"
          ? query.get("compare_" + end) : surface === "research" ? query.get(end) : null;
        if (period && /^\d{4}$/.test(period)) params.set("growth_" + end, period);
      }
    }
    if (id === "electricity" && energyPreset) {
      params.set("sector", "non_household");
      if (shock !== null) params.set("shock", shock);
    }
    if (id === "exports") params.set("country", "germany");
    if (id === "prices") params.set("country", "serbia");
  }
  params.set("question", id);
  return path + "?" + params + "#" + id + "-question";
}

export function ResearchQuestionEntry({ surface }: { surface: Surface }) {
  const locale = useLocale();
  const en = locale === "en";
  const { query, ready } = useScenarioParameters();
  const market = query.get("skill") === modelFor.exports ? query.get("partner") ?? "usa" : "usa";
  const choices: Record<Question, string> = {
    growth: atlasModels[modelFor.growth].question[locale],
    electricity: atlasModels[modelFor.electricity].question[locale],
    exports: germanExportQuestion(market, locale),
    prices: atlasModels[modelFor.prices].question[locale],
    industry: en ? "How would higher industrial electricity prices change the industrial dependency score?" : "工业电价上涨时，产业依赖指数会变多少？",
    aid: en ? "View pre-accession aid allocations" : "查看入盟前援助分配额",
    elections: en ? "How did parties’ second-vote shares change between two German federal elections?" : "两届德国联邦选举之间，各党的第二票得票率怎样变化？",
  };
  const question = query.get("question");
  const selected = query.get("tab") !== "compare" && question && Object.hasOwn(choices, question) ? question : "";
  return <label data-question-entry className="mt-4 block min-w-0 max-w-3xl text-sm font-semibold">
    {en ? "Open a research question" : "按具体问题进入"}
    <select className="field-control mt-1 block min-w-0 max-w-full text-base font-normal" value={selected} disabled={!ready} onChange={event => {
      const id = event.currentTarget.value;
      if (Object.hasOwn(choices, id)) {
        // These static workbenches restore their controls from the URL on mount.
        // A document navigation also ends the previous tab's URL normalization.
        const href = questionHref(id as Question, surface, new URLSearchParams(window.location.search));
        window.location.assign((process.env.NEXT_PUBLIC_BASE_PATH ?? "") + localizedRoute(href, locale));
      }
    }}>
      <option value="" disabled>{en ? "Select a question…" : "选择一个问题…"}</option>
      {Object.entries(choices).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
    </select>
  </label>;
}
