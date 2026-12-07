import PoliticalExplorerAlpha from "@/components/PoliticalExplorerAlpha";
import { PoliticalCountryHeader } from "@/components/PoliticalCountryHeader";
import { politicalHungarianElectionViews } from "@/lib/politicalData";
import { electionInstitutions } from "@/lib/electionInstitutions";
import { pageMetadata } from "@/lib/seo";
export const metadata = pageMetadata({ title: "匈牙利议会选举", description: "查看匈牙利国会选举改革前后的投票轮次、投票率、各类选票、最终席位分配与官方来源。", path: "/politics/hungary/" });
export default function Page() { const elections = politicalHungarianElectionViews(); const institutions = electionInstitutions("hungary", elections.map((e) => e.electionId)); return <main className="page-shell"><PoliticalCountryHeader country="hungary" locale="zh-CN" title="匈牙利议会选举" /><PoliticalExplorerAlpha elections={elections} institutions={institutions} economicContext /></main>; }
