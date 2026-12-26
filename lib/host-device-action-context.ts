import type { NowPlaying } from "./tv-now-playing.ts";
import type { TvDeviceRow } from "./tv.ts";
import type { SonosZoneKind } from "./sonos-policy.ts";
import type { DeviceKind } from "./host-device-action.ts";

/** Live fleet slice for server-side device-action policy (F-7661). */
export type HostDeviceFleetContext = {
  tvById: Map<string, TvDeviceRow>;
  /** Configured Sonos registry ids (+ fleet proxy when any speaker is live). */
  sonosIds: Set<string>;
  sonosZoneById: Map<string, SonosZoneKind>;
  sonosHardwareIdByDeviceId: Map<string, string>;
};

export function hostDeviceFleetFromTvRows(
  devices: TvDeviceRow[],
  sonos?: {
    sonosIds: Set<string>;
    zoneByDeviceId: Map<string, SonosZoneKind>;
    sonosIdByDeviceId: Map<string, string>;
  }
): HostDeviceFleetContext {
  return {
    tvById: new Map(devices.map((d) => [d.id, d])),
    sonosIds: sonos?.sonosIds ?? new Set(),
    sonosZoneById: sonos?.zoneByDeviceId ?? new Map(),
    sonosHardwareIdByDeviceId: sonos?.sonosIdByDeviceId ?? new Map(),
  };
}

export type ServerDeviceActionContext = {
  deviceKind: DeviceKind;
  deviceId: string;
  action: string;
  occupied: boolean | null;
  streaming: boolean;
  sonosZone: SonosZoneKind;
  nowPlayingLine: string;
};

/**
 * Occupied/streaming/zone from server only. Sonos zone stays indoor until
 * labeled inventory exists (fail closed on outdoor caps without server label).
 */
export function serverStreamingFromNowPlaying(
  now: NowPlaying | undefined,
  occupied: boolean | null
): boolean {
  if (occupied !== true) return false;
  if (!now) return false;
  if (now.mode === "guest") return true;
  const h = now.headline.toLowerCase();
  return (
    h.includes("netflix") ||
    h.includes("disney") ||
    h.includes("hulu") ||
    h.includes("hdmi") ||
    h.includes("streaming")
  );
}

export function resolveServerDeviceActionContext(
  deviceKind: DeviceKind,
  deviceId: string,
  action: string,
  fleet: HostDeviceFleetContext,
  nowPlayingByDevice: Map<string, NowPlaying>
):
  | { ok: true; ctx: ServerDeviceActionContext }
  | { ok: false; status: 404; auditResult: "rejected_device_not_in_fleet" }
  | { ok: false; status: 400; auditResult: "rejected_device_context_unavailable" } {
  if (deviceKind === "tv") {
    const tv = fleet.tvById.get(deviceId);
    if (!tv) {
      return { ok: false, status: 404, auditResult: "rejected_device_not_in_fleet" };
    }
    const now = nowPlayingByDevice.get(tv.id);
    const occupied = tv.occupied ?? null;
    return {
      ok: true,
      ctx: {
        deviceKind,
        deviceId,
        action,
        occupied,
        streaming: serverStreamingFromNowPlaying(now, occupied),
        sonosZone: "indoor",
        nowPlayingLine: now?.headline?.slice(0, 200) ?? "Active guest session",
      },
    };
  }
  if (deviceKind === "sonos") {
    if (!fleet.sonosIds.has(deviceId)) {
      return { ok: false, status: 404, auditResult: "rejected_device_not_in_fleet" };
    }
    const zone = fleet.sonosZoneById.get(deviceId) ?? "indoor";
    return {
      ok: true,
      ctx: {
        deviceKind,
        deviceId,
        action,
        occupied: null,
        streaming: false,
        sonosZone: zone,
        nowPlayingLine: "",
      },
    };
  }
  return {
    ok: false,
    status: 400,
    auditResult: "rejected_device_context_unavailable",
  };
}