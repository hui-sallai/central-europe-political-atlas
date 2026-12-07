import PoliticalExplorerAlpha from "@/components/PoliticalExplorerAlpha";
import { PoliticalCountryHeader } from "@/components/PoliticalCountryHeader";
import { politicalHungarianElectionViews } from "@/lib/politicalData";
import { electionInstitutions } from "@/lib/electionInstitutions";
import { pageMetadata } from "@/lib/seo";
export const metadata = pageMetadata({ title: "Hungarian parliamentary elections", description: "Explore Hungarian parliamentary elections across the 2010 and post-reform systems, with round-specific turnout, ballot results, final seats and official sources.", path: "/en/politics/hungary/", locale: "en" });
export default function Page() { const elections = politicalHungarianElectionViews(); const institutions = electionInstitutions("hungary", elections.map((e) => e.electionId)); return <main className="page-shell"><PoliticalCountryHeader country="hungary" locale="en" title="Hungarian parliamentary elections" /><PoliticalExplorerAlpha elections={elections} institutions={institutions} economicContext /></main>; }
