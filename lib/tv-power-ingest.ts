import { supabaseAdmin } from "./supabase.ts";

/** Persist node-reported power for a paired TV row. Service-role only. */
export async function updateTvDevicePower(input: {
  deviceId: string;
  powerState: "on" | "standby" | "unknown";
  powerAt: string;
}): Promise<"ok" | "missing" | "schema" | "error"> {
  const db = supabaseAdmin();
  if (!db) return "error";

  const { data, error } = await db
    .from("tv_devices")
    .update({
      power_state: input.powerState,
      power_at: input.powerAt,
    })
    .eq("id", input.deviceId)
    .select("id");

  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (
      msg.includes("power_state") ||
      msg.includes("power_at") ||
      error.code === "42703"
    ) {
      return "schema";
    }
    return "error";
  }
  if (!data?.length) return "missing";
  return "ok";
}