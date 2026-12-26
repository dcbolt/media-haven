import type { SonosFleetEntry } from "@/lib/sonos-fleet-registry";

/**
 * Dunes Sonos fleet registry (CR-MH-2026-12-22-02).
 *
 * Drop verified `sonosId` values from NR-DUNES-2026-12-22-01 into this file
 * (one commit; no fake RINCON ids). Until then, `sonosId: null` keeps API
 * device actions fail-closed for those speakers.
 */
export const DUNES_SONOS_FLEET: SonosFleetEntry[] = [
  {
    id: "dunes-sonos-1",
    sonosId: null,
    house: "turtle",
    room: "Turtle downstairs",
    zone: "indoor",
    label: "Turtle downstairs",
    meta: "Living · eARC group",
    sampleVolume: 32,
  },
  {
    id: "dunes-sonos-2",
    sonosId: null,
    house: "turtle",
    room: "Turtle upstairs",
    zone: "indoor",
    label: "Turtle upstairs",
    meta: "Living · eARC group",
    sampleVolume: 18,
  },
  {
    id: "dunes-sonos-3",
    sonosId: null,
    house: "shell",
    room: "Shell living",
    zone: "indoor",
    label: "Shell living",
    meta: "Living · eARC group",
    sampleVolume: 0,
  },
  {
    id: "dunes-sonos-4",
    sonosId: null,
    house: "dunes",
    room: "Outdoor",
    zone: "outdoor",
    label: "Outdoor (unconfigured)",
    meta: "Awaiting NR-DUNES inventory",
    sampleVolume: 0,
  },
  {
    id: "dunes-sonos-5",
    sonosId: null,
    house: "dunes",
    room: "Unlabeled 5",
    zone: "indoor",
    label: "Unlabeled 5",
    meta: "Awaiting room label",
    sampleVolume: 10,
  },
  {
    id: "dunes-sonos-6",
    sonosId: null,
    house: "dunes",
    room: "Unlabeled 6",
    zone: "indoor",
    label: "Unlabeled 6",
    meta: "Awaiting room label",
    sampleVolume: 10,
  },
  {
    id: "dunes-sonos-7",
    sonosId: null,
    house: "dunes",
    room: "Unlabeled 7",
    zone: "indoor",
    label: "Unlabeled 7",
    meta: "Awaiting room label",
    sampleVolume: 10,
  },
  {
    id: "dunes-sonos-8",
    sonosId: null,
    house: "dunes",
    room: "Unlabeled 8",
    zone: "indoor",
    label: "Unlabeled 8",
    meta: "Offline at last inventory",
    sampleVolume: 0,
    offline: true,
  },
];

/** Host UI + fleet-wide Sonos actions (pause_all, group) use this proxy id. */
export const DUNES_SONOS_FLEET_PROXY_ID = "__dunes_sonos_fleet__";