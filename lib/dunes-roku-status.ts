import type { SupabaseClient } from "@supabase/supabase-js";
import { verifyDunesStayFeedBearer } from "./dunes-stay-feed-auth.ts";
import { isSupabaseSchemaMissingError } from "./dunes-db-grace.ts";
import { supabaseAdmin } from "./supabase.ts";

const NO_STORE = { "Cache-Control": "no-store" } as const;
const MAX_DEVICES = 32;
const MAX_FIELD_LEN = 128;
const FORBIDDEN_KEYS =
  /^(ip|ip_address|lan_ip|local_ip|user_?agent|password|token|wifi|ssid|guest|email|phone)$/i;

export type DunesHouse = "turtle" | "shell";

export type RokuDeviceReport = {
  house: DunesHouse;
  room: string;
  device_key: string;
  power_state: string | null;
  active_app: string | null;
  player_state: string | null;
  last_play_at: string | null;
  last_activity_at: string | null;
  reported_at: string;
};

export type RokuStatusRow = RokuDeviceReport & { updated_at: string };

export type DunesRouteResult = {
  status: number;
  body: Record<string, unknown>;
  headers: Record<string, string>;
};

function routeJson(
  status: number,
  body: Record<string, unknown>
): DunesRouteResult {
  return { status, body, headers: { ...NO_STORE } };
}

function clip(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s) return null;
  return s.slice(0, max);
}

function parseIso(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s) return null;
  const t = Date.parse(s);
  if (!Number.isFinite(t)) return null;
  return new Date(t).toISOString();
}

function payloadHasForbiddenKeys(value: unknown): boolean {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) {
    return value.some((entry) => payloadHasForbiddenKeys(entry));
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_KEYS.test(key)) return true;
    if (payloadHasForbiddenKeys(obj[key])) return true;
  }
  return false;
}

export function parseRokuStatusBody(
  raw: unknown
):
  | { ok: true; devices: RokuDeviceReport[] }
  | { ok: false; reason: "invalid" } {
  if (!raw || typeof raw !== "object") return { ok: false, reason: "invalid" };
  if (payloadHasForbiddenKeys(raw)) return { ok: false, reason: "invalid" };
  const root = raw as Record<string, unknown>;

  const list = Array.isArray(root.devices)
    ? root.devices
    : root.house
      ? [root]
      : null;
  if (!list || list.length === 0 || list.length > MAX_DEVICES) {
    return { ok: false, reason: "invalid" };
  }

  const devices: RokuDeviceReport[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") return { ok: false, reason: "invalid" };
    const o = item as Record<string, unknown>;
    if (payloadHasForbiddenKeys(o)) return { ok: false, reason: "invalid" };
    const house = o.house;
    if (house !== "turtle" && house !== "shell") {
      return { ok: false, reason: "invalid" };
    }
    const device_key = clip(o.device_key, MAX_FIELD_LEN);
    const room = clip(o.room, MAX_FIELD_LEN);
    const reported_at = parseIso(o.reported_at);
    if (!device_key || !room || !reported_at) {
      return { ok: false, reason: "invalid" };
    }
    devices.push({
      house,
      room,
      device_key,
      power_state: clip(o.power_state, MAX_FIELD_LEN),
      active_app: clip(o.active_app, MAX_FIELD_LEN),
      player_state: clip(o.player_state, MAX_FIELD_LEN),
      last_play_at: parseIso(o.last_play_at),
      last_activity_at: parseIso(o.last_activity_at),
      reported_at,
    });
  }
  return { ok: true, devices };
}

function stateChanged(
  prev: Pick<
    RokuStatusRow,
    "power_state" | "active_app" | "player_state"
  > | null,
  next: RokuDeviceReport
): boolean {
  if (!prev) return true;
  return (
    prev.power_state !== next.power_state ||
    prev.active_app !== next.active_app ||
    prev.player_state !== next.player_state
  );
}

