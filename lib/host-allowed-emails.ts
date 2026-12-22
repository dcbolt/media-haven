import { supabaseAdmin } from "./supabase.ts";

/** Cookie identity for verified shared access-code login (`app/host/login/page.tsx`). */
export const HOST_ACCESS_CODE_SESSION_ACTOR = "access code";

/**
 * Device-action RBAC: access-code sessions pass; email sessions must be allowlisted.
 * Non-email, non-access-code actors fail closed.
 */
export async function isAuthorizedHostDeviceActor(
  actor: string
): Promise<boolean> {
  const trimmed = actor.trim();
  if (!trimmed) return false;
  if (trimmed === HOST_ACCESS_CODE_SESSION_ACTOR) return true;
  if (!trimmed.includes("@")) return false;
  return isAllowedHostEmail(trimmed);
}

/** RBAC allowlist for host staff actions (env or app_config). */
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