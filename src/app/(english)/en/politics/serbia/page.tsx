import PoliticalExplorerAlpha from "@/components/PoliticalExplorerAlpha";
import { PoliticalCountryHeader } from "@/components/PoliticalCountryHeader";
import { politicalSerbianElectionViews } from "@/lib/politicalData";
import { electionInstitutions } from "@/lib/electionInstitutions";
import { pageMetadata } from "@/lib/seo";
export const metadata = pageMetadata({ title: "Serbian parliamentary elections", description: "Official Serbian National Assembly results for 2020, 2022, 2023 and 2026: votes and seats per electoral list, turnout and the seat-allocation rules.", path: "/en/politics/serbia/", locale: "en" });
export default function Page() { const elections = politicalSerbianElectionViews(); const institutions = electionInstitutions("serbia", elections.map((e) => e.electionId)); return <main className="page-shell"><PoliticalCountryHeader country="serbia" locale="en" title="Serbian parliamentary elections" /><PoliticalExplorerAlpha elections={elections} institutions={institutions} economicContext /></main>; }
