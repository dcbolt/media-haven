/**
 * Node poll queue + Sonos ET boundary caps (CR-MH-2026-12-22-02).
 */
process.env.HOST_ACCESS_CODE = "test-host-code";
process.env.HOST_ALLOWED_EMAILS =
  "host@test,devin@example.com,route-test@example.com";

import {
  handleHostDeviceAction,
} from "../lib/host-device-action.ts";
import {
  HOST_DEVICE_ACTION_ALLOWLIST,
  isAllowedHostDeviceAction,
} from "../lib/host-device-action-allowlist.ts";
import { pinHostNodeControlForTests } from "../lib/host-node-control-flag.ts";
import { resetHostDeviceActionRateLimits } from "../lib/host-device-action-rate-limit.ts";
import { pinNodeAgentTokenSha256ForTests } from "../lib/node-agent-auth.ts";
import {
  hostNodeDispatchPathReady,
} from "../lib/host-node-dispatch.ts";
import {
  isSonosQuietHours,
  sonosVolumeAllowed,
  SONOS_DAY_MAX_VOLUME,
  SONOS_QUIET_MAX_VOLUME,
  SONOS_OUTDOOR_QUIET_MAX_VOLUME,
} from "../lib/sonos-policy.ts";
import {
  hostDeviceFleetFromTvRows,
} from "../lib/host-device-action-context.ts";
import { buildSonosFleetAllowlist } from "../lib/sonos-fleet-registry.ts";
import {
  DUNES_SONOS_FLEET,
  DUNES_SONOS_FLEET_PROXY_ID,
} from "../data/sonos-dunes-fleet.ts";
import {
  claimHostNodeQueueRows,
  mutateOrgSettingsForNodeClaim,
  nodePollPayload,
} from "../lib/host-node-device-queue.ts";
import { HOST_ACCESS_CODE_SESSION_ACTOR } from "../lib/host-allowed-emails.ts";

let failed = 0;
function check(name, pass) {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
  if (!pass) failed = 1;
}

function tvRow(id) {
  return {
    id,
    label: "Living",
    pair_code: "ABCD",
    property_id: "prop-1",
    property_name: "Turtle",
    claimed_at: new Date().toISOString(),
    last_seen: new Date().toISOString(),
    occupied: false,
    guest_label: null,
    joined_name: null,
    joined_property_id: null,
  };
}

const registryAllow = buildSonosFleetAllowlist({
  entries: [
    ...DUNES_SONOS_FLEET.slice(0, 1).map((e) => ({
      ...e,
      sonosId: "RINCON_PLACEHOLDER_TEST",
    })),
  ],
  proxyId: DUNES_SONOS_FLEET_PROXY_ID,
});

const fleet = hostDeviceFleetFromTvRows([tvRow("tv-1")], registryAllow);
const nowPlayingByDevice = new Map();

const mockEnqueue = async (input) => ({
  ok: true,
  command: {
    id: "00000000-0000-4000-8000-000000000001",
    deviceKind: input.deviceKind,
    deviceId: input.deviceId,
    action: input.action,
    params: input.params,
    actor: input.actor,
    enqueuedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    status: "pending",
    volumeCap: input.volumeCap,
    sonosHardwareId: input.sonosHardwareId,
  },
});

pinHostNodeControlForTests(null);
pinNodeAgentTokenSha256ForTests(null);

// TV allowlist
for (const action of [
  "power_off",
  "power_on",
  "input_change",
  "launch_signage",
]) {
  check(`tv allows ${action}`, isAllowedHostDeviceAction("tv", action));
}
check("tv rejects reboot", !isAllowedHostDeviceAction("tv", "reboot"));

// Sonos allowlist
for (const action of [
  "set_volume",
  "pause",
  "pause_all",
  "mute",
  "group",
  "ungroup",
]) {
  check(`sonos allows ${action}`, isAllowedHostDeviceAction("sonos", action));
}

// Unconfigured registry → empty allowlist
{
  const unconfigured = buildSonosFleetAllowlist({
    entries: DUNES_SONOS_FLEET,
    proxyId: DUNES_SONOS_FLEET_PROXY_ID,
  });
  check(
    "unconfigured sonosIds empty",
    unconfigured.sonosIds.size === 0
  );
}

