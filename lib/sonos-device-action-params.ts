import type { SonosZoneKind } from "./sonos-policy.ts";
import { DUNES_SONOS_FLEET_PROXY_ID } from "../data/sonos-dunes-fleet.ts";

/** Fleet-wide Sonos proxy: no per-device volume (use room ids). */
export const SONOS_FLEET_PROXY_ACTIONS = new Set([
  "pause_all",
  "group",
  "ungroup",
  "mute",
]);

function strictFiniteNumber(raw: unknown): raw is number {
  return typeof raw === "number" && Number.isFinite(raw);
}

export function parseStrictSonosVolume(
  params: Record<string, unknown> | undefined
):
  | { ok: true; volume: number }
  | { ok: false; error: string } {
  const p = params ?? {};
  const hasVolume = Object.prototype.hasOwnProperty.call(p, "volume");
  const hasLevel = Object.prototype.hasOwnProperty.call(p, "level");
  if (hasVolume && hasLevel) {
    return { ok: false, error: "conflicting_volume_params" };
  }
  const raw = hasVolume ? p.volume : hasLevel ? p.level : undefined;
  if (raw === undefined) return { ok: false, error: "missing_volume" };
  if (!strictFiniteNumber(raw)) {
    return { ok: false, error: "invalid_volume" };
  }
  return { ok: true, volume: Math.round(raw) };
}

export function sonosVolumeFromParams(
  params: Record<string, unknown> | undefined
): number | null {
  const parsed = parseStrictSonosVolume(params);
  return parsed.ok ? parsed.volume : null;
}

export type NormalizedSonosParams =
  | {
      ok: true;
      params: Record<string, unknown>;
      zoneOverride?: SonosZoneKind;
    }
  | { ok: false; error: string; auditResult: string };

export function normalizeSonosDeviceActionParams(input: {
  deviceId: string;
  action: string;
  params?: Record<string, unknown>;
}): NormalizedSonosParams {
  const action = input.action;
  const raw = input.params ?? {};
  const proxy = input.deviceId === DUNES_SONOS_FLEET_PROXY_ID;

  if (action === "set_volume" || action === "volume") {
    if (proxy) {
      return {
        ok: false,
        error: "fleet_proxy_volume_forbidden",
        auditResult: "rejected_fleet_proxy_volume",
      };
    }
    const vol = parseStrictSonosVolume(raw);
    if (!vol.ok) {
      return {
        ok: false,
        error: vol.error,
        auditResult: `rejected_${vol.error}`,
      };
    }
    return { ok: true, params: { volume: vol.volume } };
  }

  if (proxy && !SONOS_FLEET_PROXY_ACTIONS.has(action)) {
    return {
      ok: false,
      error: "fleet_proxy_action_forbidden",
      auditResult: "rejected_fleet_proxy_action",
    };
  }

  if (action === "mute") {
    const keys = Object.keys(raw);
    if (keys.length === 0) return { ok: true, params: {} };
    if (keys.length === 1 && keys[0] === "zone") {
      const z = raw.zone;
      if (z === "indoor" || z === "outdoor") {
        return { ok: true, params: { zone: z }, zoneOverride: z };
      }
    }
    return {
      ok: false,
      error: "invalid_sonos_params",
      auditResult: "rejected_invalid_sonos_params",
    };
  }

  const emptyActions = new Set(["pause", "pause_all", "group", "ungroup"]);
  if (emptyActions.has(action)) {
    if (Object.keys(raw).length > 0) {
      return {
        ok: false,
        error: "invalid_sonos_params",
        auditResult: "rejected_invalid_sonos_params",
      };
    }
    return { ok: true, params: {} };
  }

  return {
    ok: false,
    error: "invalid_sonos_params",
    auditResult: "rejected_invalid_sonos_params",
  };
}