/**
 * Dunes read-only ingest + stay-feed extensions (no network).
 */
process.env.DUNES_STAY_FEED_TOKEN = "dunes-feed-test-token";

import { verifyDunesStayFeedBearer } from "../lib/dunes-stay-feed-auth.ts";
import {
  filterReservationsForStayFeed,
  isGuestyCalendarBlock,
  runDunesStayFeedRoute,
} from "../lib/dunes-stay-feed.ts";
import {
  parsePoolStatusBody,
  poolPayloadHasRejectedKeys,
  runDunesPoolStatusPost,
} from "../lib/dunes-pool-telemetry.ts";
import {
  parseRokuStatusBody,
  runDunesRokuStatusPost,
  upsertRokuStatusReports,
} from "../lib/dunes-roku-status.ts";

const PII_KEYS =
  /guest_first_name|guest_last_name|guesty_id|wifi|password|email|phone|notes|guest_tokens|user_?agent|ip_address|lan_ip/i;

let failed = 0;
function check(name, pass, detail = "") {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!pass) failed = 1;
}

function jsonHasPii(value) {
  return PII_KEYS.test(JSON.stringify(value));
}

// gblock calendar blocks
check("gblock: prefix detected", isGuestyCalendarBlock("gblock:abc"));
check(
  "gblock rows filtered from stay feed input",
  filterReservationsForStayFeed([
    {
      id: "a",
      property_id: "p",
      check_in: "2026-01-01",
      check_out: "2026-01-02",
      status: "confirmed",
      guesty_id: "gblock:owner-hold",
    },
    {
      id: "b",
      property_id: "p",
      check_in: "2026-01-01",
      check_out: "2026-01-02",
      status: "confirmed",
      guesty_id: "real-guest",
    },
  ]).length === 1
);

// Stay feed backwards-compatible pool field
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
          turtle: {
            stays: [],
            pool: {
              controller_key: "omni-1",
              pool_temp_f: 82,
              spa_temp_f: null,
              air_temp_f: 75,
              pool_heater_on: false,
              spa_heater_on: false,
              pump_on: true,
              reported_at: new Date().toISOString(),
            },
          },
          shell: { stays: [], pool: null },
        },
      },
    }),
  });
  check("stay-feed 200 includes pool on turtle", good.status === 200);
  check(
    "stay-feed pool shape present",
    good.body.houses?.turtle?.pool?.controller_key === "omni-1"
  );
  check("stay-feed shell pool nullable", good.body.houses?.shell?.pool === null);
  check("stay-feed response has no PII keys", !jsonHasPii(good.body));
}

// Roku POST auth + validation
check(
  "roku 401 missing token",
  (await runDunesRokuStatusPost(null, {})).status === 401
);
check(
  "roku 401 wrong bearer",
  (await runDunesRokuStatusPost("Bearer nope", {})).status === 401
);
check(
  "roku 400 invalid body",
  (await runDunesRokuStatusPost("Bearer dunes-feed-test-token", { ip: "10.0.0.1" }))
    .status === 400
);

const parsedRoku = parseRokuStatusBody({
  devices: [
    {
      house: "turtle",
      room: "living",
      device_key: "ultra-living",
      power_state: "PowerOn",
      active_app: "netflix",
      player_state: "play",
      reported_at: "2026-12-26T12:00:00.000Z",
    },
  ],
});
check("roku parse ok", parsedRoku.ok === true);

{
  const calls = [];
  const mockDb = {
    from(table) {
      const api = {
        select() {
          return api;
        },
        eq() {
          return api;
        },
        maybeSingle: async () => ({ data: null, error: null }),
        upsert: async (row) => {
          calls.push({ table, op: "upsert", row });
          return { error: null };
        },
        insert: async (row) => {
          calls.push({ table, op: "insert", row });
          return { error: null };
        },
      };
      return api;
    },
  };
  const up = await upsertRokuStatusReports(mockDb, parsedRoku.devices);
  check("roku upsert mock ok", up.ok === true);
  check(
    "roku history appended on first report",
    calls.some((c) => c.table === "dunes_roku_history" && c.op === "insert")
  );
}

check(
  "roku 200 with bearer + mock db",
  (
    await runDunesRokuStatusPost("Bearer dunes-feed-test-token", {
      devices: [
        {
          house: "shell",
          room: "bedroom-1",
          device_key: "roku-b1",
          power_state: "Ready",
          reported_at: "2026-12-26T12:00:00.000Z",
        },
      ],
    }, {
      getDb: () => ({
        from() {
          const chain = {
            select: () => chain,
            eq: () => chain,
            maybeSingle: async () => ({ data: null, error: null }),
            upsert: async () => ({ error: null }),
            insert: async () => ({ error: null }),
          };
          return chain;
        },
      }),
    })
  ).status === 200
);

// Pool POST auth + rejects control / IP keys
check(
  "pool 401",
  (await runDunesPoolStatusPost("Bearer wrong", {})).status === 401
);
check(
  "CONTROL_KEYS does not match controller_key",
  !poolPayloadHasRejectedKeys({ controller_key: "omni-turtle" })
);
const omniBody = {
  house: "turtle",
  controller_key: "omni-turtle",
  pool_temp_f: 80,
  reported_at: "2026-12-26T12:00:00.000Z",
};
check(
  "pool parse accepts controller_key omni-turtle",
  parsePoolStatusBody(omniBody).ok === true
);
check(
  "pool rejects lan ip field",
  parsePoolStatusBody({ house: "turtle", lan_ip: "192.168.1.1", reported_at: "2026-12-26T12:00:00.000Z" }).ok ===
    false
);
for (const bad of [
  { control: true },
  { control_mode: "heat" },
  { set_pool_temp: 90 },
  { writes: true },
]) {
  check(
    `pool rejects forbidden key ${Object.keys(bad)[0]}`,
    parsePoolStatusBody({
      house: "turtle",
      reported_at: "2026-12-26T12:00:00.000Z",
      ...bad,
    }).ok === false
  );
}
check(
  "pool rejects nested control key",
  parsePoolStatusBody({
    house: "turtle",
    reported_at: "2026-12-26T12:00:00.000Z",
    meta: { control: "on" },
  }).ok === false
);
const poolParsed = parsePoolStatusBody({
  house: "turtle",
  pool_temp_f: 81.2,
  spa_temp_f: 100,
  pump_on: true,
  reported_at: "2026-12-26T12:00:00.000Z",
});
check("pool parse ok", poolParsed.ok === true);
const mockPoolDb = () => ({
  from() {
    return {
      upsert: async () => ({ error: null }),
    };
  },
});
check(
  "pool 200 mock write with controller_key",
  (
    await runDunesPoolStatusPost("Bearer dunes-feed-test-token", omniBody, {
      getDb: mockPoolDb,
    })
  ).status === 200
);
check(
  "pool POST 400 on control field",
  (
    await runDunesPoolStatusPost(
      "Bearer dunes-feed-test-token",
      {
        house: "turtle",
        control: true,
        reported_at: "2026-12-26T12:00:00.000Z",
      },
      { getDb: mockPoolDb }
    )
  ).status === 400
);

check(
  "shared bearer helper accepts feed token",
  verifyDunesStayFeedBearer("Bearer dunes-feed-test-token")
);

process.exit(failed);