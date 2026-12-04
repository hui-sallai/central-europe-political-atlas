import { PoliticalLanding } from "@/components/PoliticalLanding";
import { electionDirectory } from "@/lib/politicalElectionDirectory.server";
import { pageMetadata } from "@/lib/seo";
export const metadata = pageMetadata({ title: "政治制度与选举", description: "按国家、议院与选票范围查阅议会选举，查看选举日期、席位、投票率、当届选举规则与官方来源。", path: "/politics/" });
export default function Page() { return <main className="page-shell"><h1 className="text-3xl sm:text-4xl mb-6 font-semibold">政治制度与选举</h1><PoliticalLanding countries={electionDirectory()}/></main>; }
