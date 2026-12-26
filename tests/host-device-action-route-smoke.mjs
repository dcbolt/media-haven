/**
 * Route orchestration for POST /api/host/device-action (F-7658, F-7664).
 */
process.env.HOST_ACCESS_CODE = "test-host-code";
process.env.HOST_ALLOWED_EMAILS = "route-test@example.com";

import { runHostDeviceActionRoute } from "../lib/host-device-action-route.ts";
import {
  hostDeviceFleetFromTvRows,
} from "../lib/host-device-action-context.ts";
import {
  buildHostSessionCookieValue,
  verifyHostSessionCookie,
} from "../lib/host-session-cookie.ts";
import { pinHostNodeControlForTests } from "../lib/host-node-control-flag.ts";
import { resetHostDeviceActionRateLimits } from "../lib/host-device-action-rate-limit.ts";
import { MAX_DEVICE_ACTION_BODY_BYTES } from "../lib/host-device-action-request.ts";

let failed = 0;
function check(name, pass) {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
  if (!pass) failed = 1;
}

function tvRow(id, occupied = false) {
  return {
    id,
    label: "Living",
    pair_code: "ABCD",
    property_id: "prop-1",
    property_name: "Turtle",
    claimed_at: new Date().toISOString(),
    last_seen: new Date().toISOString(),
    occupied,
    guest_label: occupied ? "Guest" : null,
    joined_name: null,
    joined_property_id: null,
  };
}

const fleet = hostDeviceFleetFromTvRows(
  [tvRow("tv-1", true)],
  {
    sonosIds: new Set(["sonos-living"]),
    zoneByDeviceId: new Map([["sonos-living", "indoor"]]),
    sonosIdByDeviceId: new Map([["sonos-living", "RINCON_TEST"]]),
  }
);
const nowPlayingByDevice = new Map([
  ["tv-1", { mode: "guest", headline: "Netflix", detail: null }],
]);

pinHostNodeControlForTests(false);
resetHostDeviceActionRateLimits();

const goodCookie = await buildHostSessionCookieValue("route-test@example.com");
check(
  "good cookie verifies",
  (await verifyHostSessionCookie(goodCookie)) === "route-test@example.com"
);
check("bad cookie rejects", (await verifyHostSessionCookie("not-valid")) === null);
check(
  "tampered cookie rejects",
  (await verifyHostSessionCookie(`${goodCookie}x`)) === null
);

// 413 — no audit write
{
  resetHostDeviceActionRateLimits();
  const audits = [];
  const huge = new Uint8Array(MAX_DEVICE_ACTION_BODY_BYTES + 32);
  const r = await runHostDeviceActionRoute({
    ip: "10.0.0.1",
    contentLength: String(huge.length),
    rawBytes: huge,
    authenticated: true,
    actor: "route-test@example.com",
    fleet,
    nowPlayingByDevice,
    auditWriter: async (row) => audits.push(row),
    unauthorizedAuditWriter: async (row) => audits.push(row),
  });
  check("413 payload too large", r.status === 413 && r.body.error === "payload_too_large");
  check("413 writes no audit", audits.length === 0);
}

// 401 — minimal audit, no caller action/params
{
  resetHostDeviceActionRateLimits();
  const audits = [];
  const raw = new TextEncoder().encode(
    JSON.stringify({
      deviceKind: "tv",
      deviceId: "tv-1",
      action: "format_disk",
      params: { secret: "leak" },
    })
  );
  const r = await runHostDeviceActionRoute({
    ip: "203.0.113.9",
    contentLength: String(raw.length),
    rawBytes: raw,
    authenticated: false,
    actor: null,
    fleet,
    nowPlayingByDevice,
    auditWriter: async (row) => audits.push(row),
    unauthorizedAuditWriter: async (row) => audits.push(row),
  });
  check("401 unauthorized", r.status === 401);
  check(
    "401 audit has no caller action",
    audits.length === 1 &&
      audits[0].action === null &&
      audits[0].params === null &&
      audits[0].device_id === null
  );
  check(
    "401 audit actor redacted",
    audits[0].actor === "[unauthenticated]" && audits[0].result === "unauthorized"
  );
}

// Allowlist — unknown action
{
  resetHostDeviceActionRateLimits();
  const audits = [];
  const raw = new TextEncoder().encode(
    JSON.stringify({
      deviceKind: "tv",
      deviceId: "tv-1",
      action: "format_disk",
    })
  );
  const r = await runHostDeviceActionRoute({
    ip: "10.0.0.2",
    contentLength: String(raw.length),
    rawBytes: raw,
    authenticated: true,
    actor: "route-test@example.com",
    fleet,
    nowPlayingByDevice,
    auditWriter: async (row) => audits.push(row),
  });
  check("unknown action → 400", r.status === 400 && r.body.error === "unknown_action");
  check(
    "unknown action audit result",
    audits.length === 1 && audits[0].result === "rejected_unknown_action"
  );
}

// deviceId not in fleet
{
  resetHostDeviceActionRateLimits();
  const audits = [];
  const raw = new TextEncoder().encode(
    JSON.stringify({
      deviceKind: "tv",
      deviceId: "tv-missing",
      action: "power_on",
    })
  );
  const r = await runHostDeviceActionRoute({
    ip: "10.0.0.3",
    contentLength: String(raw.length),
    rawBytes: raw,
    authenticated: true,
    actor: "route-test@example.com",
    fleet,
    nowPlayingByDevice,
    auditWriter: async (row) => audits.push(row),
  });
  check(
    "missing device → 404",
    r.status === 404 && r.body.error === "device_not_in_fleet"
  );
  check(
    "missing device audit",
    audits[0]?.result === "rejected_device_not_in_fleet"
  );
}

// Authenticated allowed action (node off → 503 after audit)
{
  resetHostDeviceActionRateLimits();
  const audits = [];
  const raw = new TextEncoder().encode(
    JSON.stringify({
      deviceKind: "sonos",
      deviceId: "sonos-living",
      action: "set_volume",
      params: { volume: 20 },
    })
  );
  const r = await runHostDeviceActionRoute({
    ip: "10.0.0.4",
    contentLength: String(raw.length),
    rawBytes: raw,
    authenticated: true,
    actor: "route-test@example.com",
    fleet,
    nowPlayingByDevice,
    nodeControlEnabled: false,
    auditWriter: async (row) => audits.push(row),
  });
  check("authed sonos audited before 503", r.status === 503 && audits.length === 1);
  check(
    "audit before response has result",
    audits[0].result === "rejected_node_path_off"
  );
}

pinHostNodeControlForTests(null);
process.exit(failed);