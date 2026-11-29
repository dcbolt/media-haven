import { timingSafeEqual } from "crypto";
import { hostSessionSign } from "./host-access-code.ts";

function b64url(s: string): string {
  return Buffer.from(s, "utf8").toString("base64url");
}
function fromB64url(s: string): string {
  try {
    return Buffer.from(s, "base64url").toString("utf8");
  } catch {
    return "";
  }
}

/** Verify a raw fh_host cookie value (for tests and route guards). */
export async function verifyHostSessionCookie(
  cookieValue: string
): Promise<string | null> {
  const value = cookieValue.trim();
  const dot = value.indexOf(".");
  if (dot <= 0) return null;
  const id = fromB64url(value.slice(0, dot));
  if (!id) return null;
  const expected = Buffer.from(await hostSessionSign(`host-session-v1:${id}`));
  const given = Buffer.from(value.slice(dot + 1));
  return expected.length === given.length && timingSafeEqual(expected, given)
    ? id
    : null;
}

export async function buildHostSessionCookieValue(
  identity: string
): Promise<string> {
  const id = identity.trim().slice(0, 120) || "host";
  return `${b64url(id)}.${await hostSessionSign(`host-session-v1:${id}`)}`;
}