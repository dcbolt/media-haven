/** Allowed values stored in tv_devices.power_state (migration 0029). */
export const TV_POWER_STATES = ["on", "standby", "unknown"] as const;
export type TvPowerState = (typeof TV_POWER_STATES)[number];

export const POWER_FRESH_MS = 10 * 60_000;

export type PowerFields = {
  power_state?: TvPowerState | null;
  power_at?: string | null;
};

export function parseTvPowerState(v: unknown): TvPowerState | null {
  return v === "on" || v === "standby" || v === "unknown" ? v : null;
}

/**
 * "Powered off" = standby report fresh within POWER_FRESH_MS (Phase A host UI).
 */
export function isPoweredOff(tv: PowerFields, now: number = Date.now()): boolean {
  if (tv.power_state !== "standby" || !tv.power_at) return false;
  const at = new Date(tv.power_at).getTime();
  if (!Number.isFinite(at)) return false;
  const age = now - at;
  return age >= -60_000 && age < POWER_FRESH_MS;
}