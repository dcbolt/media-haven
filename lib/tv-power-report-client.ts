import { parseTvPowerState, type TvPowerState } from "./tv-power.ts";

/** Shape written by fh-agent-dunes Roku ECP poller (one TV per file). */
export type TvPowerStateFile = {
  deviceId: string;
  powerState: TvPowerState;
  observedAt?: string;
};

export function parseTvPowerStateFile(raw: string): TvPowerStateFile | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const o = data as Record<string, unknown>;
  const deviceId = typeof o.deviceId === "string" ? o.deviceId.trim() : "";
  const powerState = parseTvPowerState(o.powerState);
  if (!deviceId || !powerState) return null;
  const observedAt =
    typeof o.observedAt === "string" ? o.observedAt.trim() : undefined;
  return { deviceId, powerState, observedAt };
}

export type PostTvPowerReportInput = {
  baseUrl: string;
  bearerToken: string;
  deviceId: string;
  powerState: TvPowerState;
  observedAt?: string;
};

/**
 * POST /api/tv/power from the property node. Does not touch the TV — cloud row
 * update only (for host "Powered off" when Phase A UI is deployed).
 */
export async function postTvPowerReport(
  input: PostTvPowerReportInput
): Promise<{ ok: boolean; status: number; body: unknown }> {
  const url = new URL("/api/tv/power", input.baseUrl.replace(/\/$/, ""));
  const res = await fetch(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${input.bearerToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      deviceId: input.deviceId,
      powerState: input.powerState,
      ...(input.observedAt ? { observedAt: input.observedAt } : {}),
    }),
  });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { ok: res.ok, status: res.status, body };
}

/** Read a local power-state JSON file and post it (node cron helper). */
export async function postTvPowerReportFromFile(
  input: {
    baseUrl: string;
    bearerToken: string;
    filePath: string;
    readFile: (path: string) => Promise<string> | string;
  }
): Promise<{ ok: boolean; status: number; reason?: string }> {
  const raw = await input.readFile(input.filePath);
  const parsed = parseTvPowerStateFile(String(raw));
  if (!parsed) {
    return { ok: false, status: 0, reason: "invalid power state file" };
  }
  const r = await postTvPowerReport({
    baseUrl: input.baseUrl,
    bearerToken: input.bearerToken,
    deviceId: parsed.deviceId,
    powerState: parsed.powerState,
    observedAt: parsed.observedAt,
  });
  return { ok: r.ok, status: r.status, reason: r.ok ? undefined : String(r.status) };
}