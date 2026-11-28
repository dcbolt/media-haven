import { NextRequest, NextResponse } from "next/server";
import { hostIdentity, isHostAuthenticated } from "@/lib/host-auth";
import {
  handleHostDeviceAction,
  parseDeviceActionBody,
} from "@/lib/host-device-action";
import { writeHostDeviceActionAudit } from "@/lib/host-device-action-audit";

function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function POST(req: NextRequest) {
  const authed = await isHostAuthenticated();
  const actor = authed ? await hostIdentity() : null;
  const ip = clientIp(req);

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    body = null;
  }

  const result = await handleHostDeviceAction({
    authenticated: authed,
    actor,
    ip,
    body,
  });

  const parsed =
    body !== null ? parseDeviceActionBody(body) : null;
  const actionBody =
    parsed && !("error" in parsed) ? parsed : null;

  await writeHostDeviceActionAudit(
    actor ?? "anonymous",
    ip,
    actionBody,
    result.auditResult
  );

  if (result.status === 202) {
    return NextResponse.json(result.body, { status: 202 });
  }

  const payload: Record<string, unknown> = { error: result.error };
  if ("confirmLine" in result && result.confirmLine) {
    payload.confirmLine = result.confirmLine;
  }
  return NextResponse.json(payload, { status: result.status });
}