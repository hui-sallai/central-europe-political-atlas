import type { Locale } from "@/i18n/config";

const partnerRegion: Record<string, string> = {
  usa: "US", france: "FR", "united-kingdom": "GB", netherlands: "NL", china: "CN", italy: "IT",
  austria: "AT", poland: "PL", switzerland: "CH", belgium: "BE", spain: "ES", czechia: "CZ",
  sweden: "SE", "t-rkiye": "TR", "russian-federation": "RU", hungary: "HU",
};

export function germanExportMarketName(partner: string, locale: Locale, withArticle = false): string {
  const code = Object.hasOwn(partnerRegion, partner) ? partnerRegion[partner] : null;
  if (!code) return partner;
  const name = new Intl.DisplayNames(locale, { type: "region" }).of(code) ?? partner;
  return locale === "en" && withArticle && ["US", "GB", "NL"].includes(code) ? "the " + name : name;
}

export function germanExportQuestion(partner: string, locale: Locale): string {
  if (!Object.hasOwn(partnerRegion, partner)) {
    return locale === "en" ? "How would lower sales to a foreign market change Germany’s total goods exports?"
      : "一个境外市场减少购买德国货物，德国货物出口总额会怎样变化？";
  }
  const market = germanExportMarketName(partner, locale, true);
  return locale === "en" ? `How would lower sales to ${market} change Germany’s total goods exports?`
    : `如果${market}减少购买德国货物，德国货物出口总额会怎样变化？`;
}
