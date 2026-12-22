import { supabaseAdmin } from "./supabase.ts";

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