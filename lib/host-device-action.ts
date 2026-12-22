import {
  normalizeSonosDeviceActionParams,
  parseStrictSonosVolume,
} from "./sonos-device-action-params.ts";
import {
  sonosVolumeAllowed,
  sonosVolumeCap,
  type SonosZoneKind,
} from "./sonos-policy.ts";
import { sanitizeAuditParams } from "./host-device-action-request.ts";
import { checkHostDeviceActionRateLimit } from "./host-device-action-rate-limit.ts";
import { isHostNodeControlEnabled } from "./host-node-control-flag.ts";
import { isAuthorizedHostDeviceActor } from "./host-allowed-emails.ts";
import { hostNodeDispatchPathReady } from "./host-node-dispatch.ts";
import { enqueueHostNodeDeviceCommand } from "./host-node-device-queue.ts";
import {
  HOST_DEVICE_DESTRUCTIVE_ACTIONS,
  isAllowedHostDeviceAction,
} from "./host-device-action-allowlist.ts";
import {
  resolveServerDeviceActionContext,
  type HostDeviceFleetContext,
} from "./host-device-action-context.ts";
import type { NowPlaying } from "./tv-now-playing.ts";

export type DeviceKind = "tv" | "sonos" | "climate";

export type DeviceActionBody = {
  deviceKind: DeviceKind;
  deviceId: string;
  action: string;
  params?: Record<string, unknown>;
  confirmStreamingAcknowledged?: boolean;
  occupied?: boolean | null;
  streaming?: boolean;
  sonosZone?: SonosZoneKind;
  nowPlayingLine?: string;
};

export type DeviceActionResult =
  | { status: 401; error: string; auditResult: string }
  | { status: 403; error: string; auditResult: string }
  | { status: 429; error: string; auditResult: string }
  | { status: 400; error: string; auditResult: string }
  | { status: 404; error: string; auditResult: string }
  | { status: 409; error: string; auditResult: string; confirmLine?: string }
  | { status: 503; error: string; auditResult: string }
  | {
      status: 202;
      auditResult: string;
      body: {
        ok: true;
        dispatched: true;
        commandId: string;
        message: string;
      };
    };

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
  return {
    deviceKind,
    deviceId,
    action,
    params,
    confirmStreamingAcknowledged: o.confirmStreamingAcknowledged === true,
  };
}

function needsStreamingConfirm(
  body: DeviceActionBody,
  streaming: boolean,
  occupied: boolean | null
): boolean {
  if (occupied !== true) return false;
  if (!streaming) return false;
  if (body.deviceKind === "sonos" && STREAMING_CONFIRM_ACTIONS.has(body.action)) {
    return true;
  }
  if (body.deviceKind === "tv" && STREAMING_CONFIRM_ACTIONS.has(body.action)) {
    return true;
  }
  return false;
}

function validateSonosVolume(
  volume: number,
  zone: SonosZoneKind,
  at: Date
): { ok: true } | { ok: false; error: string; auditResult: string } {
  const check = sonosVolumeAllowed(volume, zone, at);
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
  fleet: HostDeviceFleetContext;
  nowPlayingByDevice: Map<string, NowPlaying>;
  now?: Date;
  nodeControlEnabled?: boolean;
  /** Test injection — skip Supabase enqueue + path probe. */
  enqueueCommand?: typeof enqueueHostNodeDeviceCommand;
  skipNodeDispatchProbe?: boolean;
};