// ET boundaries (EST, Dec 22 2026)
{
  const dec22 = "2026-12-22";
  const at759 = new Date(`${dec22}T12:59:00.000Z`); // 07:59 ET
  const at800 = new Date(`${dec22}T13:00:00.000Z`); // 08:00 ET
  void dec22;
  // 21:59 ET Dec 22 = 02:59 UTC Dec 23
  const at2159et = new Date("2026-12-23T02:59:00.000Z");
  const at2200et = new Date("2026-12-23T03:00:00.000Z");

  check("07:59 ET quiet indoor cap 25", isSonosQuietHours(at759));
  check(
    "07:59 ET volume 26 indoor rejected",
    !sonosVolumeAllowed(26, "indoor", at759).ok &&
      sonosVolumeAllowed(26, "indoor", at759).cap === SONOS_QUIET_MAX_VOLUME
  );
  check(
    "07:59 ET outdoor 16 rejected",
    !sonosVolumeAllowed(16, "outdoor", at759).ok &&
      sonosVolumeAllowed(16, "outdoor", at759).cap ===
        SONOS_OUTDOOR_QUIET_MAX_VOLUME
  );

  check("08:00 ET daytime", !isSonosQuietHours(at800));
  check(
    "08:00 ET indoor 60 ok",
    sonosVolumeAllowed(60, "indoor", at800).ok
  );
  check(
    "08:00 ET indoor 61 rejected",
    !sonosVolumeAllowed(61, "indoor", at800).ok &&
      sonosVolumeAllowed(61, "indoor", at800).cap === SONOS_DAY_MAX_VOLUME
  );

  check("21:59 ET still daytime", !isSonosQuietHours(at2159et));
  check(
    "21:59 ET outdoor 60 ok",
    sonosVolumeAllowed(60, "outdoor", at2159et).ok
  );

  check("22:00 ET quiet", isSonosQuietHours(at2200et));
  check(
    "22:00 ET indoor 26 rejected",
    !sonosVolumeAllowed(26, "indoor", at2200et).ok
  );
  check(
    "22:00 ET outdoor 16 rejected",
    !sonosVolumeAllowed(16, "outdoor", at2200et).ok &&
      sonosVolumeAllowed(16, "outdoor", at2200et).cap ===
        SONOS_OUTDOOR_QUIET_MAX_VOLUME
  );
}

// Fail-closed flag off
{
  const r = await handleHostDeviceAction({
    ip: "1.2.3.4",
    fleet,
    nowPlayingByDevice,
    authenticated: true,
    actor: "host@test",
    body: {
      deviceKind: "sonos",
      deviceId: "dunes-sonos-1",
      action: "pause",
    },
    nodeControlEnabled: false,
  });
  check("flag off → 503", r.status === 503);
}

// Actor RBAC
{
  const r = await handleHostDeviceAction({
    ip: "1.2.3.4",
    fleet,
    nowPlayingByDevice,
    authenticated: true,
    actor: "not-listed@example.com",
    body: {
      deviceKind: "tv",
      deviceId: "tv-1",
      action: "power_on",
    },
    nodeControlEnabled: true,
  });
  check("disallowed email actor → 403", r.status === 403);
}

// Access-code session (S-4150)
{
  resetHostDeviceActionRateLimits();
  const r = await handleHostDeviceAction({
    ip: "1.2.3.4",
    fleet,
    nowPlayingByDevice,
    authenticated: true,
    actor: HOST_ACCESS_CODE_SESSION_ACTOR,
    body: {
      deviceKind: "sonos",
      deviceId: "dunes-sonos-1",
      action: "pause",
    },
    nodeControlEnabled: true,
    skipNodeDispatchProbe: true,
    enqueueCommand: mockEnqueue,
  });
  check(
    "access code actor → not 403",
    r.status !== 403 && r.status === 202
  );
}

