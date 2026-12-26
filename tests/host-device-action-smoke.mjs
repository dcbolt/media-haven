/**
 * Unit tests for POST /api/host/device-action handler logic (no HTTP server).
 */
process.env.HOST_ACCESS_CODE = "test-host-code";
process.env.HOST_ALLOWED_EMAILS =
  "host@test,devin@example.com,route-test@example.com";

import {
  handleHostDeviceAction,
  parseDeviceActionBody,
} from "../lib/host-device-action.ts";
import {
  resetHostDeviceActionRateLimits,
  checkHostDeviceActionRateLimit,
} from "../lib/host-device-action-rate-limit.ts";
import {
  isSonosQuietHours,
  sonosVolumeAllowed,
  SONOS_QUIET_MAX_VOLUME,
} from "../lib/sonos-policy.ts";
import { pinHostNodeControlForTests } from "../lib/host-node-control-flag.ts";
import {
  writeHostDeviceActionAudit,
  writeUnauthorizedDeviceActionAudit,
} from "../lib/host-device-action-audit.ts";
import {
  MAX_DEVICE_ACTION_BODY_BYTES,
  deviceActionBodyTooLarge,
  hashAuditIp,
} from "../lib/host-device-action-request.ts";
import { checkHostDeviceActionIpRateLimit } from "../lib/host-device-action-rate-limit.ts";
import {
  hostDeviceFleetFromTvRows,
} from "../lib/host-device-action-context.ts";
import { HOST_ACCESS_CODE_SESSION_ACTOR } from "../lib/host-allowed-emails.ts";
import { DUNES_SONOS_FLEET_PROXY_ID } from "../data/sonos-dunes-fleet.ts";
import {
  buildSonosFleetAllowlist,
  sonosFleetRegistryStrictestZone,
} from "../lib/sonos-fleet-registry.ts";
import { DUNES_SONOS_FLEET } from "../data/sonos-dunes-fleet.ts";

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
  [
    "tv-1",
    { mode: "guest", headline: "Netflix", detail: null },
  ],
]);

pinHostNodeControlForTests(false);
resetHostDeviceActionRateLimits();

const baseSonosBody = {
  deviceKind: "sonos",
  deviceId: "sonos-living",
  action: "set_volume",
  params: { volume: 55 },
};

let lastEnqueueParams = null;
const mockEnqueue = async (input) => {
  lastEnqueueParams = input.params;
  return {
    ok: true,
    command: {
      id: "00000000-0000-4000-8000-000000000099",
      status: "pending",
    },
  };
};

const handlerBase = {
  ip: "1.2.3.4",
  fleet,
  nowPlayingByDevice,
  skipNodeDispatchProbe: true,
  enqueueCommand: mockEnqueue,
};

// Auth
{
  const r = await handleHostDeviceAction({
    ...handlerBase,
    authenticated: false,
    actor: null,
    body: baseSonosBody,
  });
  check("unauthenticated → 401", r.status === 401);
}

// Access-code host session authorized (S-4150)
{
  resetHostDeviceActionRateLimits();
  const r = await handleHostDeviceAction({
    ...handlerBase,
    authenticated: true,
    actor: HOST_ACCESS_CODE_SESSION_ACTOR,
    body: { ...baseSonosBody, action: "pause", params: {} },
    nodeControlEnabled: true,
  });
  check("access code actor not forbidden", r.status !== 403);
}

// Non-allowlisted email still forbidden
{
  resetHostDeviceActionRateLimits();
  const r = await handleHostDeviceAction({
    ...handlerBase,
    authenticated: true,
    actor: "stranger@example.com",
    body: baseSonosBody,
    nodeControlEnabled: true,
  });
  check(
    "non-allowlisted email → 403",
    r.status === 403 && r.auditResult === "rejected_actor_not_allowed"
  );
}

// Unknown action (allowlist)
{
  const r = await handleHostDeviceAction({
    ...handlerBase,
    authenticated: true,
    actor: "devin@example.com",
    body: {
      deviceKind: "tv",
      deviceId: "tv-1",
      action: "format_disk",
    },
    nodeControlEnabled: true,
  });
  check(
    "unknown action → 400 rejected_unknown_action",
    r.status === 400 &&
      r.auditResult === "rejected_unknown_action" &&
      r.error === "unknown_action"
  );
}

// Sonos fail-closed without fleet id
{
  const emptySonosFleet = hostDeviceFleetFromTvRows([tvRow("tv-1")]);
  const r = await handleHostDeviceAction({
    ...handlerBase,
    fleet: emptySonosFleet,
    authenticated: true,
    actor: "host@test",
    body: baseSonosBody,
    nodeControlEnabled: true,
  });
  check(
    "sonos not in fleet → 404",
    r.status === 404 && r.auditResult === "rejected_device_not_in_fleet"
  );
}

