import { parseTvPowerState } from "./tv-power.ts";
import { verifyNodeAgentBearer } from "./node-agent-auth.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const MAX_TV_POWER_BODY_BYTES = 4096;

export type TvPowerPostBody = {
  deviceId?: string;
  powerState?: string;
  /** Optional client clock; server defaults to now() when omitted or invalid. */
  observedAt?: string;
};

export type TvPowerUpdateResult =
  | { ok: true }
  | { ok: false; status: 400 | 401 | 404 | 500 | 503; error: string };

export type TvPowerRouteInput = {
  authorizationHeader: string | null;
  rawBody: string;
  nowIso?: string;
  updateDevicePower: (input: {
    deviceId: string;
    powerState: "on" | "standby" | "unknown";
    powerAt: string;
  }) => Promise<"ok" | "missing" | "schema" | "error">;
};

export async function runTvPowerRoute(
  input: TvPowerRouteInput
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!verifyNodeAgentBearer(input.authorizationHeader)) {
    return { status: 401, body: { error: "unauthorized" } };
  }

  if (input.rawBody.length > MAX_TV_POWER_BODY_BYTES) {
    return { status: 413, body: { error: "payload_too_large" } };
  }

  let parsed: TvPowerPostBody;
  try {
    parsed = JSON.parse(input.rawBody) as TvPowerPostBody;
  } catch {
    return { status: 400, body: { error: "invalid json" } };
  }

  const deviceId = (parsed.deviceId ?? "").trim();
  if (!deviceId || !UUID_RE.test(deviceId)) {
    return { status: 400, body: { error: "bad device id" } };
  }

  const powerState = parseTvPowerState(parsed.powerState);
  if (!powerState) {
    return { status: 400, body: { error: "bad powerState" } };
  }

  let powerAt = input.nowIso ?? new Date().toISOString();
  if (parsed.observedAt) {
    const t = new Date(parsed.observedAt).getTime();
    if (Number.isFinite(t)) powerAt = new Date(t).toISOString();
  }

  const result = await input.updateDevicePower({
    deviceId,
    powerState,
    powerAt,
  });

  if (result === "missing") {
    return { status: 404, body: { error: "unknown device" } };
  }
  if (result === "schema") {
    return {
      status: 503,
      body: { error: "power columns not migrated (apply 0029)" },
    };
  }
  if (result === "error") {
    return { status: 500, body: { error: "update failed" } };
  }

  return { status: 200, body: { ok: true } };
}