"use client";

import { admittedCountrySlugs } from "@/lib/politicalAdmission";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { localizedRoute, type Locale } from "@/i18n/config";
import { homeMapMessages } from "@/i18n/homeMapMessages";
import type { HomeMapCountry } from "@/lib/homeMapCountries.server";
import { RegistryDate } from "./ElectionDirectoryDetails";

type Position = [number, number];
type Polygon = Position[][];
type MultiPolygon = Polygon[];
type MapFeature = {
  properties: { countrySlug: string };
  geometry: { type: "Polygon" | "MultiPolygon"; coordinates: Polygon | MultiPolygon };
};

const width = 900;
const height = 580;
const padding = 24;
const neutralCountryFill = "var(--map-country)";

function polygons(feature: MapFeature): MultiPolygon {
  return feature.geometry.type === "Polygon" ? [feature.geometry.coordinates as Polygon] : feature.geometry.coordinates as MultiPolygon;
}

function positions(feature: MapFeature) {
  return polygons(feature).flatMap((polygon) => polygon.flat());
}

function projector(features: MapFeature[]) {
  const points = features.flatMap(positions);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const minLon = Math.min(...xs);
  const maxLon = Math.max(...xs);
  const minLat = Math.min(...ys);
  const maxLat = Math.max(...ys);
  const lonScale = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const xSpan = (maxLon - minLon) * lonScale || 1;
  const ySpan = maxLat - minLat || 1;
  const scale = Math.min((width - padding * 2) / xSpan, (height - padding * 2) / ySpan);
  const offsetX = (width - xSpan * scale) / 2;
  const offsetY = (height - ySpan * scale) / 2;
  return ([lon, lat]: Position): Position => [offsetX + (lon - minLon) * lonScale * scale, offsetY + (maxLat - lat) * scale];
}

