import Link from "next/link";
import { localizedRoute, type Locale } from "@/i18n/config";
import { policyIndicator } from "@/lib/policyObservationWindow";
import { comparisonHref } from "@/lib/institutionalDevelopment";
import { eventCaseStudies } from "@/lib/eventCaseStudies";
import { RESEARCH_CASE } from "@/lib/comparativeResearchCase";
import { researchCountries, researchEvents } from "@/lib/researchData";

// Server-rendered navigation over existing research contracts. No new calculation or coverage registry.
export function FeaturedResearchSection({ locale }: { locale: Locale }) {
  const en = locale === "en", textKey = en ? "en" : "zh";
  return <section className="editorial-section mt-10" aria-labelledby="featured-research-title" data-home-research>
    <h2 id="featured-research-title" className="text-3xl font-semibold">{en ? "Featured research cases" : "专题研究案例"}</h2>
    <p className="mt-3 max-w-4xl leading-7 text-[var(--muted)]">{en ? "Worked analyses with sources and CSV / JSON downloads. They are descriptive and do not estimate causal effects." : "附来源与 CSV / JSON 下载的已完成分析。均为描述性分析，不估计因果效应。"}</p>
    <div className="mt-5 grid gap-4 lg:grid-cols-3">
      <article className="card p-5" data-home-case="d4">
        <p className="text-xs text-[var(--muted)]"><Link className="underline" href={comparisonHref(locale, RESEARCH_CASE.countries.join(","))}>{en ? "Compare historical institutions by date" : "按参考日期比较历史制度"}</Link></p>
        <h3 className="mt-2 text-xl font-semibold"><Link className="text-[var(--accent)]" href={localizedRoute("/politics/poland/?research_study=d4", locale)}>{en ? "Turnout and pre-election economic conditions" : "投票率与选举前经济状况"}</Link></h3>
        <p className="mt-3 text-sm leading-7">{en ? "Compare successive elections within countries, inspect verified list identities, and check sensitivity to the reference year." : "比较同国内相邻选举，检查已核实名单身份，并查看参照年度变化下的敏感性。"}</p>
        <p className="mt-3 text-xs leading-6 text-[var(--muted)]">{RESEARCH_CASE.countries.map(slug => { const country = researchCountries.find(c => c.slug === slug); return en ? country?.name : country?.name_zh; }).join(en ? ", " : "、")} · {en ? "Slovakia as context only." : "斯洛伐克仅作背景。"}</p>
      </article>
      {eventCaseStudies.map(study => {
        const event = researchEvents.find(candidate => candidate.id === study.event_id && candidate.data_status === "verified");
        if (!event) return null;
        const href = `/models/?tab=run&skill=event_window_analysis&country=${event.country_slug}&event=${event.id}&section=case`;
        const policy = policyIndicator(study.event_id);
        return <article key={study.event_id} className="card p-5" data-home-case={study.event_id}>
          <p className="text-xs text-[var(--muted)]">{policy ? <Link className="underline" href={localizedRoute(`${href}&policy_anchor=${policy.defaultStage}#policy-observations`, locale)}>
            {en ? "National observations by policy milestone" : "查看政策节点前后的全国月度观测"}
          </Link> : (en ? "Documented implementation history" : "有来源的实施历程")}</p>
          <h3 className="mt-2 text-xl font-semibold"><Link className="text-[var(--accent)]" href={localizedRoute(href, locale)}>{study.title[textKey]}</Link></h3>
          <p className="mt-3 text-sm leading-7">{study.research_question[textKey]}</p>
          <p className="mt-3 text-xs leading-6 text-[var(--muted)]">{study.window
            ? (en ? "An eligible monthly window provides descriptive context, not an effect estimate." : "合格月度窗口提供描述性背景，不是效应估计。")
            : event.id === "hu-2022-08-12-catl-debrecen" ? (en
              ? "No project-level monthly outcomes; permit dates can be compared with national industrial production."
              : "无项目层面月度结果；可将许可日期与全国工业生产对照。") : study.window_blocker?.[textKey]}</p>
        </article>;
      })}
    </div>
  </section>;
}

export function HomeMethodologySection({ locale }: { locale: Locale }) {
  const en = locale === "en";
  return <section className="mt-10 border-t border-[var(--border)] pt-6" aria-labelledby="home-methods-title" data-home-methods>
    <h2 id="home-methods-title" className="text-xl font-semibold">{en ? "Methods" : "方法"}</h2>
    <p className="mt-2 max-w-4xl text-sm leading-7 text-[var(--muted)]" data-home-var-gate>{en ? "Workspaces link to existing evidence; models run only under their own sample rules. Formal VAR dynamic responses and IRFs are not published." : "工作区只链接已有证据；模型按各自样本规则运行。正式 VAR 动态响应与 IRF 不予发布。"}</p>
    <nav className="mt-3 flex flex-wrap gap-4 text-sm" aria-label={en ? "Methodology and research tools" : "方法与研究工具"}>
      <Link className="text-[var(--accent)] underline" href={localizedRoute("/methodology/", locale)}>{en ? "Methodology and downloads" : "方法与下载"}</Link>
      <Link className="text-[var(--accent)] underline" href={localizedRoute("/models/", locale)}>{en ? "Models" : "模型"}</Link>
      <Link className="text-[var(--accent)] underline" href={localizedRoute("/scenarios/", locale)}>{en ? "Conditional scenarios" : "条件情景"}</Link>
    </nav>
  </section>;
}
