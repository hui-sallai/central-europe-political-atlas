import Link from "next/link";
import { localizedRoute, type Locale } from "@/i18n/config";

const panel = "/models/?tab=run&skill=panel_econometrics&panel_layer=exploratory";
const policy = "/models/?tab=run&skill=event_window_analysis&section=case";
const linkClass = "font-semibold text-[var(--accent)] underline underline-offset-2";

export function AnnualPanelMethod({ locale }: { locale: Locale }) {
  const en = locale === "en";
  return <section id="exploratory-annual-panel" className="mt-5 max-w-4xl scroll-mt-24 text-sm leading-7">
    <h3 className="text-base font-semibold">{en ? "Exploratory annual panel and calendar-year lags" : "探索性年度面板与日历年滞后"}</h3>
    <p className="mt-2">{en
      ? "The production-network and energy specifications use a separate sample of published annual observations. Each predictor can refer to the outcome year, one year earlier or two years earlier. The contemporaneous and lagged coefficients use the same country-years. A missing intervening value or an excluded statistical break interrupts the match."
      : "生产网络与能源设定使用单独的已发布年度观测样本。每个解释变量可取结果当年、前一年或前两年的数值。同期与滞后系数使用相同的国家和结果年份。中间年份缺值或被排除的统计断点会中断匹配。"}</p>
    <p className="mt-2">{en
      ? "Inspect the countries, years, variable definitions and uncertainty intervals before interpreting an association. With few countries, clustered intervals can be imprecise. The share link saves the specification and reopens it against the available sample."
      : "解释关联前，可核查纳入的国家、年份、变量定义与置信区间。国家数较少时，聚类区间可能较宽。研究链接保存设定，重新打开时使用届时可用的样本。"}</p>
    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
      <Link className={linkClass} href={localizedRoute(panel + "&panel_preset=production&panel_lags=fats_manuf_emp_pre2021:1,gvc_backward:2", locale)}>{en ? "Production networks and export specialisation" : "生产网络与出口专业化"}</Link>
      <Link className={linkClass} href={localizedRoute(panel + "&panel_preset=energy&panel_lags=energy_dependency:2", locale)}>{en ? "Energy dependency and industrial performance" : "能源依赖与工业表现"}</Link>
      <a className={linkClass} href={(process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/exploratory-annual-panel.json"}>{en ? "Explore the published annual sample (JSON)" : "查看已发布的年度样本（JSON）"}</a>
    </div>
  </section>;
}

export function PolicyWindowMethod({ locale }: { locale: Locale }) {
  const en = locale === "en";
  return <section id="policy-observation-windows" className="mt-5 max-w-4xl scroll-mt-24 text-sm leading-7">
    <h3 className="text-base font-semibold">{en ? "Monthly observations around a documented policy date" : "政策文件所载日期前后的月度观测"}</h3>
    <p className="mt-2">{en
      ? "Choose a dated announcement, approval or implementation record and a window of 1–24 months on each side. The milestone month is shown separately. Country comparisons use only months observed in both countries for their means. Follow the document and indicator links to distinguish the recorded action from the national economic series."
      : "选择有日期的公告、批准或实施记录，分别设定前后各 1 至 24 个月。节点所在月单独列示，两国均值仅使用双方都有观测的月份。可分别打开政策原文和指标来源，核查实际发生的行动及同期全国经济走势。"}</p>
    <p className="mt-2">{en
      ? "National industrial production and household energy prices describe the economic context. Measuring plant output or attributing a price change to a policy requires further evidence. Share a customised window using its research link. The case CSV and JSON exports document the reviewed evidence chains and their registered windows."
      : "全国工业生产与居民能源价格可描述同期经济背景。要确定工厂产出或将价格变化归因于政策，还需要额外证据。可用研究链接分享自选窗口；案例的 CSV 和 JSON 文件记录已审阅的证据链及其登记窗口。"}</p>
    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
      <Link className={linkClass} href={localizedRoute(policy + "&country=hungary&event=hu-2022-08-12-catl-debrecen&policy_anchor=hu-e21-13-permit-fourth-amendment#policy-observations", locale)}>{en ? "Hungary · CATL permit amendment" : "匈牙利 · 宁德时代环境许可修订"}</Link>
      <Link className={linkClass} href={localizedRoute(policy + "&country=czechia&event=cz-2023-10-16-repowereu-plan&policy_anchor=cz-e2-05-repowereu-prefinancing#policy-observations", locale)}>{en ? "Czechia · REPowerEU pre-financing" : "捷克 · REPowerEU 预融资到账"}</Link>
    </div>
  </section>;
}