// Claim-time volume cap (S-4151): queued legal at 21:59 ET, reject at 22:01 ET
{
  const at2159et = new Date("2026-12-23T02:59:00.000Z");
  const at2201et = new Date("2026-12-23T03:01:00.000Z");
  const base = {
    id: "vol-cmd-1",
    deviceKind: "sonos",
    action: "set_volume",
    params: { volume: 60 },
    actor: "host@test",
    enqueuedAt: at2159et.toISOString(),
    expiresAt: new Date(at2201et.getTime() + 3600_000).toISOString(),
    status: "pending",
  };
  const indoorPending = { ...base, deviceId: "dunes-sonos-1", sonosZone: "indoor" };
  const outdoorPending = {
    ...base,
    id: "vol-cmd-2",
    deviceId: "dunes-sonos-4",
    sonosZone: "outdoor",
  };
  const indoor = claimHostNodeQueueRows([indoorPending], at2201et);
  check(
    "22:01 ET indoor vol 60 not claimed",
    indoor.claimed.length === 0 &&
      indoor.queue[0].status === "failed" &&
      String(indoor.queue[0].nodeError ?? "").includes("at_claim_25")
  );
  const outdoor = claimHostNodeQueueRows([outdoorPending], at2201et);
  check(
    "22:01 ET outdoor vol 60 not claimed",
    outdoor.claimed.length === 0 &&
      outdoor.queue[0].status === "failed" &&
      String(outdoor.queue[0].nodeError ?? "").includes("at_claim_15")
  );
}

// Queued success (mock)
{
  resetHostDeviceActionRateLimits();
  pinHostNodeControlForTests(true);
  const r = await handleHostDeviceAction({
    ip: "1.2.3.4",
    fleet,
    nowPlayingByDevice,
    authenticated: true,
    actor: "host@test",
    body: {
      deviceKind: "sonos",
      deviceId: "dunes-sonos-1",
      action: "pause",
    },
    nodeControlEnabled: true,
    skipNodeDispatchProbe: true,
    enqueueCommand: mockEnqueue,
  });
  check(
    "queued → 202 accepted_queued",
    r.status === 202 &&
      r.auditResult === "accepted_queued" &&
      r.body?.dispatched === true
  );
  pinHostNodeControlForTests(null);
}

// Path probe fail-closed without token hash
{
  pinNodeAgentTokenSha256ForTests(null);
  const ready = hostNodeDispatchPathReady();
  check(
    "dispatch path off without NODE_AGENT_TOKEN_SHA256",
    !ready.ok && ready.auditResult === "rejected_node_secret_missing"
  );
}

// CAS retry: claimed sink cleared each attempt; empty poll → null (no version bump)
{
  const now = new Date("2026-06-15T15:00:00.000Z");
  const sink = [];
  const noop = mutateOrgSettingsForNodeClaim({ hostNodeDeviceQueue: [] }, now, sink);
  check("empty poll unchanged → null", noop === null && sink.length === 0);

  const pending = {
    id: "cas-c1",
    deviceKind: "sonos",
    deviceId: "dunes-sonos-1",
    action: "pause",
    params: {},
    actor: "host@test",
    enqueuedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 3600_000).toISOString(),
    status: "pending",
    sonosZone: "indoor",
  };
  const prev = { hostNodeDeviceQueue: [pending] };
  const sink1 = [];
  const next = mutateOrgSettingsForNodeClaim(prev, now, sink1);
  check("first claim returns one command", sink1.length === 1 && next !== null);
  const sink2 = [];
  const retry = mutateOrgSettingsForNodeClaim(next, now, sink2);
  check("post-claim retry → null, no dup", sink2.length === 0 && retry === null);

  const sink3 = [];
  mutateOrgSettingsForNodeClaim(prev, now, sink3);
  mutateOrgSettingsForNodeClaim(prev, now, sink3);
  check(
    "CAS retry clears sink (no [C1,C1] accumulate)",
    sink3.length === 1
  );
}

// Poll payload redacts host email
{
  const row = {
    id: "x",
    deviceKind: "tv",
    deviceId: "tv-1",
    action: "power_on",
    params: {},
    actor: "devin@example.com",
    enqueuedAt: new Date().toISOString(),
    expiresAt: new Date().toISOString(),
    status: "pending",
  };
  const p = nodePollPayload(row);
  check("node poll payload has no actor email", !("actor" in p));
}

void HOST_DEVICE_ACTION_ALLOWLIST;

process.exit(failed);