// Flag off → 503
{
  const r = await handleHostDeviceAction({
    ...handlerBase,
    authenticated: true,
    actor: "devin@example.com",
    body: { ...baseSonosBody, params: { volume: 20 } },
    nodeControlEnabled: false,
  });
  check(
    "node flag off → 503 node path not live",
    r.status === 503 && r.error === "node path not live"
  );
}

// Quiet-hours cap (11 PM ET on a fixed date)
{
  const at = new Date("2026-11-28T04:00:00.000Z"); // 11 PM ET Nov 27
  check("quiet hours at 11 PM ET", isSonosQuietHours(at));
  const vol = sonosVolumeAllowed(40, "indoor", at);
  check(
    "volume 40 blocked in quiet hours",
    !vol.ok && vol.cap === SONOS_QUIET_MAX_VOLUME
  );
  const r = await handleHostDeviceAction({
    ...handlerBase,
    authenticated: true,
    actor: "host@test",
    body: { ...baseSonosBody, params: { volume: 40 } },
    now: at,
    nodeControlEnabled: true,
  });
  check("API rejects over quiet cap", r.status === 400);
}

// Sonos param hardening (AUDITOR P1 #2)
{
  const atQuietOutdoor = new Date("2026-11-28T04:00:00.000Z"); // 11 PM ET
  const outdoorFleet = hostDeviceFleetFromTvRows([tvRow("tv-1")], {
    sonosIds: new Set(["sonos-out"]),
    zoneByDeviceId: new Map([["sonos-out", "outdoor"]]),
    sonosIdByDeviceId: new Map([["sonos-out", "RINCON_OUT"]]),
  });
  const bypass = await handleHostDeviceAction({
    ...handlerBase,
    fleet: outdoorFleet,
    authenticated: true,
    actor: "host@test",
    body: {
      deviceKind: "sonos",
      deviceId: "sonos-out",
      action: "set_volume",
      params: { volume: 10, level: 99 },
    },
    now: atQuietOutdoor,
    nodeControlEnabled: true,
  });
  check(
    "conflicting volume+level rejected",
    bypass.status === 400 &&
      bypass.auditResult === "rejected_conflicting_volume_params"
  );

  for (const bad of ["", false, []]) {
    const r = await handleHostDeviceAction({
      ...handlerBase,
      authenticated: true,
      actor: "host@test",
      body: { ...baseSonosBody, params: { volume: bad } },
      nodeControlEnabled: true,
    });
    check(
      `invalid volume ${String(bad)} rejected`,
      r.status === 400 && r.auditResult === "rejected_invalid_volume"
    );
  }

  resetHostDeviceActionRateLimits();
  lastEnqueueParams = null;
  const okVol = await handleHostDeviceAction({
    ...handlerBase,
    authenticated: true,
    actor: "host@test",
    body: {
      ...baseSonosBody,
      params: { volume: 44, extra: "drop" },
    },
    nodeControlEnabled: true,
  });
  check(
    "enqueue strips extra keys → { volume }",
    okVol.status === 202 &&
      lastEnqueueParams &&
      Object.keys(lastEnqueueParams).length === 1 &&
      lastEnqueueParams.volume === 44
  );

  const proxyVol = await handleHostDeviceAction({
    ...handlerBase,
    fleet: hostDeviceFleetFromTvRows(
      [tvRow("tv-1")],
      buildSonosFleetAllowlist({
        entries: DUNES_SONOS_FLEET.map((e) => ({
          ...e,
          sonosId: e.id === "dunes-sonos-1" ? "RINCON_X" : e.sonosId,
        })),
        proxyId: DUNES_SONOS_FLEET_PROXY_ID,
      })
    ),
    authenticated: true,
    actor: "host@test",
    body: {
      deviceKind: "sonos",
      deviceId: DUNES_SONOS_FLEET_PROXY_ID,
      action: "set_volume",
      params: { volume: 10 },
    },
    now: atQuietOutdoor,
    nodeControlEnabled: true,
  });
  check(
    "fleet proxy set_volume forbidden",
    proxyVol.status === 400 &&
      proxyVol.auditResult === "rejected_fleet_proxy_volume"
  );

  const allow = buildSonosFleetAllowlist({
    entries: DUNES_SONOS_FLEET.map((e) => ({
      ...e,
      sonosId: e.id === "dunes-sonos-1" ? "RINCON_X" : e.sonosId,
    })),
    proxyId: DUNES_SONOS_FLEET_PROXY_ID,
  });
  check(
    "fleet proxy zone strictest outdoor",
    sonosFleetRegistryStrictestZone(DUNES_SONOS_FLEET) === "outdoor" &&
      allow.zoneByDeviceId.get(DUNES_SONOS_FLEET_PROXY_ID) === "outdoor"
  );
}

