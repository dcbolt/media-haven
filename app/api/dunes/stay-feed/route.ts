import { NextRequest, NextResponse } from "next/server";
import { runDunesStayFeedRoute } from "@/lib/dunes-stay-feed";

export const dynamic = "force-dynamic";

/**
 * Read-only Dunes booking feed for fh-agent-dunes (TV auto sign-out).
 * Auth: `Authorization: Bearer ${DUNES_STAY_FEED_TOKEN}` only — no query/cookie.
 */
export async function GET(req: NextRequest) {
  const result = await runDunesStayFeedRoute(req.headers.get("authorization"));
  return NextResponse.json(result.body, {
    status: result.status,
    headers: result.headers,
  });
}