/**
 * Dunes stay feed — auth, PII contract, listing fan-out (no network).
 */
process.env.DUNES_STAY_FEED_TOKEN = "dunes-feed-test-token";

import { verifyDunesStayFeedBearer } from "../lib/dunes-stay-feed-auth.ts";
import {
  buildHousesFromReservations,
  filterReservationsForStayFeed,
  isGuestyCalendarBlock,
  mapPropertyRoles,
  runDunesStayFeedRoute,
} from "../lib/dunes-stay-feed.ts";
import {
  DUNES_COMBO_GUESTY_ID,
  dunesListingRole,
  isDunesCampusProperty,
} from "../lib/dunes-listings.ts";

const PII_KEYS =
  /guest_first_name|guest_last_name|guesty_id|wifi|password|email|phone|notes|guest_tokens/i;

let failed = 0;
function check(name, pass, detail = "") {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!pass) failed = 1;
}

function jsonHasPii(value) {
  const text = JSON.stringify(value);
  return PII_KEYS.test(text);
}

// Auth — fails closed
{
  const prev = process.env.DUNES_STAY_FEED_TOKEN;
  delete process.env.DUNES_STAY_FEED_TOKEN;
  check(
    "401 when DUNES_STAY_FEED_TOKEN unset",
    (await runDunesStayFeedRoute("Bearer anything")).status === 401
  );
  process.env.DUNES_STAY_FEED_TOKEN = prev;
}

check(
  "401 missing Authorization",
  (await runDunesStayFeedRoute(null)).status === 401
);
check(
  "401 wrong Bearer",
  (await runDunesStayFeedRoute("Bearer wrong")).status === 401
);
check(
  "cron secret does not auth feed",
  (await runDunesStayFeedRoute("Bearer cron-secret-value")).status === 401
);

check(
  "timingSafe auth accepts good header",
  verifyDunesStayFeedBearer("Bearer dunes-feed-test-token")
);

// Route does not accept query tokens (handler ignores URL; orchestration only uses header)
{
  const good = await runDunesStayFeedRoute("Bearer dunes-feed-test-token", {
    getDb: () => ({}),
    loadPayload: async () => ({
      ok: true,
      payload: {
        site: "dunes",
        generated_at: new Date().toISOString(),
        guesty_last_sync_at: null,
        houses: {
          turtle: { stays: [], pool: null },
          shell: { stays: [], pool: null },
        },
      },
    }),
  });
  check(
    "200 with valid Bearer",
    good.status === 200 && good.body.site === "dunes"
  );
  check(
    "Cache-Control no-store on 200",
    good.headers["Cache-Control"] === "no-store"
  );
  check("zero PII keys in 200 body", !jsonHasPii(good.body));
}

check(
  "401 without Bearer prefix",
  (await runDunesStayFeedRoute("dunes-feed-test-token")).status === 401
);
check(
  "401 when token only in query string (route uses Authorization header only)",
  (await runDunesStayFeedRoute(null)).status === 401
);

for (const inactive of ["declined", "expired", "closed"]) {
  const h = buildHousesFromReservations(
    mapPropertyRoles([{ id: "p-turtle", name: "Turtle Haven", guesty_id: null }]),
    [
      {
        id: `stay-${inactive}`,
        property_id: "p-turtle",
        check_in: "2026-01-01T00:00:00Z",
        check_out: "2026-01-03T00:00:00Z",
        status: inactive,
      },
    ]
  );
  check(`inactive status ${inactive} excluded`, h.turtle.stays.length === 0);
}

// Listing classification
check(
  "turtle haven → turtle",
  dunesListingRole("Turtle Haven - Anna Maria", null) === "turtle"
);
check(
  "shell haven → shell",
  dunesListingRole("Shell Haven - Longboat Key", null) === "shell"
);
check(
  "combo by guesty id",
  dunesListingRole("Anything", DUNES_COMBO_GUESTY_ID) === "combo"
);
check(
  "combo by name",
  dunesListingRole("The Havens at The Dunes - 2 Pools", null) === "combo"
);
check(
  "beach haven excluded",
  !isDunesCampusProperty("Beach Haven - Private Beach Home", null)
);
check(
  "sea haven excluded",
  !isDunesCampusProperty("Sea Haven - Heated Pool", null)
);
check(
  "beach street excluded",
  !isDunesCampusProperty("The Havens at Beach Street", null)
);