// Day cap
{
  const at = new Date("2026-11-28T18:00:00.000Z"); // 1 PM ET
  check("not quiet at 1 PM ET", !isSonosQuietHours(at));
  const r = await handleHostDeviceAction({
    ...handlerBase,
    authenticated: true,
    actor: "host@test",
    body: { ...baseSonosBody, params: { volume: 72 } },
    now: at,
    nodeControlEnabled: true,
  });
  check("API rejects over day cap 60", r.status === 400);
}

// Rate limit session
{
  resetHostDeviceActionRateLimits();
  let blocked = false;
  for (let i = 0; i < 45; i++) {
    const rl = checkHostDeviceActionRateLimit({
      sessionKey: "sess-a",
      ip: "10.0.0.3",
      deviceId: "tv-1",
      destructive: false,
      now: Date.now(),
    });
    if (!rl.ok && rl.reason === "session") blocked = true;
  }
  check("session rate limit trips", blocked);
}

// Streaming confirm — server-trusted occupied/streaming (ignore client lies)
{
  resetHostDeviceActionRateLimits();
  const r = await handleHostDeviceAction({
    ...handlerBase,
    authenticated: true,
    actor: "host@test",
    body: {
      deviceKind: "tv",
      deviceId: "tv-1",
      action: "power_off",
      occupied: false,
      streaming: false,
    },
    nodeControlEnabled: true,
  });
  check(
    "occupied streaming power_off needs confirm",
    r.status === 409 && r.error === "confirm_streaming_required"
  );
}

// Audit row on every request (mock writer)
{
  const rows = [];
  const parsed = parseDeviceActionBody(baseSonosBody);
  await writeHostDeviceActionAudit(
    "host@test",
    "10.0.0.5",
    parsed && !("error" in parsed) ? parsed : null,
    "rejected_node_path_off",
    async (row) => {
      rows.push(row);
    }
  );
  check(
    "audit row has actor, device, result",
    rows.length === 1 &&
      rows[0].actor === "host@test" &&
      rows[0].device_id === "sonos-living" &&
      rows[0].result === "rejected_node_path_off"
  );
}

// F-7473: body size cap → 413 predicate
{
  check(
    "payload over MAX → too large",
    deviceActionBodyTooLarge(String(MAX_DEVICE_ACTION_BODY_BYTES + 1), 0)
  );
  check(
    "payload at MAX → ok",
    !deviceActionBodyTooLarge(String(MAX_DEVICE_ACTION_BODY_BYTES), MAX_DEVICE_ACTION_BODY_BYTES)
  );
}

// F-7473: 401 minimal audit row (no params / no email)
{
  const rows = [];
  await writeUnauthorizedDeviceActionAudit("203.0.113.50", async (row) => {
    rows.push(row);
  });
  check(
    "unauthorized audit minimal shape",
    rows.length === 1 &&
      rows[0].actor === "[unauthenticated]" &&
      rows[0].result === "unauthorized" &&
      rows[0].params === null &&
      rows[0].device_id === null &&
      rows[0].ip === hashAuditIp("203.0.113.50")
  );
}

// F-7477: audit writer failure does not throw; PII-free fallback log
{
  const logs = [];
  const orig = console.log;
  console.log = (...args) => {
    logs.push(args);
    orig(...args);
  };
  try {
    await writeHostDeviceActionAudit(
      "host@test",
      "10.0.0.9",
      null,
      "rejected_test",
      async () => {
        throw new Error("db down");
      }
    );
    check(
      "audit writer throw → safe log",
      logs.some(
        (a) =>
          a[0] &&
          String(a[0]).includes("host_device_action_audit_write_failed")
      )
    );
  } finally {
    console.log = orig;
  }
}

// F-7473: IP rate limit pre-auth helper
{
  resetHostDeviceActionRateLimits();
  let blocked = false;
  for (let i = 0; i < 85; i++) {
    const rl = checkHostDeviceActionIpRateLimit("198.51.100.1");
    if (!rl.ok) blocked = true;
  }
  check("pre-auth IP rate limit trips", blocked);
}

pinHostNodeControlForTests(null);
process.exit(failed);