export async function handleHostDeviceAction(
  input: HandleDeviceActionInput
): Promise<DeviceActionResult> {
  const now = input.now ?? new Date();
  if (!input.authenticated || !input.actor) {
    return { status: 401, error: "unauthorized", auditResult: "rejected_unauthorized" };
  }

  if (!(await isAuthorizedHostDeviceActor(input.actor))) {
    return {
      status: 403,
      error: "forbidden",
      auditResult: "rejected_actor_not_allowed",
    };
  }

  const parsed = parseDeviceActionBody(input.body);
  if ("error" in parsed) {
    return { status: 400, error: parsed.error, auditResult: `rejected_${parsed.error}` };
  }

  if (!isAllowedHostDeviceAction(parsed.deviceKind, parsed.action)) {
    return {
      status: 400,
      error: "unknown_action",
      auditResult: "rejected_unknown_action",
    };
  }

  const destructive = HOST_DEVICE_DESTRUCTIVE_ACTIONS.has(parsed.action);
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

  const resolved = resolveServerDeviceActionContext(
    parsed.deviceKind,
    parsed.deviceId,
    parsed.action,
    input.fleet,
    input.nowPlayingByDevice
  );
  if (!resolved.ok) {
    return {
      status: resolved.status,
      error:
        resolved.auditResult === "rejected_device_not_in_fleet"
          ? "device_not_in_fleet"
          : "device_context_unavailable",
      auditResult: resolved.auditResult,
    };
  }

  let enqueueParams: Record<string, unknown> = parsed.params ?? {};
  let sonosZone: SonosZoneKind = resolved.ctx.sonosZone;

  if (parsed.deviceKind === "sonos") {
    const norm = normalizeSonosDeviceActionParams({
      deviceId: parsed.deviceId,
      action: parsed.action,
      params: parsed.params,
    });
    if (!norm.ok) {
      return {
        status: 400,
        error: norm.error,
        auditResult: norm.auditResult,
      };
    }
    enqueueParams = norm.params;
    if (norm.zoneOverride) sonosZone = norm.zoneOverride;
  }

  const enriched: DeviceActionBody = {
    ...parsed,
    params: enqueueParams,
    occupied: resolved.ctx.occupied,
    streaming: resolved.ctx.streaming,
    sonosZone,
    nowPlayingLine: resolved.ctx.nowPlayingLine,
  };

  if (parsed.action === "set_volume" || parsed.action === "volume") {
    const volParsed = parseStrictSonosVolume(enqueueParams);
    if (!volParsed.ok) {
      return {
        status: 400,
        error: volParsed.error,
        auditResult: `rejected_${volParsed.error}`,
      };
    }
    const volCheck = validateSonosVolume(volParsed.volume, sonosZone, now);
    if (!volCheck.ok) {
      return {
        status: 400,
        error: volCheck.error,
        auditResult: volCheck.auditResult,
      };
    }
  }

  if (
    needsStreamingConfirm(
      enriched,
      enriched.streaming === true,
      enriched.occupied ?? null
    ) &&
    !parsed.confirmStreamingAcknowledged
  ) {
    return {
      status: 409,
      error: "confirm_streaming_required",
      auditResult: "rejected_confirm_required",
      confirmLine:
        enriched.nowPlayingLine?.trim() ||
        "A guest may be watching or listening.",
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

  const pathReady = input.skipNodeDispatchProbe
    ? ({ ok: true } as const)
    : hostNodeDispatchPathReady();
  if (!pathReady.ok) {
    return {
      status: 503,
      error: pathReady.error,
      auditResult: pathReady.auditResult,
    };
  }

  const zone = sonosZone;
  const volumeCap =
    enriched.deviceKind === "sonos" &&
    (enriched.action === "set_volume" || enriched.action === "volume")
      ? sonosVolumeCap(zone, now)
      : undefined;
  const sonosHardwareId =
    enriched.deviceKind === "sonos"
      ? (input.fleet.sonosHardwareIdByDeviceId.get(enriched.deviceId) ?? null)
      : undefined;

  const enqueue = input.enqueueCommand ?? enqueueHostNodeDeviceCommand;
  const queued = await enqueue({
    deviceKind: enriched.deviceKind,
    deviceId: enriched.deviceId,
    action: enriched.action,
    params: enqueueParams,
    actor: input.actor,
    sonosZone: enriched.deviceKind === "sonos" ? zone : undefined,
    sonosHardwareId,
    volumeCap,
    now,
  });

  if (!queued.ok) {
    const auditResult =
      queued.error === "queue_full"
        ? "rejected_node_queue_full"
        : "rejected_node_queue_unavailable";
    return {
      status: 503,
      error: queued.error,
      auditResult,
    };
  }

  return {
    status: 202,
    auditResult: "accepted_queued",
    body: {
      ok: true,
      dispatched: true,
      commandId: queued.command.id,
      message:
        "Queued for fh-agent-dunes — the node picks this up on its next poll.",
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