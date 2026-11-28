import { NextRequest, NextResponse } from "next/server";
import { hostIdentity, isHostAuthenticated } from "@/lib/host-auth";
import {
  handleHostDeviceAction,
  parseDeviceActionBody,
} from "@/lib/host-device-action";
import {
  writeHostDeviceActionAudit,
  writeUnauthorizedDeviceActionAudit,
} from "@/lib/host-device-action-audit";
import { checkHostDeviceActionIpRateLimit } from "@/lib/host-device-action-rate-limit";
import { deviceActionBodyTooLarge } from "@/lib/host-device-action-request";

const NO_STORE = { "Cache-Control": "no-store" };

function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>
): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export async function POST(req: NextRequest) {
  const ip = clientIp(req);

  const ipRl = checkHostDeviceActionIpRateLimit(ip);
  if (!ipRl.ok) {
    return jsonResponse(429, { error: `rate_limit_${ipRl.reason}` });
  }

  const rawBytes = new TextEncoder().encode(await req.text());
  if (
    deviceActionBodyTooLarge(req.headers.get("content-length"), rawBytes.length)
  ) {
    return jsonResponse(413, { error: "payload_too_large" });
  }

  let body: unknown = null;
  if (rawBytes.length > 0) {
    try {
      body = JSON.parse(new TextDecoder().decode(rawBytes));
    } catch {
      body = null;
    }
  }

  const authed = await isHostAuthenticated();
  if (!authed) {
    await writeUnauthorizedDeviceActionAudit(ip);
    return jsonResponse(401, { error: "unauthorized" });
  }

  const actor = (await hostIdentity()) ?? "host";
  const result = await handleHostDeviceAction({
    authenticated: true,
    actor,
    ip,
    body,
  });

  const parsed = body !== null ? parseDeviceActionBody(body) : null;
  const actionBody =
    parsed && !("error" in parsed) ? parsed : null;

  await writeHostDeviceActionAudit(actor, ip, actionBody, result.auditResult);

  if (result.status === 202) {
    return jsonResponse(202, result.body);
  }

  const payload: Record<string, unknown> = { error: result.error };
  if (result.status === 503) {
    payload.dispatched = false;
    payload.message =
      "Nothing was dispatched — host node control is not enabled.";
  }
  if ("confirmLine" in result && result.confirmLine) {
    payload.confirmLine = result.confirmLine;
  }
  return jsonResponse(result.status, payload);
}