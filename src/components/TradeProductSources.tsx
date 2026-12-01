import type { Locale } from "@/i18n/config";
import { tradeSource, type TradeStore } from "@/lib/tradeProductResearch";

export function TradeProductSources({ store, queries, locale }: {
  store: TradeStore; queries: readonly string[]; locale: Locale;
}) {
  const en = locale === "en";
  const extracts = [...new Set(queries)].sort().map(query => ({ query, source: tradeSource(store, query) }));
  return <details className="mt-3 min-w-0 text-sm" data-comext-sources>
    <summary className="cursor-pointer font-semibold">{en ? "Eurostat sources, dates and definitions" : "欧盟统计局来源、日期与定义"}</summary>
    <p className="mt-2">{store.attribution.disclosure[locale]}</p>
    <ul className="mt-2 space-y-2">{extracts.map(({ query, source }) =>
      <li className="break-words" key={query}><a className="underline" href={source.datasetUrl}>Eurostat {source.dataset}</a>
        {" · "}<a className="underline" href={source.url}>{query}</a>
        {" · "}{en ? "Retrieved" : "提取时间"} {source.retrieved}
        {" · "}{en ? "Source updated" : "来源更新"} {source.updated}</li>)}</ul>
    <a className="mt-2 inline-block underline" href="/research-data/trade_product_attribution.json">{en ? "Full attribution and extract register (JSON)" : "完整署名及提取记录（JSON）"}</a>
  </details>;
}
