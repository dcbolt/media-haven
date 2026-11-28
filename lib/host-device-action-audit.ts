import { supabaseAdmin } from "./supabase.ts";
import {
  deviceActionAuditPayload,
  type DeviceActionBody,
} from "./host-device-action.ts";

export type AuditWriter = (row: Record<string, unknown>) => Promise<void>;

/** Insert audit row; falls back to structured log when DB unavailable. */
export async function writeHostDeviceActionAudit(
  actor: string,
  ip: string,
  body: DeviceActionBody | null,
  result: string,
  writer?: AuditWriter
): Promise<void> {
  const row = deviceActionAuditPayload(body, result, actor, ip);
  if (writer) {
    await writer(row);
    return;
  }
  const db = supabaseAdmin();
  if (db) {
    try {
      await db.from("host_device_action_audit").insert({
        actor,
        ip,
        device_kind: row.device_kind,
        device_id: row.device_id,
        action: row.action,
        params: row.params,
        result,
        created_at: row.at,
      });
      return;
    } catch {
      // table not migrated yet — log
    }
  }
  console.log(
    JSON.stringify({ kind: "host_device_action_audit", ...row })
  );
}