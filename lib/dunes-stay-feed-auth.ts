import { timingSafeEqual } from "crypto";

/** fh-agent-dunes poller — fails closed when DUNES_STAY_FEED_TOKEN is unset. */
export function verifyDunesStayFeedBearer(
  authorizationHeader: string | null
): boolean {
  const secret = process.env.DUNES_STAY_FEED_TOKEN?.trim();
  if (!secret) return false;
  const expected = `Bearer ${secret}`;
  const given = authorizationHeader ?? "";
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}