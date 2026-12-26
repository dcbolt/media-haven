import { NextRequest, NextResponse } from "next/server";
import { runDunesRokuStatusPost } from "@/lib/dunes-roku-status";

export const dynamic = "force-dynamic";

/** Ingest read-only Roku device state from fh-agent-dunes (Bearer token). */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = null;
  }
  const result = await runDunesRokuStatusPost(
    req.headers.get("authorization"),
    body
  );
  return NextResponse.json(result.body, {
    status: result.status,
    headers: result.headers,
  });
}