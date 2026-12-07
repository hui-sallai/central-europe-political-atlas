import PoliticalExplorerAlpha from '@/components/PoliticalExplorerAlpha';
import { PoliticalCountryHeader } from '@/components/PoliticalCountryHeader';
import {politicalElectionViews} from '@/lib/politicalData';
import {pageMetadata} from '@/lib/seo';
export const metadata=pageMetadata({description:'Official parliamentary election results, turnout, seats and research context.',title:'German parliamentary elections',path:'/en/politics/germany/',locale:"en"});
export default function Page(){return <main className="page-shell"><PoliticalCountryHeader country="germany" locale="en" title="German parliamentary elections"/><PoliticalExplorerAlpha elections={politicalElectionViews()} economicContext/></main>;}
