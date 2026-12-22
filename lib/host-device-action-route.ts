import type { NowPlaying } from "./tv-now-playing.ts";
import type { DeviceActionResult, DeviceActionBody } from "./host-device-action.ts";
import {
  handleHostDeviceAction,
  parseDeviceActionBody,
} from "./host-device-action.ts";
import {
  writeHostDeviceActionAudit,
  writeUnauthorizedDeviceActionAudit,
  type AuditWriter,
} from "./host-device-action-audit.ts";
import { checkHostDeviceActionIpRateLimit } from "./host-device-action-rate-limit.ts";
import { deviceActionBodyTooLarge } from "./host-device-action-request.ts";
import type { HostDeviceFleetContext } from "./host-device-action-context.ts";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export type DeviceActionRouteResult = {
  status: number;
  body: Record<string, unknown>;
  headers: Record<string, string>;
};

export type DeviceActionRouteInput = {
  ip: string;
  contentLength: string | null;
  rawBytes: Uint8Array;
  authenticated: boolean;
  actor: string | null;
  fleet: HostDeviceFleetContext;
  nowPlayingByDevice: Map<string, NowPlaying>;
  nodeControlEnabled?: boolean;
  auditWriter?: AuditWriter;
  unauthorizedAuditWriter?: AuditWriter;
};

function deviceActionJson(
  status: number,
  body: Record<string, unknown>
): DeviceActionRouteResult {
  return { status, body, headers: { ...NO_STORE } };
}

/** Orchestration for POST /api/host/device-action (testable, F-7658–7664). */
export async function runHostDeviceActionRoute(
  input: DeviceActionRouteInput
): Promise<DeviceActionRouteResult> {
  const audit = input.auditWriter;
  const unauthAudit = input.unauthorizedAuditWriter ?? input.auditWriter;

  const ipRl = checkHostDeviceActionIpRateLimit(input.ip);
  if (!ipRl.ok) {
    return deviceActionJson(429, { error: `rate_limit_${ipRl.reason}` });
  }

  if (
    deviceActionBodyTooLarge(input.contentLength, input.rawBytes.length)
  ) {
    return deviceActionJson(413, { error: "payload_too_large" });
  }

  let body: unknown = null;
  if (input.rawBytes.length > 0) {
    try {
      body = JSON.parse(new TextDecoder().decode(input.rawBytes));
    } catch {
      body = null;
    }
  }

  if (!input.authenticated || !input.actor) {
    await writeUnauthorizedDeviceActionAudit(input.ip, unauthAudit);
    return deviceActionJson(401, { error: "unauthorized" });
  }

  const result: DeviceActionResult = await handleHostDeviceAction({
    authenticated: true,
    actor: input.actor,
    ip: input.ip,
    body,
    fleet: input.fleet,
    nowPlayingByDevice: input.nowPlayingByDevice,
    nodeControlEnabled: input.nodeControlEnabled,
  });

  const parsedForAudit = body !== null ? parseDeviceActionBody(body) : null;
  const deviceActionForAudit: DeviceActionBody | null =
    parsedForAudit && !("error" in parsedForAudit) ? parsedForAudit : null;

  await writeHostDeviceActionAudit(
    input.actor,
    input.ip,
    deviceActionForAudit,
    result.auditResult,
    audit
  );

  if (result.status === 202) {
    return deviceActionJson(202, result.body);
  }

  const payload: Record<string, unknown> = { error: result.error };
  if (result.status === 503) {
    payload.dispatched = false;
    if (result.auditResult === "rejected_node_path_off") {
      payload.message =
        "Nothing was dispatched — host node control is not enabled.";
    } else if (result.auditResult === "rejected_node_secret_missing") {
      payload.message =
        "Nothing was dispatched — node agent auth is not configured.";
    } else if (
      result.auditResult === "rejected_node_queue_full" ||
      result.auditResult === "rejected_node_queue_unavailable"
    ) {
      payload.message = "Nothing was dispatched — command queue unavailable.";
    } else {
      payload.message = "Nothing was dispatched — node path not ready.";
    }
  }
  if (result.status === 403) {
    payload.message = "Actor is not on the host allowlist.";
  }
  if ("confirmLine" in result && result.confirmLine) {
    payload.confirmLine = result.confirmLine;
  }
  return deviceActionJson(result.status, payload);
}

export function resultToNextBody(r: DeviceActionRouteResult): {
  status: number;
  json: Record<string, unknown>;
  headers: Record<string, string>;
} {
  return { status: r.status, json: r.body, headers: r.headers };
}