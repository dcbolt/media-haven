import type { SonosZoneKind } from "./sonos-policy.ts";

export type SonosHouse = "turtle" | "shell" | "dunes" | "unknown";

export type SonosFleetEntry = {
  /** Stable host/API device id (not the RINCON uuid until configured). */
  id: string;
  /** Sonos hardware id; null = unconfigured (commands fail-closed). */
  sonosId: string | null;
  house: SonosHouse;
  room: string;
  zone: SonosZoneKind;
  label: string;
  meta?: string;
  offline?: boolean;
  sampleVolume?: number;
};

export type SonosFleetRegistry = {
  entries: SonosFleetEntry[];
  proxyId: string;
};

export function sonosEntryConfigured(e: SonosFleetEntry): boolean {
  const sid = e.sonosId?.trim();
  return Boolean(sid && sid.length <= 128);
}

/** Strictest ET cap zone for fleet proxy (outdoor slot in registry → outdoor caps). */
export function sonosFleetRegistryStrictestZone(
  entries: SonosFleetEntry[]
): SonosZoneKind {
  if (entries.some((e) => e.zone === "outdoor")) return "outdoor";
  return "indoor";
}

export function buildSonosFleetAllowlist(
  registry: SonosFleetRegistry
): {
  sonosIds: Set<string>;
  zoneByDeviceId: Map<string, SonosZoneKind>;
  sonosIdByDeviceId: Map<string, string>;
} {
  const sonosIds = new Set<string>();
  const zoneByDeviceId = new Map<string, SonosZoneKind>();
  const sonosIdByDeviceId = new Map<string, string>();

  let anyConfigured = false;
  for (const e of registry.entries) {
    zoneByDeviceId.set(e.id, e.zone);
    if (sonosEntryConfigured(e)) {
      anyConfigured = true;
      sonosIds.add(e.id);
      sonosIdByDeviceId.set(e.id, e.sonosId!.trim());
    }
  }
  if (anyConfigured) {
    sonosIds.add(registry.proxyId);
    zoneByDeviceId.set(
      registry.proxyId,
      sonosFleetRegistryStrictestZone(registry.entries)
    );
  }
  return { sonosIds, zoneByDeviceId, sonosIdByDeviceId };
}

export function resolveSonosZoneForDevice(
  deviceId: string,
  zoneByDeviceId: Map<string, SonosZoneKind>
): SonosZoneKind {
  return zoneByDeviceId.get(deviceId) ?? "indoor";
}