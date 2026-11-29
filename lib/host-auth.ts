import { cookies } from "next/headers";
import { supabaseAdmin } from "./supabase";
import { verifyHostAccessCode, isCustomHostAccessCode } from "./host-access-code";
import {
  buildHostSessionCookieValue,
  verifyHostSessionCookie,
} from "./host-session-cookie";

/**
 * Minimal host gate until Supabase Auth is wired up (needs a live Supabase
 * project). One shared access code exchanged for a signed cookie.
 */

const COOKIE_NAME = "fh_host";

export { verifyHostSessionCookie, buildHostSessionCookieValue };

export async function isCustomAccessCode(): Promise<boolean> {
  return isCustomHostAccessCode();
}

export async function verifyAccessCode(code: string): Promise<boolean> {
  return verifyHostAccessCode(code);
}

/** The signed-in identity, or null when not authenticated. */
export async function hostIdentity(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(COOKIE_NAME)?.value ?? "";
  return verifyHostSessionCookie(value);
}

export async function isHostAuthenticated(): Promise<boolean> {
  return (await hostIdentity()) !== null;
}

export const HOST_COOKIE_NAME = COOKIE_NAME;

export async function isAllowedHostEmail(email: string): Promise<boolean> {
  const norm = email.trim().toLowerCase();
  if (!norm) return false;
  let raw = "";
  const db = supabaseAdmin();
  if (db) {
    try {
      const { data } = await db
        .from("app_config")
        .select("value")
        .eq("key", "host_allowed_emails")
        .maybeSingle();
      raw = data?.value ?? "";
    } catch {
      // table missing — fall through to env
    }
  }
  if (!raw) raw = process.env.HOST_ALLOWED_EMAILS ?? "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(norm);
}

export async function issueHostCookie(identity: string): Promise<{
  name: string;
  value: string;
  options: {
    httpOnly: boolean;
    sameSite: "lax";
    secure: boolean;
    maxAge: number;
    path: string;
  };
}> {
  return {
    name: COOKIE_NAME,
    value: await buildHostSessionCookieValue(identity),
    options: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 12,
      path: "/",
    },
  };
}
