/**
 * Persistence for ops tasks and the vendor directory.
 *
 * Tasks live on `properties.settings.opsTasks` (column from migration 0011).
 * Writes merge that key and leave playlists, feeds, and ambience in place.
 * Task text is scrubbed in `lib/ops-maintenance.ts` before it is written,
 * because the player already loads this settings object.
 *
 * Vendor phone and email live only on `orgs.settings.opsDirectory` for the
 * Florida Havens org. They are not written onto a property. Summary routes
 * must call `buildOpsSummary` / `sealSummary` and must not return this list.
 *
 * Reads of reservation dates use the `reservations` table already filled by
 * sync. This file does not call Guesty.
 *
 * No new migration. See the schema note in `lib/ops-maintenance.ts`.
 */

import {
  OPS_TASKS_SETTINGS_KEY,
  type OpsTask,
  type OpsVendor,
  type StaySpan,
  type TaskStatus,
  TASK_STATUSES,
  parseVendorDraft,
  settingsWithTasks,
  settingsWithVendors,
  tasksFromSettings,
  vendorsFromSettings,
  type VendorDraftInput,
} from "./ops-maintenance";
import { getFloridaHavensOrgId } from "./org";
import { patchOrgSettingsMutate } from "./org-settings-cas";
import { supabaseAdmin } from "./supabase";

const PROPERTY_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Same active-stay filter the host dashboard already uses. Not a Guesty call. */
const ACTIVE_STAY_STATUSES = ["confirmed", "reserved", "checked_in"];

export interface OpsProperty {
  id: string;
  name: string;
}

function settingsRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>) };
  }
  return {};
}

function missingColumn(error: { message?: string; code?: string } | null, column: string): boolean {
  if (!error) return false;
  const code = String(error.code ?? "");
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "42703" ||
    code === "PGRST204" ||
    (msg.includes(column.toLowerCase()) &&
      (msg.includes("does not exist") || msg.includes("schema cache")))
  );
}

export async function listOpsProperties(): Promise<
  { ok: true; properties: OpsProperty[] } | { ok: false; error: "database unavailable" }
> {
  const db = supabaseAdmin();
  if (!db) return { ok: false, error: "database unavailable" };
  try {
    const orgId = getFloridaHavensOrgId();
    const scoped = await db
      .from("properties")
      .select("id, name")
      .eq("org_id", orgId)
      .order("name");
    const rows = scoped.error && missingColumn(scoped.error, "org_id")
      ? (await db.from("properties").select("id, name").order("name")).data
      : scoped.error
        ? null
        : scoped.data;
    if (!rows) return { ok: false, error: "database unavailable" };
    return {
      ok: true,
      properties: rows
        .filter((row) => typeof row.id === "string" && typeof row.name === "string")
        .map((row) => ({ id: row.id as string, name: row.name as string })),
    };
  } catch {
    return { ok: false, error: "database unavailable" };
  }
}

async function propertyGate(
  propertyId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const list = await listOpsProperties();
  if (!list.ok) return { ok: false, error: "database unavailable" };
  if (!list.properties.some((property) => property.id === propertyId)) {
    return { ok: false, error: "bad property" };
  }
  return { ok: true };
}

export async function listOpsTasks(propertyId?: string): Promise<OpsTask[]> {
  const db = supabaseAdmin();
  if (!db) return [];
  const list = await listOpsProperties();
  if (!list.ok) return [];
  const ids = propertyId
    ? list.properties.filter((property) => property.id === propertyId).map((property) => property.id)
    : list.properties.map((property) => property.id);
  if (ids.length === 0) return [];
  try {
    const { data, error } = await db
      .from("properties")
      .select(`id, settings`)
      .in("id", ids);
    if (error || !data) return [];
    const tasks: OpsTask[] = [];
    for (const row of data) {
      if (typeof row.id !== "string") continue;
      tasks.push(...tasksFromSettings(row.settings, row.id));
    }
    return tasks;
  } catch {
    return [];
  }
}

async function readPropertySettings(
  propertyId: string
): Promise<Record<string, unknown> | null> {
  const db = supabaseAdmin();
  if (!db) return null;
  try {
    const { data, error } = await db
      .from("properties")
      .select("settings")
      .eq("id", propertyId)
      .maybeSingle();
    if (error || !data) return null;
    return settingsRecord(data.settings);
  } catch {
    return null;
  }
}