export async function upsertRokuStatusReports(
  db: SupabaseClient,
  devices: RokuDeviceReport[]
): Promise<{ ok: true } | { ok: false; reason: "db-error" | "not-migrated" }> {
  const now = new Date().toISOString();
  for (const d of devices) {
    const { data: existing, error: readErr } = await db
      .from("dunes_roku_status")
      .select("power_state, active_app, player_state")
      .eq("house", d.house)
      .eq("device_key", d.device_key)
      .maybeSingle();
    if (readErr) {
      if (isSupabaseSchemaMissingError(readErr)) {
        return { ok: false, reason: "not-migrated" };
      }
      return { ok: false, reason: "db-error" };
    }

    const row = {
      house: d.house,
      room: d.room,
      device_key: d.device_key,
      power_state: d.power_state,
      active_app: d.active_app,
      player_state: d.player_state,
      last_play_at: d.last_play_at,
      last_activity_at: d.last_activity_at,
      reported_at: d.reported_at,
      updated_at: now,
    };

    const { error: upsertErr } = await db
      .from("dunes_roku_status")
      .upsert(row, { onConflict: "house,device_key" });
    if (upsertErr) {
      if (isSupabaseSchemaMissingError(upsertErr)) {
        return { ok: false, reason: "not-migrated" };
      }
      return { ok: false, reason: "db-error" };
    }

    if (stateChanged(existing as RokuStatusRow | null, d)) {
      const { error: histErr } = await db.from("dunes_roku_history").insert({
        house: d.house,
        room: d.room,
        device_key: d.device_key,
        power_state: d.power_state,
        active_app: d.active_app,
        player_state: d.player_state,
        recorded_at: d.reported_at,
      });
      if (histErr) {
        if (isSupabaseSchemaMissingError(histErr)) {
          return { ok: false, reason: "not-migrated" };
        }
        return { ok: false, reason: "db-error" };
      }
    }
  }
  return { ok: true };
}

export async function loadRokuStatusForHost(
  db: SupabaseClient
): Promise<RokuStatusRow[] | null> {
  const { data, error } = await db
    .from("dunes_roku_status")
    .select(
      "house, room, device_key, power_state, active_app, player_state, last_play_at, last_activity_at, reported_at, updated_at"
    )
    .order("house")
    .order("room");
  if (error) {
    if (isSupabaseSchemaMissingError(error)) return null;
    return null;
  }
  return (data ?? []) as RokuStatusRow[];
}

export type RokuStatusRouteDeps = {
  getDb: () => SupabaseClient | null;
  nowMs: () => number;
};

const defaultRokuDeps = (): RokuStatusRouteDeps => ({
  getDb: () => supabaseAdmin(),
  nowMs: () => Date.now(),
});

export async function runDunesRokuStatusIngest(
  body: unknown,
  deps: Partial<RokuStatusRouteDeps> = {}
): Promise<DunesRouteResult> {
  const { getDb } = { ...defaultRokuDeps(), ...deps };

  const parsed = parseRokuStatusBody(body);
  if (!parsed.ok) {
    return routeJson(400, { error: "invalid-payload" });
  }

  const db = getDb();
  if (!db) {
    return routeJson(503, { error: "storage-not-configured" });
  }

  try {
    const written = await upsertRokuStatusReports(db, parsed.devices);
    if (!written.ok) {
      if (written.reason === "not-migrated") {
        return routeJson(503, { error: "storage-not-ready" });
      }
      return routeJson(500, { error: "write-failed" });
    }
  } catch {
    return routeJson(500, { error: "write-failed" });
  }

  return routeJson(200, { ok: true, count: parsed.devices.length });
}

export async function runDunesRokuStatusPost(
  authorizationHeader: string | null,
  body: unknown,
  deps: Partial<RokuStatusRouteDeps> = {}
): Promise<DunesRouteResult> {
  if (!verifyDunesStayFeedBearer(authorizationHeader)) {
    return routeJson(401, { error: "unauthorized" });
  }
  return runDunesRokuStatusIngest(body, deps);
}