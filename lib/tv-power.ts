/**
 * "Powered off" = the site node reached the TV and it reported standby
 * (Roku ECP PowerMode Ready / DisplayOff), and that report is fresh.
 * Reports key on the Roku serial, never an IP. TVs that don't answer keep
 * their normal Offline / Stale status — off is not an incident.
 */
export const POWER_FRESH_MS = 10 * 60_000;

export type PowerFields = {
  power_state?: "on" | "standby" | null;
  power_at?: string | null;
};

export function isPoweredOff(tv: PowerFields, now: number = Date.now()): boolean {
  if (tv.power_state !== "standby" || !tv.power_at) return false;
  const at = new Date(tv.power_at).getTime();
  if (!Number.isFinite(at)) return false;
  const age = now - at;
  return age >= -60_000 && age < POWER_FRESH_MS;
}