async function writePropertySettings(
  propertyId: string,
  settings: Record<string, unknown>
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = supabaseAdmin();
  if (!db) return { ok: false, error: "database unavailable" };
  if (JSON.stringify(settings).length > 400_000) {
    return { ok: false, error: "could not save task" };
  }
  try {
    const { error } = await db.from("properties").update({ settings }).eq("id", propertyId);
    if (error) return { ok: false, error: "could not save task" };
    return { ok: true };
  } catch {
    return { ok: false, error: "could not save task" };
  }
}

/** Read-modify-write one property. A failed read does not replace the list. */
async function mutatePropertyTasks(
  propertyId: string,
  mutate: (tasks: OpsTask[]) => { ok: true; tasks: OpsTask[] } | { ok: false; error: string }
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!PROPERTY_UUID.test(propertyId)) return { ok: false, error: "bad property" };
  const gate = await propertyGate(propertyId);
  if (!gate.ok) return gate;
  const settings = await readPropertySettings(propertyId);
  if (!settings) return { ok: false, error: "could not save task" };
  const existing = tasksFromSettings(settings, propertyId);
  const next = mutate(existing);
  if (!next.ok) return next;
  return writePropertySettings(propertyId, settingsWithTasks(settings, next.tasks));
}

export async function createOpsTask(
  task: OpsTask
): Promise<{ ok: true } | { ok: false; error: string }> {
  return mutatePropertyTasks(task.propertyId, (existing) => {
    if (existing.length >= 80) return { ok: false, error: "task list is full" };
    return { ok: true, tasks: [...existing, { ...task, propertyId: task.propertyId }] };
  });
}

export async function updateOpsTask(
  task: OpsTask
): Promise<{ ok: true } | { ok: false; error: string }> {
  return mutatePropertyTasks(task.propertyId, (existing) => {
    const index = existing.findIndex((row) => row.id === task.id);
    if (index < 0) return { ok: false, error: "task not found" };
    const next = existing.slice();
    next[index] = { ...task, propertyId: task.propertyId };
    return { ok: true, tasks: next };
  });
}

export function isTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUSES as readonly string[]).includes(value);
}

export async function listVendors(): Promise<OpsVendor[]> {
  const db = supabaseAdmin();
  if (!db) return [];
  try {
    const { data, error } = await db
      .from("orgs")
      .select("settings")
      .eq("id", getFloridaHavensOrgId())
      .maybeSingle();
    if (error || !data) return [];
    return vendorsFromSettings(data.settings);
  } catch {
    return [];
  }
}

export async function addVendor(
  input: VendorDraftInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = parseVendorDraft(input);
  if (!parsed.ok) return parsed;
  const db = supabaseAdmin();
  if (!db) return { ok: false, error: "database unavailable" };
  const existing = await listVendors();
  if (existing.length >= 100) return { ok: false, error: "directory is full" };
  const vendor = parsed.vendor;
  try {
    const result = await patchOrgSettingsMutate(
      getFloridaHavensOrgId(),
      (prev) => {
        const current = vendorsFromSettings(prev);
        if (current.length >= 100) return null;
        return settingsWithVendors(prev, [...current, vendor]);
      },
      db
    );
    if (!result.ok) return { ok: false, error: "could not save vendor" };
    return { ok: true };
  } catch {
    return { ok: false, error: "could not save vendor" };
  }
}

export async function loadStaySpans(propertyId?: string): Promise<{
  loaded: boolean;
  stays: StaySpan[];
}> {
  const db = supabaseAdmin();
  if (!db) return { loaded: false, stays: [] };
  const list = await listOpsProperties();
  if (!list.ok) return { loaded: false, stays: [] };
  const ids = propertyId
    ? list.properties.filter((property) => property.id === propertyId).map((property) => property.id)
    : list.properties.map((property) => property.id);
  if (ids.length === 0) return { loaded: true, stays: [] };
  try {
    const { data, error } = await db
      .from("reservations")
      .select("property_id, check_in, check_out, status")
      .in("property_id", ids)
      .in("status", ACTIVE_STAY_STATUSES);
    if (error || !data) return { loaded: false, stays: [] };
    const stays: StaySpan[] = [];
    for (const row of data) {
      const id = typeof row.property_id === "string" ? row.property_id : "";
      const checkIn = String(row.check_in ?? "").slice(0, 10);
      const checkOut = String(row.check_out ?? "").slice(0, 10);
      if (!id || checkIn.length < 10 || checkOut.length < 10) continue;
      stays.push({ propertyId: id, checkIn, checkOut });
    }
    return { loaded: true, stays };
  } catch {
    return { loaded: false, stays: [] };
  }
}

export const TASKS_SETTINGS_KEY = OPS_TASKS_SETTINGS_KEY;
