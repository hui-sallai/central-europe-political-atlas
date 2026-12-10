"use client";

import { useLocale } from "@/i18n/LocaleProvider";
import { toCsv } from "@/lib/researchSnapshot";

export function ScenarioResultCsv({ name, rows }: { name: string; rows: Record<string, unknown>[] }) {
  const en = useLocale() === "en";
  if (!rows.length) return null;
  const csv = toCsv(Object.keys(rows[0]), rows);
  return <a download={name + ".csv"} href={"data:text/csv;charset=utf-8," + encodeURIComponent("\uFEFF" + csv)}
    className="text-sm font-semibold text-[var(--accent)] underline">
    {en ? "Download result CSV" : "下载结果 CSV"}
  </a>;
}
