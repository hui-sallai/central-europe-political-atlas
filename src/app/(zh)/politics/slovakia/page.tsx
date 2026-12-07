import PoliticalExplorerAlpha from "@/components/PoliticalExplorerAlpha";
import { PoliticalCountryHeader } from "@/components/PoliticalCountryHeader";
import { politicalSlovakElectionViews } from "@/lib/politicalData";
import { electionInstitutions } from "@/lib/electionInstitutions";
import { pageMetadata } from "@/lib/seo";
export const metadata = pageMetadata({ title: "斯洛伐克议会选举", description: "斯洛伐克 2023 年国民议会选举的官方名单票、席位、投票率及选举规则。", path: "/politics/slovakia/" });
export default function Page() { const elections = politicalSlovakElectionViews(); const institutions = electionInstitutions("slovakia", elections.map((e) => e.electionId)); return <main className="page-shell"><PoliticalCountryHeader country="slovakia" locale="zh-CN" title="斯洛伐克议会选举" /><PoliticalExplorerAlpha elections={elections} institutions={institutions} economicContext /></main>; }
