import { NextRequest, NextResponse } from "next/server";
import { updateTvDevicePower } from "@/lib/tv-power-ingest";
import { runTvPowerRoute } from "@/lib/tv-power-route";

/**
 * Site-node → cloud power telemetry (read-only on the TV).
 * Auth: Bearer token matched against NODE_AGENT_TOKEN_SHA256 (fail-closed).
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const result = await runTvPowerRoute({
    authorizationHeader: req.headers.get("authorization"),
    rawBody,
    updateDevicePower: updateTvDevicePower,
  });
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "private, no-store" },
  });
}