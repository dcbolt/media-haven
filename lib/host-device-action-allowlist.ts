import type { DeviceKind } from "./host-device-action.ts";

const TV_ACTIONS = new Set([
  "power_off",
  "power_on",
  "input_change",
  "launch_signage",
]);

const SONOS_ACTIONS = new Set([
  "set_volume",
  "volume",
  "pause",
  "pause_all",
  "mute",
  "group",
  "ungroup",
]);

export const HOST_DEVICE_ACTION_ALLOWLIST: Record<DeviceKind, ReadonlySet<string>> = {
  tv: TV_ACTIONS,
  sonos: SONOS_ACTIONS,
  climate: new Set(),
};

export function isAllowedHostDeviceAction(
  deviceKind: DeviceKind,
  action: string
): boolean {
  return HOST_DEVICE_ACTION_ALLOWLIST[deviceKind].has(action);
}

export const HOST_DEVICE_DESTRUCTIVE_ACTIONS = new Set([
  "power_off",
  "power_on",
  "input_change",
  "launch_signage",
  "pause",
  "pause_all",
  "group",
  "ungroup",
]);