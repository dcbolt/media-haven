import { createHash } from "crypto";

/** Max JSON body for device-action (F-7473). */
export const MAX_DEVICE_ACTION_BODY_BYTES = 16_384;

/** Max serialized params stored in audit (bytes). */
export const MAX_AUDIT_PARAMS_BYTES = 2048;

export function hashAuditIp(ip: string): string {
  return createHash("sha256").update(ip || "unknown").digest("hex").slice(0, 16);
}

export function deviceActionBodyTooLarge(
  contentLengthHeader: string | null,
  byteLength: number
): boolean {
  const declared = Number(contentLengthHeader ?? "0");
  if (Number.isFinite(declared) && declared > MAX_DEVICE_ACTION_BODY_BYTES) {
    return true;
  }
  return byteLength > MAX_DEVICE_ACTION_BODY_BYTES;
}

export function sanitizeAuditParams(
  params: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  if (!params || typeof params !== "object") return null;
  let json = JSON.stringify(params);
  if (json.length <= MAX_AUDIT_PARAMS_BYTES) return params;
  const slim: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) {
    if (Object.keys(slim).length >= 12) break;
    const t = typeof v;
    if (t === "string") slim[k] = (v as string).slice(0, 120);
    else if (t === "number" || t === "boolean" || v === null) slim[k] = v;
  }
  slim._truncated = true;
  json = JSON.stringify(slim);
  if (json.length > MAX_AUDIT_PARAMS_BYTES) {
    return { _truncated: true };
  }
  return slim;
}