"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { FatsStore } from "@/lib/fatsResearch";
import type { FdiStore } from "@/lib/fdiResearch";

const Content = dynamic(() => import("./TradeProductContextBody").then(module => module.TradeProductContextBody));
export interface TradeContextProps {
  kind: "country" | "network" | "industry" | "exposure" | "investment";
  countries: { id: string; name: string }[];
  locale: Locale;
  fixedYear?: number | null;
  flow?: "imports" | "exports";
  period?: { from: number; to: number };
  bridge?: { fats: FatsStore; fdi: FdiStore; controller: string };
}
const headings = {
  country: ["Merchandise trade structure", "商品贸易结构"],
  network: ["Product trade by partner (Comext, EUR)", "分产品和伙伴的商品贸易（Comext，欧元）"],
  industry: ["Industrial products in merchandise trade", "商品贸易中的工业产品"],
  exposure: ["Merchandise trade by product and end use", "按产品与最终用途观察商品贸易"],
  investment: ["Products traded alongside investment and enterprise activity", "同年商品贸易、投资与企业活动"],
};
const anchors = { country: "trade-structure", network: "trade-product-network", industry: "industrial-product-trade",
  exposure: "product-trade-exposure", investment: "capital-control-trade" };

export function TradeProductContext(props: TradeContextProps) {
  const { kind, locale, countries } = props;
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("");
  const ref = useRef<HTMLDetailsElement>(null);
  const en = locale === "en";
  const country = countries.length === 1 ? countries[0].id : countries.find(c => c.id === choice)?.id;
  useEffect(() => {
    const restore = () => {
      if (location.hash === "#" + anchors[kind] && ref.current) ref.current.open = true;
    };
    restore();
    window.addEventListener("hashchange", restore);
    return () => window.removeEventListener("hashchange", restore);
  }, [kind]);
  return <details ref={ref} id={anchors[kind]} data-product-trade-context={kind}
    className="editorial-panel mt-5 min-w-0 scroll-mt-28 p-4" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-lg font-semibold">{headings[kind][en ? 0 : 1]}</summary>
    {open && <div className="mt-4 min-w-0 space-y-3">
      {countries.length > 1 && <label className="block">{en ? "Product-trade reporter" : "产品贸易报告国"}
        <select className="field-control ml-2" value={country ?? ""} onChange={event => setChoice(event.target.value)}>
          <option value="">{en ? "Choose a reporting country" : "选择报告国"}</option>
          {countries.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}
        </select></label>}
      {!countries.length && <p role="status">{en ? "Choose a reporting country in the workspace." : "请在工作区选择报告国。"}</p>}
      {country && <Content {...props} key={country} country={country}/>}
    </div>}
  </details>;
}