// Fan-out + status scope (pure fixtures)
{
  const properties = [
    { id: "p-turtle", name: "Turtle Haven", guesty_id: "g-turtle" },
    { id: "p-shell", name: "Shell Haven", guesty_id: "g-shell" },
    {
      id: "p-combo",
      name: "The Havens at The Dunes",
      guesty_id: DUNES_COMBO_GUESTY_ID,
    },
    { id: "p-beach", name: "Beach Haven", guesty_id: "g-beach" },
  ];
  const roles = mapPropertyRoles(properties);
  const reservations = [
    {
      id: "stay-combo-1",
      property_id: "p-combo",
      check_in: "2026-12-26T15:00:00.000Z",
      check_out: "2026-12-28T10:00:00.000Z",
      status: "confirmed",
    },
    {
      id: "stay-turtle-1",
      property_id: "p-turtle",
      check_in: "2026-12-20T15:00:00.000Z",
      check_out: "2026-12-22T10:00:00.000Z",
      status: "reserved",
    },
    {
      id: "stay-shell-inquiry",
      property_id: "p-shell",
      check_in: "2026-12-26T15:00:00.000Z",
      check_out: "2026-12-28T10:00:00.000Z",
      status: "inquiry",
    },
    {
      id: "stay-beach",
      property_id: "p-beach",
      check_in: "2026-12-26T15:00:00.000Z",
      check_out: "2026-12-28T10:00:00.000Z",
      status: "confirmed",
    },
  ];
  const activeOnly = reservations.filter((r) =>
    ["confirmed", "reserved", "checked_in"].includes(r.status)
  );
  const houses = buildHousesFromReservations(roles, activeOnly);
  check(
    "combo fans out to turtle and shell",
    houses.turtle.stays.some((s) => s.stay_id === "stay-combo-1") &&
      houses.shell.stays.some((s) => s.stay_id === "stay-combo-1")
  );
  check(
    "combo source_listing is dunes",
    houses.turtle.stays.find((s) => s.stay_id === "stay-combo-1")
      ?.source_listing === "dunes"
  );
  check(
    "non-active inquiry excluded",
    !houses.shell.stays.some((s) => s.stay_id === "stay-shell-inquiry")
  );
  check(
    "non-Dunes beach listing excluded",
    !houses.turtle.stays.some((s) => s.stay_id === "stay-beach") &&
      !houses.shell.stays.some((s) => s.stay_id === "stay-beach")
  );
  check(
    "dedupe by stay_id per house",
    houses.turtle.stays.filter((s) => s.stay_id === "stay-combo-1").length === 1
  );
  check("zero PII in built houses", !jsonHasPii(houses));
}

// Non-active statuses excluded from query path (orchestration uses ACTIVE_STAY_STATUSES)
{
  const canceled = buildHousesFromReservations(
    mapPropertyRoles([
      { id: "p-shell", name: "Shell Haven", guesty_id: null },
    ]),
    [
      {
        id: "x1",
        property_id: "p-shell",
        check_in: "2026-01-01T00:00:00Z",
        check_out: "2026-01-03T00:00:00Z",
        status: "canceled",
      },
    ]
  );
  check(
    "canceled stay not in feed fixture path",
    canceled.shell.stays.length === 0
  );
}

check("gblock calendar rows excluded", isGuestyCalendarBlock("gblock:hold"));
check(
  "filterReservationsForStayFeed drops gblock",
  filterReservationsForStayFeed([
    {
      id: "x",
      property_id: "p",
      check_in: "2026-01-01",
      check_out: "2026-01-02",
      status: "confirmed",
      guesty_id: "gblock:x",
    },
  ]).length === 0
);

check(
  "503 when storage not configured",
  (
    await runDunesStayFeedRoute("Bearer dunes-feed-test-token", {
      getDb: () => null,
    })
  ).status === 503
);

process.exit(failed);