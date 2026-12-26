/**
 * HUD per-property row. Pure function, no database, no guest fields.
 */
import { propertyTonightRows } from "../lib/host-property-status.ts";

const now = new Date("2026-08-01T18:00:00.000Z");
const dunes = "11111111-1111-4111-8111-111111111111";
const sea = "22222222-2222-4222-8222-222222222222";

const rows = propertyTonightRows({
  now,
  properties: [
    { id: dunes, name: "The Dunes - House" },
    { id: sea, name: "Sea Haven" },
  ],
  reservations: [
    {
      propertyName: "The Dunes",
      checkIn: "2026-07-30T20:00:00.000Z",
      checkOut: "2026-08-04T15:00:00.000Z",
    },
    {
      propertyName: "Sea Haven",
      checkIn: "2026-08-01T20:00:00.000Z",
      checkOut: "2026-08-01T15:00:00.000Z",
    },
  ],
  devices: [
    { propertyId: dunes, lastSeen: "2026-08-01T17:59:30.000Z" },
    { propertyId: dunes, lastSeen: "2026-07-01T00:00:00.000Z" },
  ],
  turnoverNames: [],
});

let failed = 0;
function check(name, pass, detail = "") {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!pass) failed += 1;
}

const byName = Object.fromEntries(rows.map((row) => [row.name, row]));
check("signage name strips the suffix", byName["The Dunes"]?.tonight === "Rented");
check(
  "screen counts use last-seen",
  byName["The Dunes"]?.screensOnline === 1 && byName["The Dunes"]?.screensTotal === 2
);
check(
  "same-day arrival and departure is a turnover",
  byName["Sea Haven"]?.tonight === "Turnover" &&
    byName["Sea Haven"]?.today === "Check-in and check-out"
);
check("row has no guest field", !JSON.stringify(rows).includes("guest"));
check("open when nothing covers tonight", (() => {
  const open = propertyTonightRows({
    now,
    properties: [{ id: sea, name: "Sea Haven" }],
    reservations: [],
    devices: [],
    turnoverNames: [],
  });
  return open[0]?.tonight === "Open" && open[0]?.today === "—";
})());

if (failed) process.exit(1);
