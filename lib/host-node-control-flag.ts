import { supabaseAdmin } from "./supabase.ts";

const CONFIG_KEY = "host_node_control_enabled";

let cached: { value: boolean; at: number } | null = null;

/**
 * Server-side gate for host-initiated TV / Sonos / climate commands. Off by
 * default until the Dunes node command path is live and Devin flips app_config.
 */
export async function isHostNodeControlEnabled(): Promise<boolean> {
  if (cached && Date.now() - cached.at < 30_000) return cached.value;

  let on = false;
  const env = (process.env.HOST_NODE_CONTROL_ENABLED ?? "").trim().toLowerCase();
  if (env === "1" || env === "true" || env === "yes") on = true;

  const db = supabaseAdmin();
  if (db && !on) {
    try {
      const { data } = await db
        .from("app_config")
        .select("value")
        .eq("key", CONFIG_KEY)
        .maybeSingle();
      const v = data?.value?.trim().toLowerCase();
      on = v === "1" || v === "true" || v === "yes";
    } catch {
      // table missing — stay off
    }
  }

  cached = { value: on, at: Date.now() };
  return on;
}

/** Pin for unit tests (null = live probe). */
export function pinHostNodeControlForTests(
  value: boolean | null
): void {
  if (value === null) {
    cached = null;
    return;
  }
  cached = { value, at: Date.now() };
}

export const HOST_NODE_CONTROL_CONFIG_KEY = CONFIG_KEY;