import { randomUUID } from "crypto";
import type { DeviceKind } from "./host-device-action.ts";
import { sonosVolumeFromParams } from "./sonos-device-action-params.ts";
import {
  sonosVolumeAllowed,
  sonosVolumeCap,
  type SonosZoneKind,
} from "./sonos-policy.ts";
import { FLORIDA_HAVENS_ORG_ID } from "./org.ts";
import { patchOrgSettingsMutate } from "./org-settings-cas.ts";
import { supabaseAdmin } from "./supabase.ts";

/** Outbound poll queue: fh-agent-dunes GETs pending rows (no inbound LAN from cloud). */
export const HOST_NODE_COMMAND_TTL_MS = 120_000;
export const HOST_NODE_COMMAND_MAX = 32;

export type HostNodeQueuedCommand = {
  id: string;
  deviceKind: DeviceKind;
  deviceId: string;
  action: string;
  params: Record<string, unknown>;
  actor: string;
  enqueuedAt: string;
  expiresAt: string;
  status: "pending" | "claimed" | "done" | "failed" | "expired";
  sonosZone?: SonosZoneKind;
  /** Resolved Sonos RINCON id when deviceKind=sonos (never stored in audit params). */
  sonosHardwareId?: string | null;
  volumeCap?: number;
  claimedAt?: string;
  finishedAt?: string;
  nodeError?: string;
};

type Settings = Record<string, unknown>;

function readQueue(raw: unknown): HostNodeQueuedCommand[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r) => r && typeof r === "object") as HostNodeQueuedCommand[];
}

function pruneQueue(
  rows: HostNodeQueuedCommand[],
  nowMs: number
): HostNodeQueuedCommand[] {
  const out: HostNodeQueuedCommand[] = [];
  for (const row of rows) {
    const exp = Date.parse(row.expiresAt);
    if (row.status === "pending" || row.status === "claimed") {
      if (Number.isFinite(exp) && exp <= nowMs) {
        out.push({ ...row, status: "expired", finishedAt: new Date(nowMs).toISOString() });
        continue;
      }
    }
    if (row.status === "done" || row.status === "failed" || row.status === "expired") {
      const fin = row.finishedAt ? Date.parse(row.finishedAt) : exp;
      if (Number.isFinite(fin) && nowMs - fin > 24 * 3600_000) continue;
    }
    out.push(row);
  }
  return out.slice(-HOST_NODE_COMMAND_MAX);
}

function isSonosVolumeAction(action: string): boolean {
  return action === "set_volume" || action === "volume";
}

/** Re-check ET volume cap at node poll/claim (S-4151). */
export function hostNodeVolumeRejectedAtClaim(
  row: HostNodeQueuedCommand,
  at: Date
): { rejected: true; row: HostNodeQueuedCommand } | { rejected: false } {
  if (row.deviceKind !== "sonos" || !isSonosVolumeAction(row.action)) {
    return { rejected: false };
  }
  const zone: SonosZoneKind = row.sonosZone ?? "indoor";
  const vol = sonosVolumeFromParams(row.params);
  if (vol === null) {
    return {
      rejected: true,
      row: {
        ...row,
        status: "failed",
        finishedAt: at.toISOString(),
        nodeError: "rejected_invalid_volume_params_at_claim",
      },
    };
  }
  const check = sonosVolumeAllowed(vol, zone, at);
  if (check.ok) return { rejected: false };
  return {
    rejected: true,
    row: {
      ...row,
      status: "failed",
      finishedAt: at.toISOString(),
      volumeCap: check.cap,
      nodeError: `rejected_volume_cap_at_claim_${check.cap}`,
    },
  };
}

function hostNodeQueueStateChanged(
  before: HostNodeQueuedCommand[],
  after: HostNodeQueuedCommand[]
): boolean {
  if (before.length !== after.length) return true;
  const byId = new Map(before.map((r) => [r.id, r]));
  for (const row of after) {
    const prev = byId.get(row.id);
    if (!prev) return true;
    if (
      prev.status !== row.status ||
      prev.claimedAt !== row.claimedAt ||
      prev.finishedAt !== row.finishedAt ||
      prev.nodeError !== row.nodeError ||
      prev.volumeCap !== row.volumeCap
    ) {
      return true;
    }
  }
  return false;
}

/** In-memory claim pass (unit tests + CAS mutate). */
export function claimHostNodeQueueRows(
  rows: HostNodeQueuedCommand[],
  now: Date
): {
  queue: HostNodeQueuedCommand[];
  claimed: HostNodeQueuedCommand[];
  changed: boolean;
} {
  const nowMs = now.getTime();
  const claimed: HostNodeQueuedCommand[] = [];
  const pruned = pruneQueue(rows, nowMs);
  let changed = hostNodeQueueStateChanged(rows, pruned);
  const queue = pruned.map((row) => {
    if (row.status !== "pending") return row;
    const exp = Date.parse(row.expiresAt);
    if (!Number.isFinite(exp) || exp <= nowMs) {
      changed = true;
      return { ...row, status: "expired" as const, finishedAt: now.toISOString() };
    }
    const volReject = hostNodeVolumeRejectedAtClaim(row, now);
    if (volReject.rejected) {
      changed = true;
      return volReject.row;
    }
    const zone = row.sonosZone ?? "indoor";
    const volumeCap =
      row.deviceKind === "sonos" && isSonosVolumeAction(row.action)
        ? sonosVolumeCap(zone, now)
        : row.volumeCap;
    const next: HostNodeQueuedCommand = {
      ...row,
      status: "claimed",
      claimedAt: now.toISOString(),
      volumeCap,
    };
    changed = true;
    claimed.push(next);
    return next;
  });
  return { queue, claimed, changed };
}

