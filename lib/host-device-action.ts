import {
  sonosVolumeAllowed,
  type SonosZoneKind,
} from "./sonos-policy.ts";
import { sanitizeAuditParams } from "./host-device-action-request.ts";
import { checkHostDeviceActionRateLimit } from "./host-device-action-rate-limit.ts";
import { isHostNodeControlEnabled } from "./host-node-control-flag.ts";

export type DeviceKind = "tv" | "sonos" | "climate";

export type DeviceActionBody = {
  deviceKind: DeviceKind;
  deviceId: string;
  action: string;
  params?: Record<string, unknown>;
  confirmStreamingAcknowledged?: boolean;
  /** Client hint for occupied+streaming confirm copy (no PII). */
  nowPlayingLine?: string;
  occupied?: boolean;
  streaming?: boolean;
  sonosZone?: SonosZoneKind;
};

export type DeviceActionResult =
  | { status: 401; error: string; auditResult: string }
  | { status: 429; error: string; auditResult: string }
  | { status: 400; error: string; auditResult: string }
  | { status: 409; error: string; auditResult: string; confirmLine?: string }
  | { status: 503; error: string; auditResult: string }
  | {
      status: 202;
      auditResult: string;
      body: {
        ok: false;
        dispatched: false;
        message: string;
      };
    };

const DESTRUCTIVE_ACTIONS = new Set([
  "power_off",
  "power_on",
  "input_change",
  "launch_signage",
  "pause",
  "pause_all",
  "group",
  "ungroup",
  "set_setpoint",
  "set_mode",
]);

const STREAMING_CONFIRM_ACTIONS = new Set([
  "power_off",
  "input_change",
  "launch_signage",
  "pause",
  "pause_all",
]);

export function parseDeviceActionBody(
  raw: unknown
): DeviceActionBody | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "invalid_json" };
  const o = raw as Record<string, unknown>;
  const deviceKind = o.deviceKind;
  if (deviceKind !== "tv" && deviceKind !== "sonos" && deviceKind !== "climate") {
    return { error: "invalid_device_kind" };
  }
  const deviceId = String(o.deviceId ?? "").trim();
  if (!deviceId || deviceId.length > 128) return { error: "invalid_device_id" };
  const action = String(o.action ?? "").trim();
  if (!action || action.length > 64) return { error: "invalid_action" };
  const params = sanitizeAuditParams(
    o.params && typeof o.params === "object"
      ? (o.params as Record<string, unknown>)
      : {}
  ) ?? {};
  const sonosZone: SonosZoneKind =
    o.sonosZone === "outdoor" ? "outdoor" : "indoor";
  return {
    deviceKind,
    deviceId,
    action,
    params,
    confirmStreamingAcknowledged: o.confirmStreamingAcknowledged === true,
    nowPlayingLine:
      typeof o.nowPlayingLine === "string" ? o.nowPlayingLine.slice(0, 200) : undefined,
    occupied: o.occupied === true,
    streaming: o.streaming === true,
    sonosZone,
  };
}

function needsStreamingConfirm(body: DeviceActionBody): boolean {
  if (!body.occupied) return false;
  if (!body.streaming && body.deviceKind !== "sonos") return false;
  if (body.deviceKind === "sonos" && body.action.includes("pause")) {
    return body.streaming !== false;
  }
  if (body.deviceKind === "tv" && STREAMING_CONFIRM_ACTIONS.has(body.action)) {
    return body.streaming === true;
  }
  if (body.deviceKind === "sonos" && STREAMING_CONFIRM_ACTIONS.has(body.action)) {
    return true;
  }
  return false;
}

function validateSonosVolume(
  body: DeviceActionBody,
  at: Date
): { ok: true } | { ok: false; error: string; auditResult: string } {
  if (body.action !== "set_volume" && body.action !== "volume") return { ok: true };
  const vol = Number(body.params?.volume ?? body.params?.level);
  const zone = body.sonosZone ?? "indoor";
  const check = sonosVolumeAllowed(vol, zone, at);
  if (check.ok) return { ok: true };
  return {
    ok: false,
    error: `volume_cap_${check.reason}`,
    auditResult: `rejected_volume_cap_${check.cap}`,
  };
}

export type HandleDeviceActionInput = {
  authenticated: boolean;
  actor: string | null;
  ip: string;
  body: unknown;
  now?: Date;
  nodeControlEnabled?: boolean;
};

export async function handleHostDeviceAction(
  input: HandleDeviceActionInput
): Promise<DeviceActionResult> {
  const now = input.now ?? new Date();
  if (!input.authenticated || !input.actor) {
    return { status: 401, error: "unauthorized", auditResult: "rejected_unauthorized" };
  }

  const parsed = parseDeviceActionBody(input.body);
  if ("error" in parsed) {
    return { status: 400, error: parsed.error, auditResult: `rejected_${parsed.error}` };
  }

  const destructive = DESTRUCTIVE_ACTIONS.has(parsed.action);
  const rl = checkHostDeviceActionRateLimit({
    sessionKey: input.actor,
    ip: input.ip || "unknown",
    deviceId: parsed.deviceId,
    destructive,
    now: now.getTime(),
  });
  if (!rl.ok) {
    return {
      status: 429,
      error: `rate_limit_${rl.reason}`,
      auditResult: `rejected_rate_limit_${rl.reason}`,
    };
  }

  if (parsed.deviceKind === "climate") {
    return {
      status: 400,
      error: "climate_read_only",
      auditResult: "rejected_climate_read_only",
    };
  }

  const volCheck = validateSonosVolume(parsed, now);
  if (!volCheck.ok) {
    return {
      status: 400,
      error: volCheck.error,
      auditResult: volCheck.auditResult,
    };
  }

  if (needsStreamingConfirm(parsed) && !parsed.confirmStreamingAcknowledged) {
    const line =
      parsed.nowPlayingLine?.trim() ||
      "A guest may be watching or listening.";
    return {
      status: 409,
      error: "confirm_streaming_required",
      auditResult: "rejected_confirm_required",
      confirmLine: line,
    };
  }

  const nodeOn =
    input.nodeControlEnabled ?? (await isHostNodeControlEnabled());
  if (!nodeOn) {
    return {
      status: 503,
      error: "node path not live",
      auditResult: "rejected_node_path_off",
    };
  }

  return {
    status: 202,
    auditResult: "accepted_not_dispatched",
    body: {
      ok: false,
      dispatched: false,
      message:
        "Nothing was dispatched — node command path is not wired yet.",
    },
  };
}

export function deviceActionAuditPayload(
  body: DeviceActionBody | null,
  result: string,
  actor: string,
  ip: string
): Record<string, unknown> {
  return {
    actor,
    ip,
    device_kind: body?.deviceKind ?? null,
    device_id: body?.deviceId ?? null,
    action: body?.action ?? null,
    params: body?.params ?? null,
    result,
    at: new Date().toISOString(),
  };
}