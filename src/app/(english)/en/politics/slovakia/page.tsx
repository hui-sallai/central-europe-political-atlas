import PoliticalExplorerAlpha from "@/components/PoliticalExplorerAlpha";
import { PoliticalCountryHeader } from "@/components/PoliticalCountryHeader";
import { politicalSlovakElectionViews } from "@/lib/politicalData";
import { electionInstitutions } from "@/lib/electionInstitutions";
import { pageMetadata } from "@/lib/seo";
export const metadata = pageMetadata({ title: "Slovak parliamentary election", description: "Official Slovak National Council list votes, seats, turnout and electoral rules for 2023.", path: "/en/politics/slovakia/", locale: "en" });
export default function Page() { const elections = politicalSlovakElectionViews(); const institutions = electionInstitutions("slovakia", elections.map((e) => e.electionId)); return <main className="page-shell"><PoliticalCountryHeader country="slovakia" locale="en" title="Slovak parliamentary election" /><PoliticalExplorerAlpha elections={elections} institutions={institutions} economicContext /></main>; }
