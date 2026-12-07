import { politicalContextData } from "@/lib/politicalContextData";

// Economic-context inputs for the Hungarian election page, built by the same function the page used to inline; loaded when the context section opens.
export const dynamic = "force-static";
export function GET() { return Response.json(politicalContextData("hungary")); }
