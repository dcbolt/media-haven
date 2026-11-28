/** Dunes Sonos host policy (Devin 2026-11-28). */

export const SONOS_DAY_MAX_VOLUME = 60;
export const SONOS_QUIET_MAX_VOLUME = 25;
export const SONOS_OUTDOOR_QUIET_MAX_VOLUME = 15;

const QUIET_START_HOUR = 22; // 10 PM
const QUIET_END_HOUR = 8; // 8 AM
export const SONOS_QUIET_TZ = "America/New_York";

export type SonosZoneKind = "indoor" | "outdoor";

/** Hour in 0–23 for `at` interpreted in America/New_York. */
export function easternHour(at: Date): number {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: SONOS_QUIET_TZ,
    hour: "numeric",
    hour12: false,
  });
  return Number(fmt.format(at));
}

export function isSonosQuietHours(at: Date): boolean {
  const h = easternHour(at);
  return h >= QUIET_START_HOUR || h < QUIET_END_HOUR;
}

export function sonosVolumeCap(
  zone: SonosZoneKind,
  at: Date
): number {
  if (isSonosQuietHours(at)) {
    return zone === "outdoor"
      ? SONOS_OUTDOOR_QUIET_MAX_VOLUME
      : SONOS_QUIET_MAX_VOLUME;
  }
  return SONOS_DAY_MAX_VOLUME;
}

export function sonosVolumeAllowed(
  requested: number,
  zone: SonosZoneKind,
  at: Date
): { ok: true } | { ok: false; cap: number; reason: string } {
  const cap = sonosVolumeCap(zone, at);
  if (!Number.isFinite(requested) || requested < 0 || requested > 100) {
    return { ok: false, cap, reason: "invalid_volume" };
  }
  if (requested > cap) {
    return {
      ok: false,
      cap,
      reason: isSonosQuietHours(at) ? "quiet_hours_cap" : "day_cap",
    };
  }
  return { ok: true };
}

export function sonosQuietHoursLabel(): string {
  return "10 PM–8 AM ET";
}

export function nextSonosQuietHoursChange(at: Date): "quieter_at_10pm" | "louder_at_8am" {
  const h = easternHour(at);
  if (h >= QUIET_END_HOUR && h < QUIET_START_HOUR) {
    return "quieter_at_10pm";
  }
  return "louder_at_8am";
}