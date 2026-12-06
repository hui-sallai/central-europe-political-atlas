import { researchEvents } from "@/lib/researchData";
import { eventMechanismRecords } from "@/lib/eventMechanismResearch.server";

export const dynamic = "force-static";

/** The event list and mechanism chains the analysis workbench used to inline; loaded only when an event-analysis method opens. */
export function GET() {
  return Response.json({ events: researchEvents, mechanisms: eventMechanismRecords() });
}
