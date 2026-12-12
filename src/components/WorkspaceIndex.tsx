import { localizedRoute, type Locale } from "@/i18n/config";
import { researchMethodLinks } from "@/content/researchMethods";
import { eventCaseStudies } from "@/lib/eventCaseStudies";
import { researchCountries, researchEvents } from "@/lib/researchData";
import { researchThemes } from "@/lib/thematicResearch";
import { ResearchDirectory } from "./ResearchDirectory";
import { researchHeadlines } from "@/content/researchHeadlines";
import { workspaceSummaries } from "./workspaceEvidence";

export function WorkspaceIndex({ locale }: { locale: Locale }) {
  const en = locale === "en";
  const key = en ? "en" : "zh";
  const link = (href: string, title: string) => ({ href: localizedRoute(href, locale), title });
  const topics = [
    ...workspaceSummaries(locale).map(workspace => link(`/workspaces/${workspace.id}/`, workspace.title)),
    ...researchThemes.map(theme => link(`/workspaces/${theme.theme_id}/`, theme.title[key])),
  ];
  const cases = [{ ...link("/politics/poland/?research_study=d4", en ? "Turnout and pre-election economic conditions" : "投票率与选举前经济状况"), caseId: "d4" }];
  for (const study of eventCaseStudies) {
    const event = researchEvents.find(item => item.id === study.event_id && item.data_status === "verified");
    if (!event) continue;
    const href = `/models/?tab=run&skill=event_window_analysis&country=${event.country_slug}&event=${event.id}&section=case`;
    cases.push({ ...link(href, study.title[key]), caseId: event.id });
  }
  const countries = researchCountries.map(country => link(`/countries/${country.slug}/`, en ? country.name : country.name_zh));

  return <ResearchDirectory locale={locale} headlines={researchHeadlines(locale)} tools={researchMethodLinks(locale)}
    topics={topics} cases={cases} countries={countries} />;
}
