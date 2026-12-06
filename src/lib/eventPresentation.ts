import type { Locale } from "@/i18n/config";
import { historicalEventTitles } from "@/i18n/historicalEventTitles";
import { newsTranslations } from "./newsTranslations";

type EventText = { id: string; title: string; summary: string };
export type PresentedEventField = { text: string; lang: string; originalLabel?: string };
function field(original: string, approved: string | undefined, locale: Locale, name: string): PresentedEventField {
  if (locale === "en" && typeof approved === "string" && approved.trim()) return { text: approved, lang: "en" };
  // The event's source language is not the language of its Atlas editorial text.
  const lang = /[\u3400-\u9fff]/.test(original) ? "zh-CN" : "und";
  return { text: original, lang, ...(locale === "en" ? { originalLabel: `Original ${name} (${lang === "zh-CN" ? "Chinese" : "language not specified"}; approved English unavailable)` } : {}) };
}
export function eventPresentation(event: EventText, locale: Locale) {
  const approved = Object.hasOwn(newsTranslations, event.id) ? newsTranslations[event.id] : undefined;
  // Historical archive titles have reviewed English titles only; their summaries keep the original-language label.
  const approvedTitle = approved?.title?.trim() ? approved.title : Object.hasOwn(historicalEventTitles, event.id) ? historicalEventTitles[event.id] : undefined;
  return { title: field(event.title, approvedTitle, locale, "title"), summary: field(event.summary, approved?.summary, locale, "summary") };
}

const topicLabels: Record<string,string> = {"政治":"Politics","经济":"Economy","欧盟":"European Union"};
export function eventTopicLabel(topic:string, approved:Record<string,string>, locale:Locale) {
  return locale==="en" ? topicLabels[topic] ?? approved[topic] ?? topic : topic;
}
