import { NextResponse } from "next/server";
import { isHostAuthenticated } from "@/lib/host-auth";
import { buildOpsSummary, sealSummary } from "@/lib/ops-maintenance";
import {
  listOpsProperties,
  listOpsTasks,
  listVendors,
  loadStaySpans,
} from "@/lib/ops-maintenance-store";

export const dynamic = "force-dynamic";

/**
 * Host-session summary for the ops board. Allow-listed by buildOpsSummary
 * and refused by sealSummary when a phone, email, note, photo, guest name,
 * or money field is present. This is not a public feed.
 */
export async function GET() {
  if (!(await isHostAuthenticated())) {
    return NextResponse.json(
      { error: "unauthorized" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } }
    );
  }
  const [properties, tasks, vendors, stays] = await Promise.all([
    listOpsProperties(),
    listOpsTasks(),
    listVendors(),
    loadStaySpans(),
  ]);
  const summary = sealSummary(
    buildOpsSummary({
      tasks,
      vendors,
      properties: properties.ok ? properties.properties : [],
      stays: stays.stays,
      scheduleLoaded: stays.loaded,
      now: new Date(),
    })
  );
  if (!summary) {
    return NextResponse.json(
      { error: "summary unavailable" },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
  return NextResponse.json(summary, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
