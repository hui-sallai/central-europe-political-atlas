import PoliticalExplorerAlpha from "@/components/PoliticalExplorerAlpha";
import { PoliticalCountryHeader } from "@/components/PoliticalCountryHeader";
import { PoliticalContinuityPanel } from "@/components/PoliticalContinuityPanel";
import { politicalPolishContinuity, politicalPolishElectionViews, politicalPolishIdentityLinks } from "@/lib/politicalData";
import { electionInstitutions } from "@/lib/electionInstitutions";
import { pageMetadata } from "@/lib/seo";
export const metadata = pageMetadata({ title: "Polish parliamentary elections", description: "Official Polish Sejm list votes, seats, turnout and electoral rules for 2011, 2015, 2019 and 2023.", path: "/en/politics/poland/", locale: "en" });
export default function Page() { const elections = politicalPolishElectionViews(); const institutions = electionInstitutions("poland", elections.map((e) => e.electionId)); return <main className="page-shell"><PoliticalCountryHeader country="poland" locale="en" title="Polish parliamentary elections" /><PoliticalExplorerAlpha elections={elections} institutions={institutions} economicContext identityLinks={politicalPolishIdentityLinks()} /><PoliticalContinuityPanel data={politicalPolishContinuity()} locale="en" country="poland" /></main>; }
