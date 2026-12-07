import PoliticalExplorerAlpha from '@/components/PoliticalExplorerAlpha';
import { PoliticalCountryHeader } from '@/components/PoliticalCountryHeader';
import {politicalElectionViews} from '@/lib/politicalData';
import { electionInstitutions } from "@/lib/electionInstitutions";
import {pageMetadata} from '@/lib/seo';
export const metadata=pageMetadata({description:'Official parliamentary election results, turnout, seats and research context.',title:'German parliamentary elections',path:'/en/politics/germany/',locale:"en"});
export default function Page() { const elections = politicalElectionViews(); const institutions = electionInstitutions("germany", elections.map((e) => e.electionId)); return <main className="page-shell"><PoliticalCountryHeader country="germany" locale="en" title="German parliamentary elections"/><PoliticalExplorerAlpha elections={elections} institutions={institutions} economicContext/></main>;}
