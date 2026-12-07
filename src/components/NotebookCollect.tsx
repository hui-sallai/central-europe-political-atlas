"use client";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { localizedRoute } from "@/i18n/config";
import { notebookMessages } from "@/content/notebookMessages";
import { evidenceIdentity, type EvidenceDraft } from "@/lib/researchNotebook";
import { useResearchNotebook } from "./ResearchNotebookProvider";
import { notebookProjectMessages } from "@/lib/notebookProjectMessages";
import { IntentLink } from "./SiteNav";
export function NotebookEntry() {
  const locale = useLocale(), m = notebookMessages[locale], pm = notebookProjectMessages[locale]; const { notebook, busy } = useResearchNotebook();
  return <IntentLink aria-busy={busy} title={`${pm.active}: ${notebook?.title || pm.unnamed}`} href={localizedRoute("/notebook/", locale)} className="whitespace-nowrap px-1 py-1 text-[13px] text-[var(--muted)] hover:text-[var(--foreground)]">{m.entry}{notebook?.items.length ? ` · ${notebook.items.length}` : ""}</IntentLink>;
}
export function NotebookCollect({ create, disabled = false, label }: { create: () => EvidenceDraft | Promise<EvidenceDraft>; disabled?: boolean; label?: string }) {
  const locale = useLocale(), m = notebookMessages[locale], pm = notebookProjectMessages[locale]; const { notebook, projects, add, state, error, switching } = useResearchNotebook();
  const [identity, setIdentity] = useState(""); const [busy, setBusy] = useState(false); const [failed, setFailed] = useState(false);
  useEffect(() => { const timer = window.setTimeout(() => setIdentity(""), 0); return () => window.clearTimeout(timer); }, [create]);
  const added = Boolean(identity && notebook?.items.some(item => item.identity === identity));
  async function collect() { setBusy(true); setFailed(false); try { const draft = await create(); setIdentity(evidenceIdentity(draft)); add(draft); } catch { setFailed(true); } finally { setBusy(false); } }
  return <span className="inline-flex flex-wrap items-center gap-2"><button type="button" title={`${pm.active}: ${notebook?.title || pm.unnamed}`} data-notebook-add onClick={() => void collect()} disabled={disabled || busy || switching || state === "loading" || state === "corrupt"} className="rounded border border-[var(--line)] px-3 py-1 text-xs font-semibold text-[var(--accent)] disabled:opacity-50">{added ? m.added : label ?? m.add}</button>{notebook?.title || projects.length > 1 ? <span className="max-w-64 break-words text-xs text-[var(--muted)]" data-collection-project>{pm.active}: {notebook?.title || pm.unnamed}</span> : null}{failed || (identity && error) ? <span role="status" className="text-xs">{m.error}</span> : null}</span>;
}
