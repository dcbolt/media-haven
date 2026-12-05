/**
 * Per-property HUD row. Built only from reservations, properties, and TV
 * last-seen already loaded by the host dashboard — no extra Guesty client.
 *
 * Names use the same "Listing - subtitle" cut as signageName, without a
 * custom display-name override (this load only has the property name).
 */

export interface StatusProperty {
  id: string;
  name: string;
}

export interface StatusReservation {
  propertyName: string;
  checkIn: string;
  checkOut: string;
}

export interface StatusDevice {
  propertyId: string | null;
  lastSeen: string;
}

export type TonightLabel = "Rented" | "Open" | "Turnover";

export interface PropertyTonightRow {
  id: string;
  name: string;
  tonight: TonightLabel;
  screensOnline: number;
  screensTotal: number;
  today: string;
}

const ONLINE_MS = 90_000;

function shortName(name: string): string {
  return name.split(/\s+[-–—]\s+/)[0].trim() || name;
}

function placeKey(name: string): string {
  return shortName(name).toLowerCase();
}

function ymd(iso: string): string {
  return iso.slice(0, 10);
}

export function propertyTonightRows(input: {
  now: Date;
  properties: StatusProperty[];
  reservations: StatusReservation[];
  devices: StatusDevice[];
  turnoverNames: string[];
}): PropertyTonightRow[] {
  const today = input.now.toISOString().slice(0, 10);
  const nowMs = input.now.getTime();
  const turnovers = new Set(input.turnoverNames.map(placeKey));

  return [...input.properties]
    .sort((a, b) => placeKey(a.name).localeCompare(placeKey(b.name)))
    .map((property) => {
      const key = placeKey(property.name);
      const stays = input.reservations.filter((row) => placeKey(row.propertyName) === key);
      const coversTonight = stays.some(
        (row) => new Date(row.checkIn).getTime() <= nowMs && new Date(row.checkOut).getTime() > nowMs
      );
      const checkInToday = stays.some((row) => ymd(row.checkIn) === today);
      const checkOutToday = stays.some((row) => ymd(row.checkOut) === today);
      const turnover = turnovers.has(key) || (checkInToday && checkOutToday);
      const screens = input.devices.filter((device) => device.propertyId === property.id);
      const screensOnline = screens.filter(
        (device) => nowMs - new Date(device.lastSeen).getTime() < ONLINE_MS
      ).length;
      let todayNote = "—";
      if (checkInToday && checkOutToday) todayNote = "Check-in and check-out";
      else if (checkInToday) todayNote = "Check-in";
      else if (checkOutToday) todayNote = "Check-out";
      return {
        id: property.id,
        name: shortName(property.name),
        tonight: turnover ? "Turnover" : coversTonight ? "Rented" : "Open",
        screensOnline,
        screensTotal: screens.length,
        today: todayNote,
      };
    });
}
