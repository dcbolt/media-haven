import { supabaseAdmin } from "./supabase.ts";
import {
  deviceActionAuditPayload,
  type DeviceActionBody,
} from "./host-device-action.ts";
import { hashAuditIp, sanitizeAuditParams } from "./host-device-action-request.ts";

export type AuditWriter = (row: Record<string, unknown>) => Promise<void>;

const REDACTED_ACTOR = "[unauthenticated]";

function auditWriteFailedLog(): void {
  console.log(
    JSON.stringify({ kind: "host_device_action_audit_write_failed" })
  );
}

/** Minimal row on 401 — no caller params, no email (F-7473). */
export async function writeUnauthorizedDeviceActionAudit(
  ip: string,
  writer?: AuditWriter
): Promise<void> {
  const row = {
    actor: REDACTED_ACTOR,
    ip: hashAuditIp(ip),
    device_kind: null,
    device_id: null,
    action: null,
    params: null,
    result: "unauthorized",
    at: new Date().toISOString(),
  };
  if (writer) {
    await writer(row);
    return;
  }
  const db = supabaseAdmin();
  if (!db) {
    console.log(JSON.stringify({ kind: "host_device_action_audit", ...row }));
    return;
  }
  const { error } = await db.from("host_device_action_audit").insert({
    actor: row.actor,
    ip: row.ip,
    device_kind: null,
    device_id: null,
    action: null,
    params: null,
    result: row.result,
    created_at: row.at,
  });
  if (error) auditWriteFailedLog();
}

/** Insert audit row; falls back to PII-free log on failure (F-7477). */
export async function writeHostDeviceActionAudit(
  actor: string,
  ip: string,
  body: DeviceActionBody | null,
  result: string,
  writer?: AuditWriter
): Promise<void> {
  const cappedBody =
    body && body.params
      ? { ...body, params: sanitizeAuditParams(body.params) ?? {} }
      : body;
  const row = deviceActionAuditPayload(cappedBody, result, actor, ip);
  if (writer) {
    try {
      await writer(row);
    } catch {
      auditWriteFailedLog();
    }
    return;
  }
  const db = supabaseAdmin();
  if (db) {
    const { error } = await db.from("host_device_action_audit").insert({
      actor,
      ip,
      device_kind: row.device_kind,
      device_id: row.device_id,
      action: row.action,
      params: row.params,
      result,
      created_at: row.at,
    });
    if (!error) return;
    auditWriteFailedLog();
    return;
  }
  console.log(
    JSON.stringify({ kind: "host_device_action_audit", ...row })
  );
}