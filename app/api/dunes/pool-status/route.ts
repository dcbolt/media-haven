import { NextRequest, NextResponse } from "next/server";
import { runDunesPoolStatusPost } from "@/lib/dunes-pool-telemetry";

export const dynamic = "force-dynamic";

/** Read-only pool/spa telemetry from fh-omnilogic (Bearer token). */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = null;
  }
  const result = await runDunesPoolStatusPost(
    req.headers.get("authorization"),
    body
  );
  return NextResponse.json(result.body, {
    status: result.status,
    headers: result.headers,
  });
}