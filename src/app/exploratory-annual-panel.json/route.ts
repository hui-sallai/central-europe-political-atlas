import { annualExploration } from "@/lib/exploratoryAnnualSample.server";

export const dynamic = "force-static";

export function GET() {
  return Response.json(annualExploration());
}
