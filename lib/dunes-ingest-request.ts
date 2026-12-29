import { verifyDunesStayFeedBearer } from "./dunes-stay-feed-auth.ts";

export const DUNES_INGEST_BODY_MAX_BYTES = 64 * 1024;
export const DUNES_INGEST_NO_STORE = { "Cache-Control": "no-store" } as const;

/** Bearer check only — call before reading the request body. */
export function dunesIngestAuthorized(
  authorizationHeader: string | null
): boolean {
  return verifyDunesStayFeedBearer(authorizationHeader);
}

export function dunesIngestBodyByteLength(rawBody: string): number {
  return Buffer.byteLength(rawBody, "utf8");
}

/** Parse JSON after auth and size check. */
export function parseDunesIngestJson(
  rawBody: string
): { ok: true; body: unknown } | { ok: false; error: "invalid-payload" } {
  const trimmed = rawBody.trim();
  if (!trimmed) return { ok: true, body: null };
  try {
    return { ok: true, body: JSON.parse(trimmed) as unknown };
  } catch {
    return { ok: false, error: "invalid-payload" };
  }
}