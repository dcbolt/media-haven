import type { NowPlaying } from "./tv-now-playing.ts";
import type { TvDeviceRow } from "./tv.ts";
import type { SonosZoneKind } from "./sonos-policy.ts";
import type { DeviceKind } from "./host-device-action.ts";

/** Live fleet slice for server-side device-action policy (F-7661). */
export type HostDeviceFleetContext = {
  tvById: Map<string, TvDeviceRow>;
  /** Empty until node Sonos inventory sync — Sonos actions fail closed. */
  sonosIds: Set<string>;
};

export function hostDeviceFleetFromTvRows(
  devices: TvDeviceRow[]
): HostDeviceFleetContext {
  return {
    tvById: new Map(devices.map((d) => [d.id, d])),
    sonosIds: new Set(),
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
    return {
      ok: true,
      ctx: {
        deviceKind,
        deviceId,
        action,
        occupied: null,
        streaming: false,
        sonosZone: "indoor",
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