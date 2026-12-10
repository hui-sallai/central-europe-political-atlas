"use client";

import { useLocale } from "@/i18n/LocaleProvider";

export function MethodResultDownload({ filename, result }: { filename: string; result: unknown }) {
  const en = useLocale() === "en";
  function download() {
    const blob = new Blob([JSON.stringify(result, null, 2)], {type: "application/json"});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <button type="button" className="my-3 underline" onClick={download}>
    {en ? "Download selected result (JSON)" : "下载所选结果（JSON）"}
  </button>;
}
