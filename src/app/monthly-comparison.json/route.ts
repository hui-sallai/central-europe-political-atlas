import { monthlyComparisonData } from "@/lib/monthlyComparisonData.server";

export const dynamic = "force-static";

/** The same monthly comparison payload the data page used to inline, served as a static file and loaded on demand. */
export function GET() {
  return Response.json(monthlyComparisonData());
}
