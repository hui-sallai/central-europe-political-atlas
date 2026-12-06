import { getRefreshManifest } from "@/lib/refreshProvenance.server";

export const dynamic = "force-static";

/** The same source-provenance manifest the data page used to inline; loaded only when the source-records section opens. */
export function GET() {
  return Response.json(getRefreshManifest());
}
