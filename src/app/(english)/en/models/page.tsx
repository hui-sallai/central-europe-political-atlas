import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { ModelsPageContent } from "@/components/ModelsPageContent";
export const metadata: Metadata = pageMetadata({ title: "Analysis Workbench", description: "Composite indicators, panel models, trade networks, event windows, reduced-form VAR and Local Projections for ten Central European countries.", path: "/en/models/", locale: "en" });
export default function ModelsPage() { return <ModelsPageContent locale="en" />; }
