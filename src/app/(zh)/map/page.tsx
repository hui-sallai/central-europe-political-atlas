import Link from "next/link";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { ComparativeSpatialWorkbench } from "@/components/ComparativeSpatialWorkbench";
import {
  spatialComparisonEligibilityV089,
  spatialResearchCountriesV089,
  spatialResearchLayersV089,
  spatialResearchProjectsV089,
  spatialResearchRegionsV089,
  spatialV089Summary,
} from "@/lib/spatialResearchV089";

export const metadata: Metadata = pageMetadata({ title: "区域事实地图", description: "十国区域事实（塞尔维亚仅本国内）比较、历史变化、项目位置和来源追溯工作台。", path: "/map/" });

export default function MapPage() {
  return (
    <main className="page-shell">
      <header className="max-w-4xl pb-6"><h1 className="text-3xl sm:text-4xl font-semibold">区域事实地图</h1><p className="mt-4 text-lg text-[var(--muted)]">十国区域统计。塞尔维亚 25 个 NSTJ3 区域（非欧盟 NUTS）仅在本国内比较。</p><p className="mt-3 text-sm text-[var(--muted)]">当前可用：{spatialV089Summary.public_country_count} / 10 国 · {spatialV089Summary.observation_count} 条区域事实观测</p></header>

      <ComparativeSpatialWorkbench
        countries={spatialResearchCountriesV089}
        regions={spatialResearchRegionsV089}
        observations={[]}
        projects={spatialResearchProjectsV089}
        layers={spatialResearchLayersV089}
        eligibility={spatialComparisonEligibilityV089}
      />

      <section className="mt-6 border-y border-[var(--line)] py-5"><h2 className="text-xl font-semibold">图层边界</h2><p className="mt-3 text-sm text-[var(--muted)]">来源：European Commission - Eurostat/GISCO；行政边界：© EuroGeographics。仅用于非商业研究展示。</p><Link href="/methodology#spatial" className="mt-4 inline-flex text-sm font-semibold text-[var(--accent)]">查看边界来源、许可与展示准入规则</Link></section>
    </main>
  );
}
