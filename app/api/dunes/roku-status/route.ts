import { NextRequest, NextResponse } from "next/server";
import {
  DUNES_INGEST_BODY_MAX_BYTES,
  DUNES_INGEST_NO_STORE,
  dunesIngestAuthorized,
  dunesIngestBodyByteLength,
  parseDunesIngestJson,
} from "@/lib/dunes-ingest-request";
import { runDunesRokuStatusIngest } from "@/lib/dunes-roku-status";

export const dynamic = "force-dynamic";

/** Ingest read-only Roku device state from fh-agent-dunes (Bearer token). */
export async function POST(req: NextRequest) {
  if (!dunesIngestAuthorized(req.headers.get("authorization"))) {
    return NextResponse.json(
      { error: "unauthorized" },
      { status: 401, headers: DUNES_INGEST_NO_STORE }
    );
  }

  const rawBody = await req.text();
  if (dunesIngestBodyByteLength(rawBody) > DUNES_INGEST_BODY_MAX_BYTES) {
    return NextResponse.json(
      { error: "payload-too-large" },
      { status: 413, headers: DUNES_INGEST_NO_STORE }
    );
  }

  const parsedJson = parseDunesIngestJson(rawBody);
  if (!parsedJson.ok) {
    return NextResponse.json(
      { error: parsedJson.error },
      { status: 400, headers: DUNES_INGEST_NO_STORE }
    );
  }

  try {
    const result = await runDunesRokuStatusIngest(parsedJson.body);
    return NextResponse.json(result.body, {
      status: result.status,
      headers: result.headers,
    });
  } catch {
    return NextResponse.json(
      { error: "write-failed" },
      { status: 500, headers: DUNES_INGEST_NO_STORE }
    );
  }
}