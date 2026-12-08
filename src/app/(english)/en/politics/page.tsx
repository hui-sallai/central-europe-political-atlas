import { PoliticalLanding } from "@/components/PoliticalLanding";
import { electionDirectory } from "@/lib/politicalElectionDirectory.server";
import { pageMetadata } from "@/lib/seo";
export const metadata = pageMetadata({ title: "Politics and Elections", description: "Explore parliamentary elections by country, chamber and ballot. Inspect election dates, seats, turnout, electoral rules and official sources.", path: "/en/politics/", locale: "en" });
export default function Page() { return <main className="page-shell"><PoliticalLanding countries={electionDirectory()}/></main>; }
