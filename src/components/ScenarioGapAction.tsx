import Link from "next/link";
import { localizedRoute, type Locale } from "@/i18n/config";
import type { ScenarioId } from "@/types/Scenario";

export function ScenarioGapAction({ country, scenario, shock, locale }: {
  country: string; scenario: ScenarioId; shock: number; locale: Locale;
}) {
  const en = locale === "en";
  const t = (zh: string, english: string) => en ? english : zh;
  function action(reason: string, label: string, path: string) {
    return <div data-scenario-gap className="space-y-3 border-y border-[var(--line)] py-5">
      <p role="status">{reason}</p>
      <Link className="inline-block font-semibold text-[var(--accent)] underline" href={localizedRoute(path, locale)}>{label}</Link>
    </div>;
  }
  const params = new URLSearchParams({ tab: "run", country, shock: String(shock), run: "1" });
  if (country === "serbia" && scenario === "inflation_resurgence") {
    params.set("skill", "serbia-hicp-index");
    params.set("period", "2026-09");
    return action(
      t("塞尔维亚居民压力指数缺少符合该模型口径的年度 HICP 通胀率。与去年同月比较，可以另算通胀率上升后对应的月度价格指数。",
        "Serbia lacks an eligible annual HICP inflation rate for the household pressure index. A separate calculation uses the same month a year earlier to find the monthly price index implied by higher inflation."),
      t("按本次涨幅计算塞尔维亚月度 HICP 指数", "Calculate Serbia’s monthly HICP index with this increase"), "/models/?" + params);
  }
  if (country === "serbia" && scenario === "eu_funds_delay") {
    return action(
      t("塞尔维亚适用入盟前援助。现有 IPA II 指示性分配只列计划金额。计算到账延迟还需要同一笔援助的应付日期、实付日期和金额；计算财政影响还需要预算如何弥补缺口。",
        "Serbia receives pre-accession assistance. Its IPA II indicative allocations record planned amounts. Measuring a delay requires scheduled and actual payment dates and amounts for the same instalment. A fiscal effect also depends on how the budget covers the shortfall."),
      t("查看塞尔维亚 IPA II 年度指示性分配", "View Serbia’s annual indicative IPA II allocations"), "/data/?tab=eu_funding&geo=RS&series=ipa2_serbia_indicative");
  }
  if (country === "germany" && scenario === "energy_price_shock") {
    params.set("skill", "electricity-cost");
    params.set("year", "2024");
    params.set("sector", "non_household");
    params.set("annual_use", "1000");
    params.set("first_half_share", "50");
    return action(
      t("德国向本国的出口占比不适用，现有年度输入未达到产业依赖指数的权重门槛。按非居民零售电价和指定用电量，可另算一家用户的全年含税电费。",
        "Germany has no foreign export share to itself, and the available annual inputs fall below the industrial dependency index threshold. Non-household retail prices and a specified consumption level support a separate annual bill calculation."),
      t("按本次涨幅计算德国非居民用户电费", "Calculate a German non-household electricity bill with this increase"), "/models/?" + params);
  }
  if (country === "germany" && scenario === "germany_demand_slowdown") {
    params.set("skill", "german-export-exposure");
    params.set("year", "2025");
    params.set("partner", "usa");
    return action(
      t("原情景用一国对德国的货物出口额除以该国对全球的货物出口额。德国无法对本国计算这一比重。另一个可检验的问题是，若某个境外伙伴按相同比例减少购买德国货物，德国对全球的出口额会怎样变化？",
        "The original scenario divides exports to Germany by the reporting country’s worldwide goods exports. Germany cannot export to itself. A separate question asks how German worldwide exports would change if a foreign partner bought fewer German goods by the selected percentage."),
      t("按本次降幅计算德国对境外伙伴的出口暴露", "Calculate Germany’s exposure to a foreign buyer with this decline"), "/models/?" + params);
  }
  return <p role="status">{t("当前国家缺少该情景所需的合格年度基线输入。", "This country lacks the eligible annual baseline inputs required for this scenario.")}</p>;
}
