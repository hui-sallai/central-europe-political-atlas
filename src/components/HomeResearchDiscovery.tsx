import Link from "next/link";
import { localizedRoute, type Locale } from "@/i18n/config";
import { policyIndicator } from "@/lib/policyObservationWindow";
import { comparisonHref } from "@/lib/institutionalDevelopment";
import { eventCaseStudies } from "@/lib/eventCaseStudies";
import { RESEARCH_CASE } from "@/lib/comparativeResearchCase";
import { researchEvents } from "@/lib/researchData";

// Server-rendered navigation over existing research contracts. No new calculation or coverage registry.
export function FeaturedResearchSection({ locale }: { locale: Locale }) {
  const en = locale === "en", textKey = en ? "en" : "zh";
  return <section className="mt-6 border-t border-[var(--line)] pt-4" aria-labelledby="featured-research-title" data-home-research>
    <h2 id="featured-research-title" className="text-lg font-semibold">{en ? "Featured research cases" : "专题研究案例"}</h2>
    <div className="mt-2 grid gap-x-6 gap-y-3 md:grid-cols-3">
      <article className="min-w-0" data-home-case="d4">
        <h3 className="font-semibold"><Link className="text-[var(--accent)]" href={localizedRoute("/politics/poland/?research_study=d4", locale)}>{en ? "Turnout and pre-election economic conditions" : "投票率与选举前经济状况"}</Link></h3>
        <p className="mt-1 text-xs text-[var(--muted)]"><Link className="underline" href={comparisonHref(locale, RESEARCH_CASE.countries.join(","))}>{en ? "Compare historical institutions by date" : "按参考日期比较历史制度"}</Link></p>
      </article>
      {eventCaseStudies.map(study => {
        const event = researchEvents.find(candidate => candidate.id === study.event_id && candidate.data_status === "verified");
        if (!event) return null;
        const href = `/models/?tab=run&skill=event_window_analysis&country=${event.country_slug}&event=${event.id}&section=case`;
        const policy = policyIndicator(study.event_id);
        return <article key={study.event_id} className="min-w-0" data-home-case={study.event_id}>
          <h3 className="font-semibold"><Link className="text-[var(--accent)]" href={localizedRoute(href, locale)}>{study.title[textKey]}</Link></h3>
          <p className="mt-1 text-xs text-[var(--muted)]">{policy ? <Link className="underline" href={localizedRoute(`${href}&policy_anchor=${policy.defaultStage}#policy-observations`, locale)}>
            {en ? "National observations by policy milestone" : "查看政策节点前后的全国月度观测"}
          </Link> : (en ? "Documented implementation history" : "有来源的实施历程")}</p>

        </article>;
      })}
    </div>
  </section>;
}

export function HomeMethodologySection({ locale }: { locale: Locale }) {
  const en = locale === "en";
  return <section className="mt-6 border-t border-[var(--line)] pt-4" aria-labelledby="home-methods-title" data-home-methods>
    <h2 id="home-methods-title" className="text-xl font-semibold">{en ? "Methods" : "方法"}</h2>
    <p className="mt-2 max-w-4xl text-sm leading-7 text-[var(--muted)]" data-home-var-gate>{en ? "Workspaces link to existing evidence; models run only under their own sample rules. Formal VAR dynamic responses and IRFs are not published." : "工作区只链接已有证据；模型按各自样本规则运行。正式 VAR 动态响应与 IRF 不予发布。"}</p>
    <nav className="mt-3 flex flex-wrap gap-4 text-sm" aria-label={en ? "Methodology and research tools" : "方法与研究工具"}>
      <Link className="text-[var(--accent)] underline" href={localizedRoute("/methodology/", locale)}>{en ? "Methodology and downloads" : "方法与下载"}</Link>
      <Link className="text-[var(--accent)] underline" href={localizedRoute("/models/", locale)}>{en ? "Models" : "模型"}</Link>
      <Link className="text-[var(--accent)] underline" href={localizedRoute("/scenarios/", locale)}>{en ? "Conditional scenarios" : "条件情景"}</Link>
    </nav>
  </section>;
}