/** CAS-safe mutate for node claim (clears sink each attempt; no-op when unchanged). */
export function mutateOrgSettingsForNodeClaim(
  prev: Record<string, unknown>,
  now: Date,
  claimedSink: HostNodeQueuedCommand[]
): Record<string, unknown> | null {
  claimedSink.length = 0;
  const { queue, claimed, changed } = claimHostNodeQueueRows(
    readQueue(prev.hostNodeDeviceQueue),
    now
  );
  claimedSink.push(...claimed);
  if (!changed) return null;
  return { ...prev, hostNodeDeviceQueue: queue };
}

export async function readHostNodeDeviceQueue(
  orgId: string = FLORIDA_HAVENS_ORG_ID
): Promise<HostNodeQueuedCommand[]> {
  const db = supabaseAdmin();
  if (!db) return [];
  const { data } = await db.from("orgs").select("settings").eq("id", orgId).maybeSingle();
  const s = (data?.settings && typeof data.settings === "object" ? data.settings : {}) as Settings;
  const now = Date.now();
  return pruneQueue(readQueue(s.hostNodeDeviceQueue), now);
}

export async function enqueueHostNodeDeviceCommand(input: {
  deviceKind: DeviceKind;
  deviceId: string;
  action: string;
  params: Record<string, unknown>;
  actor: string;
  sonosZone?: SonosZoneKind;
  sonosHardwareId?: string | null;
  volumeCap?: number;
  now?: Date;
  orgId?: string;
}): Promise<
  | { ok: true; command: HostNodeQueuedCommand }
  | { ok: false; error: "no_database" | "queue_full" | "settings_conflict" }
> {
  const db = supabaseAdmin();
  if (!db) return { ok: false, error: "no_database" };
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const orgId = input.orgId ?? FLORIDA_HAVENS_ORG_ID;
  const cmd: HostNodeQueuedCommand = {
    id: randomUUID(),
    deviceKind: input.deviceKind,
    deviceId: input.deviceId,
    action: input.action,
    params: input.params,
    actor: input.actor,
    enqueuedAt: now.toISOString(),
    expiresAt: new Date(nowMs + HOST_NODE_COMMAND_TTL_MS).toISOString(),
    status: "pending",
    sonosZone: input.sonosZone,
    sonosHardwareId: input.sonosHardwareId ?? undefined,
    volumeCap: input.volumeCap,
  };

  const existing = await readHostNodeDeviceQueue(orgId);
  const pending = existing.filter(
    (c) => c.status === "pending" || c.status === "claimed"
  );
  if (pending.length >= HOST_NODE_COMMAND_MAX) {
    return { ok: false, error: "queue_full" };
  }

  const r = await patchOrgSettingsMutate(
    orgId,
    (prev) => {
      const q = pruneQueue(readQueue(prev.hostNodeDeviceQueue), nowMs);
      return { ...prev, hostNodeDeviceQueue: [...q, cmd] };
    },
    db
  );
  if (!r.ok) return { ok: false, error: "settings_conflict" };
  return { ok: true, command: cmd };
}

export async function claimPendingHostNodeCommands(
  orgId: string = FLORIDA_HAVENS_ORG_ID,
  now: Date = new Date()
): Promise<HostNodeQueuedCommand[]> {
  const db = supabaseAdmin();
  if (!db) return [];
  const claimedOut: HostNodeQueuedCommand[] = [];

  const r = await patchOrgSettingsMutate(
    orgId,
    (prev) => mutateOrgSettingsForNodeClaim(prev, now, claimedOut),
    db
  );
  if (!r.ok) return [];
  return claimedOut;
}

export async function finishHostNodeCommands(
  acks: { id: string; ok: boolean; error?: string }[],
  orgId: string = FLORIDA_HAVENS_ORG_ID
): Promise<{ ok: boolean }> {
  const db = supabaseAdmin();
  if (!db) return { ok: false };
  const now = new Date().toISOString();
  const byId = new Map(acks.map((a) => [a.id, a]));

  const r = await patchOrgSettingsMutate(
    orgId,
    (prev) => {
      const q = readQueue(prev.hostNodeDeviceQueue).map((row) => {
        const ack = byId.get(row.id);
        if (!ack) return row;
        return {
          ...row,
          status: ack.ok ? ("done" as const) : ("failed" as const),
          finishedAt: now,
          nodeError: ack.error ? String(ack.error).slice(0, 200) : undefined,
        };
      });
      return { ...prev, hostNodeDeviceQueue: q };
    },
    db
  );
  return { ok: r.ok };
}

/** Payload shape returned to fh-agent-dunes on GET (no host email). */
export function nodePollPayload(cmd: HostNodeQueuedCommand): Record<string, unknown> {
  return {
    id: cmd.id,
    deviceKind: cmd.deviceKind,
    deviceId: cmd.deviceId,
    action: cmd.action,
    params: cmd.params,
    enqueuedAt: cmd.enqueuedAt,
    expiresAt: cmd.expiresAt,
    sonosZone: cmd.sonosZone,
    sonosHardwareId: cmd.sonosHardwareId ?? null,
    volumeCap: cmd.volumeCap,
  };
}