import PoliticalExplorerAlpha from "@/components/PoliticalExplorerAlpha";
import { PoliticalCountryHeader } from "@/components/PoliticalCountryHeader";
import { PoliticalContinuityPanel } from "@/components/PoliticalContinuityPanel";
import { politicalPolishContinuity, politicalPolishElectionViews, politicalPolishIdentityLinks } from "@/lib/politicalData";
import { electionInstitutions } from "@/lib/electionInstitutions";
import { pageMetadata } from "@/lib/seo";
export const metadata = pageMetadata({ title: "波兰议会选举", description: "波兰 2011、2015、2019、2023 年众议院选举的官方名单票、席位、投票率及选举规则。", path: "/politics/poland/" });
export default function Page() { const elections = politicalPolishElectionViews(); const institutions = electionInstitutions("poland", elections.map((e) => e.electionId)); return <main className="page-shell"><PoliticalCountryHeader country="poland" locale="zh-CN" title="波兰议会选举" /><PoliticalExplorerAlpha elections={elections} institutions={institutions} economicContext identityLinks={politicalPolishIdentityLinks()} /><PoliticalContinuityPanel data={politicalPolishContinuity()} locale="zh-CN" country="poland" /></main>; }
