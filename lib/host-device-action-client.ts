export type HostDeviceActionKind = "tv" | "sonos" | "climate";

export type HostDeviceActionRequest = {
  deviceKind: HostDeviceActionKind;
  deviceId: string;
  action: string;
  params?: Record<string, unknown>;
  confirmStreamingAcknowledged?: boolean;
};

export type HostDeviceActionResponse = {
  ok: boolean;
  status: number;
  data: Record<string, unknown>;
};

export async function postHostDeviceAction(
  body: HostDeviceActionRequest
): Promise<HostDeviceActionResponse> {
  const res = await fetch("/api/host/device-action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data };
}

export function hostDeviceActionToastMessage(
  status: number,
  data: Record<string, unknown>
): { kind: "success" | "error"; text: string } {
  if (status === 202) {
    const msg =
      typeof data.message === "string"
        ? data.message
        : "Command accepted for processing.";
    return { kind: "success", text: msg };
  }
  if (status === 409) {
    const line =
      typeof data.confirmLine === "string"
        ? data.confirmLine
        : "A guest may be watching or listening — confirm and try again.";
    return { kind: "error", text: line };
  }
  const err =
    typeof data.message === "string"
      ? data.message
      : typeof data.error === "string"
        ? String(data.error).replace(/_/g, " ")
        : `Request failed (${status})`;
  return { kind: "error", text: err };
}