function pathFor(feature: MapFeature, project: (position: Position) => Position) {
  return polygons(feature).map((polygon) => polygon.map((ring) => `${ring.map((point, index) => {
    const [x, y] = project(point);
    return `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ")} Z`).join(" ")).join(" ");
}

// Place each label within the extent of the largest mainland polygon.
function labelPosition(feature: MapFeature, project: (point: Position) => Position): Position {
  const rings = polygons(feature).map(polygon => polygon[0].map(project));
  const extents = rings.map(ring => {
    const xs = ring.map(([x]) => x), ys = ring.map(([,y]) => y);
    return {left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys)};
  });
  const area = (box: typeof extents[number]) => (box.right-box.left)*(box.bottom-box.top);
  const main = extents.reduce((a,b) => area(a)>area(b) ? a : b);
  return [(main.left+main.right)/2, (main.top+main.bottom)/2];
}

export function HomeResearchMap({ countries, locale = "zh-CN" }: { countries: HomeMapCountry[]; locale?: Locale }) {
  const en = locale === "en";
  const m = homeMapMessages[locale];
  const [features, setFeatures] = useState<MapFeature[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [selectedSlug, setSelectedSlug] = useState("poland");
  const selected = countries.find((country) => country.slug === selectedSlug) ?? countries[0];
  const sources = [...new Set(selected.indicators.map(row => row.source).filter(Boolean))]
    .map(source => source === "eurostat" ? (en ? "Eurostat" : "欧盟统计局") : source);

  const [unavailableCountry, setUnavailableCountry] = useState(false);
  useEffect(() => {
    function restoreCountry() {
      const requested = new URLSearchParams(location.search).get("country");
      const known = countries.find(country => country.slug === requested);
      setSelectedSlug(known?.slug ?? "poland");
      setUnavailableCountry(requested !== null && !known);
    }
    restoreCountry();
    window.addEventListener("popstate", restoreCountry);
    return () => window.removeEventListener("popstate", restoreCountry);
  }, [countries]);

  function selectCountry(slug: string) {
    const url = new URL(location.href);
    url.searchParams.set("country", slug);
    window.history.replaceState(window.history.state, "", url);
    setSelectedSlug(slug);
    setUnavailableCountry(false);
  }

  useEffect(() => {
    const controller = new AbortController();
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    fetch(`${basePath}/geo/home-countries-simplified.geojson`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json();
      })
      .then((collection) => {
        setFeatures((collection.features as MapFeature[]).filter((feature) => feature.geometry && feature.properties.countrySlug));
        setLoadState("ready");
      })
      .catch((error) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setLoadState("error");
      });
    return () => controller.abort();
  }, []);

  const paths = useMemo(() => {
    if (!features.length) return [];
    const project = projector(features);
    const slugs = [...new Set(features.map(f=>f.properties.countrySlug))];
    return slugs.map(slug=>{
      const regions = features.filter(f=>f.properties.countrySlug===slug);
      const centers = regions.map(f=>labelPosition(f,project));
      const mean = centers.reduce(([x,y],[cx,cy])=>[x+cx/centers.length,y+cy/centers.length] as Position,[0,0] as Position);
      const distance = ([x,y]:Position)=>Math.hypot(x-mean[0],y-mean[1]);
      const label = centers.reduce((a,b)=>distance(a)<distance(b)?a:b);
      return {key:slug,slug,label,d:regions.map(f=>pathFor(f,project)).join(" ")};
    });
  }, [features]);

  return (
    <section className="home-map-section" aria-labelledby="home-map-title">
      <div className="home-map-heading">
        <div><h2 id="home-map-title" className="text-2xl font-semibold">{en ? "Countries" : "国家"}</h2></div>
        <a className="home-map-selection" href="#selected-country">
          {en ? selected.nameEn : selected.nameZh} <span aria-hidden="true">↓</span>
        </a>
      </div>
      <div className="home-map-grid">
        <div className="home-map-canvas">
          {loadState === "loading" ? <div className="home-map-message">{m.loading}</div> : null}
          {loadState === "error" ? <div className="home-map-message">{m.error}</div> : null}
          {loadState === "ready" ? (
            <svg viewBox={`0 0 ${width} ${height}`} role="group" aria-label={m.map}>
              {paths.map((item) => {
                const active = item.slug === selectedSlug;
                const country = countries.find((candidate) => candidate.slug === item.slug);
                const fill = active ? "var(--accent)" : neutralCountryFill;
                return <path key={item.key} d={item.d} fill={fill} stroke="var(--map-border)" strokeWidth="1.4" className={`home-country-shape${active ? " is-selected" : ""}`} role="button" aria-pressed={active} tabIndex={0} aria-label={`${m.select}${en ? country?.nameEn ?? item.slug : country?.nameZh ?? item.slug}`} onClick={() => selectCountry(item.slug)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectCountry(item.slug); } }}><title>{en ? country?.nameEn ?? item.slug : country?.nameZh ?? item.slug}</title></path>;
              })}
              <g aria-hidden="true" pointerEvents="none" textAnchor="middle" dominantBaseline="middle" fontSize="16" fontWeight="700">
                {paths.map(item => <text key={item.key} x={item.label[0]} y={item.label[1]} fill="var(--ink)" stroke="var(--surface)" strokeWidth="3" paintOrder="stroke">{countries.find(c=>c.slug===item.slug)?.iso2}</text>)}
              </g>
            </svg>
          ) : null}
          <div className="home-country-selector" style={{position:"static",marginTop:"0.75rem"}} aria-label={m.shortcuts}>
            {countries.map((country) => <button key={country.slug} title={en ? country.nameEn : country.nameZh} type="button" aria-pressed={country.slug === selectedSlug} onClick={() => selectCountry(country.slug)}>{country.iso2}</button>)}
          </div>
          <p className="mt-2 text-[11px] leading-5 text-[var(--muted)]" data-source-attribution="geoboundaries">{m.boundaryAttribution} <a className="underline" href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/geo/BOUNDARY-LICENSES.txt`}>{m.boundaryLicences}</a></p>
        </div>
        <aside id="selected-country" tabIndex={-1} className="home-country-panel">
          <p className="editorial-kicker">{en?"Selected country":"所选国家"}</p>
          {unavailableCountry && <p role="status">{en ? "The linked country is outside the map coverage. Showing Poland; choose a country on the map." : "链接中的国家超出地图覆盖范围，当前显示波兰。可在地图中选择其他国家。"}</p>}
          <h3 aria-live="polite">{en ? selected.nameEn : selected.nameZh}</h3>
          {!en && <p className="home-country-en">{selected.nameEn}</p>}
          {selected.capital && <p>{en?selected.capital.split(" / ").at(-1):selected.capital.split(" / ")[0]} · {selected.currency}</p>}
          <dl className="mt-4 grid grid-cols-[1fr_auto_auto] items-baseline gap-x-3 gap-y-1.5 text-sm tabular-nums"
            aria-label={en ? "Latest recorded figures" : "最新收录数据"} data-home-indicators>
            {selected.indicators.map(({id, year, value, unit}) =>
              <div key={id} className="contents" data-home-indicator={id}>
                <dt>{id==="real_gdp_growth" ? (en ? "Real GDP growth" : "实际 GDP 增长")
                  : (en ? "Annual average HICP inflation" : "年均通胀率（HICP）")}</dt>
                {value != null && year != null ? <>
                  <dd className="text-[var(--muted)]"><time dateTime={String(year)}>{year}</time></dd>
                  <dd className="text-right font-semibold">{value.toLocaleString(locale,{minimumFractionDigits:1,maximumFractionDigits:20})}{unit}</dd>
                </> : <dd className="col-span-2 text-right text-[var(--muted)]">{en ? "No annual data" : "暂无年度数据"}</dd>}
              </div>
            )}
          </dl>
          {!!sources.length && <p className="mt-1 text-xs text-[var(--muted)]">{en ? "Annual data" : "年度数据"} · {sources.join(" / ")}</p>}
          <p className="mt-3 text-sm tabular-nums" data-home-election>
            <span className="mr-2">{en ? "Latest recorded parliamentary election" : "最近收录的议会选举"}</span>
            {selected.election ? <>
              <RegistryDate date={selected.election.date} awaitingConfirmation={selected.election.awaitingConfirmation} en={en}/>
              {selected.election.endDate && <> – <time dateTime={selected.election.endDate}>{selected.election.endDate}</time></>}
            </> : (en ? "No date recorded" : "暂无收录日期")}
          </p>
          <div className="home-map-actions"><Link href={localizedRoute(`/countries/${selected.slug}/`, locale)}>{m.profile}</Link><Link href={localizedRoute(`/data/?country=${selected.slug}`, locale)}>{en ? "National economic data" : "国家经济数据"}</Link><Link href={localizedRoute(`/politics/${admittedCountrySlugs.includes(selected.slug) ? `${selected.slug}/` : ""}`, locale)}>{en ? "Politics and elections" : "政治制度与选举"}</Link><Link href={localizedRoute(`/models/?country=${selected.slug}`, locale)}>{en ? "Research and models" : "研究与模型"}</Link><Link href={localizedRoute(`/map/?country=${selected.slug}`, locale)}>{m.fullMap}</Link></div>
          <details className="mt-4 text-sm" data-map-research>
            <summary className="cursor-pointer font-semibold">{en ? "Research by topic and policy case" : "按主题与政策案例研究"}</summary>
            <nav className="mt-3" aria-label={en ? "Research for the selected country" : "所选国家的专题研究"}>
              <p className="font-semibold">{en ? selected.nameEn : selected.nameZh}</p>
              <ul className="mt-2 grid gap-2">
                <li><Link className="underline" href={localizedRoute(`/countries/${selected.slug}/#institution-history`, locale)}>{en ? "Constitutional and electoral changes" : "宪制与选举制度变迁"}</Link></li>
                {[
                  ["industrial_policy_strategic_investment", en ? "Industrial policy and strategic investment" : "产业政策与战略投资"],
                  ["fdi_production_networks", en ? "Foreign investment, trade and value chains" : "外商投资、贸易与价值链"],
                  ["energy_dependency_transition", en ? "Energy dependency and industrial energy use" : "能源依赖与工业用能"],
                  ["eu_funding_development", en ? "EU funding by programme and stage" : "欧盟资金的项目与拨付阶段"],
                ].map(([theme, title]) => <li key={theme}><Link className="underline" prefetch={false}
                  href={localizedRoute(`/workspaces/${theme}/?country=${selected.slug}`, locale)}>{title}</Link></li>)}
              </ul>
            </nav>
            <nav className="mt-3" aria-label={en ? "Cross-country research and case studies" : "跨国研究与案例"}>
              <ul className="grid gap-2">
                <li><Link className="underline" prefetch={false} href={localizedRoute("/models/?tab=run&skill=panel_econometrics&panel_layer=exploratory&panel_preset=energy&panel_lags=energy_dependency:2", locale)}>{en ? "Compare same-year and two-year-lagged energy dependency across countries" : "在跨国年度面板中比较同期与两年前的能源依赖"}</Link></li>
                <li><Link className="underline" href={localizedRoute("/workspaces/#featured-research-title", locale)}>{en ? "Comparative elections and dated policy cases" : "比较选举研究与政策案例"}</Link></li>
              </ul>
            </nav>
          </details>
        </aside>
      </div>
    </section>
  );
}
