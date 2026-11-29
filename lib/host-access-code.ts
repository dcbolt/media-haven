import { createHmac, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "./supabase.ts";

let cached: { value: string; at: number } | null = null;

export async function hostAccessCode(): Promise<string> {
  if (cached && Date.now() - cached.at < 60_000) return cached.value;
  let code = "";
  const db = supabaseAdmin();
  if (db) {
    try {
      const { data } = await db
        .from("app_config")
        .select("value")
        .eq("key", "host_access_code")
        .maybeSingle();
      code = data?.value?.trim() ?? "";
    } catch {
      // table not migrated yet — fall through to env/demo
    }
  }
  if (!code) code = (process.env.HOST_ACCESS_CODE || "demo").trim();
  cached = { value: code, at: Date.now() };
  return code;
}

export async function hostSessionSign(value: string): Promise<string> {
  return createHmac("sha256", `fh-host-${await hostAccessCode()}`)
    .update(value)
    .digest("hex");
}

export async function verifyHostAccessCode(code: string): Promise<boolean> {
  const expected = Buffer.from(await hostAccessCode());
  const given = Buffer.from(code.trim());
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function isCustomHostAccessCode(): Promise<boolean> {
  return (await hostAccessCode()) !== "demo";
}