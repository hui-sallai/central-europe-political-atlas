import PoliticalExplorerAlpha from '@/components/PoliticalExplorerAlpha';
import { PoliticalCountryHeader } from '@/components/PoliticalCountryHeader';
import {politicalElectionViews} from '@/lib/politicalData';
import { electionInstitutions } from "@/lib/electionInstitutions";
import {pageMetadata} from '@/lib/seo';
export const metadata=pageMetadata({description:'德国联邦议院历届官方选举结果、投票率、席位构成与研究背景。',title:'德国议会选举',path:'/politics/germany/',});
export default function Page() { const elections = politicalElectionViews(); const institutions = electionInstitutions("germany", elections.map((e) => e.electionId)); return <main className="page-shell"><PoliticalCountryHeader country="germany" locale="zh-CN" title="德国议会选举"/><PoliticalExplorerAlpha elections={elections} institutions={institutions} economicContext/></main>;}
