import type { SupabaseClient } from "@supabase/supabase-js";
import { verifyDunesStayFeedBearer } from "./dunes-stay-feed-auth.ts";
import { isSupabaseSchemaMissingError } from "./dunes-db-grace.ts";
import { supabaseAdmin } from "./supabase.ts";
import type { DunesHouse } from "./dunes-roku-status.ts";

const NO_STORE = { "Cache-Control": "no-store" } as const;
const MAX_CONTROLLER_KEY = 64;
const CONTROL_KEYS =
  /^(set_|turn_|enable_|disable_|command|control(?:$|_)|writes$|heat_mode|pump_mode|valve|relay)/i;
const FORBIDDEN_KEYS =
  /^(ip|ip_address|lan_ip|local_ip|host|hostname|user_?agent|password|token|wifi|mac|mac_address)$/i;

export function poolPayloadHasRejectedKeys(value: unknown): boolean {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) {
    return value.some((entry) => poolPayloadHasRejectedKeys(entry));
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_KEYS.test(key) || CONTROL_KEYS.test(key)) return true;
    if (poolPayloadHasRejectedKeys(obj[key])) return true;
  }
  return false;
}

export type PoolTelemetryPublic = {
  controller_key: string;
  pool_temp_f: number | null;
  spa_temp_f: number | null;
  air_temp_f: number | null;
  pool_heater_on: boolean;
  spa_heater_on: boolean;
  pump_on: boolean;
  reported_at: string;
};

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

function boolField(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === 1 || value === "1") return true;
  if (value === "false" || value === 0 || value === "0") return false;
  return fallback;
}

function tempField(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (n < -20 || n > 120) return null;
  return Math.round(n * 10) / 10;
}

function parseIso(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s) return null;
  const t = Date.parse(s);
  if (!Number.isFinite(t)) return null;
  return new Date(t).toISOString();
}

function parseControllerKey(value: unknown): string | null {
  if (value === undefined) return "default";
  if (typeof value !== "string") return null;
  const s = value.trim().slice(0, MAX_CONTROLLER_KEY);
  return s || null;
}

export function parsePoolStatusBody(
  raw: unknown
):
  | { ok: true; reports: { house: DunesHouse; telemetry: PoolTelemetryPublic }[] }
  | { ok: false; reason: "invalid" } {
  if (!raw || typeof raw !== "object") return { ok: false, reason: "invalid" };
  if (poolPayloadHasRejectedKeys(raw)) return { ok: false, reason: "invalid" };
  const root = raw as Record<string, unknown>;

  const list = Array.isArray(root.houses)
    ? root.houses
    : root.house
      ? [root]
      : null;
  if (!list || list.length === 0 || list.length > 2) {
    return { ok: false, reason: "invalid" };
  }

  const reports: { house: DunesHouse; telemetry: PoolTelemetryPublic }[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") return { ok: false, reason: "invalid" };
    const o = item as Record<string, unknown>;
    if (poolPayloadHasRejectedKeys(o)) return { ok: false, reason: "invalid" };
    const house = o.house;
    if (house !== "turtle" && house !== "shell") {
      return { ok: false, reason: "invalid" };
    }
    const controller_key = parseControllerKey(o.controller_key);
    if (!controller_key) return { ok: false, reason: "invalid" };
    const reported_at = parseIso(o.reported_at);
    if (!reported_at) return { ok: false, reason: "invalid" };

    reports.push({
      house,
      telemetry: {
        controller_key,
        pool_temp_f: tempField(o.pool_temp_f),
        spa_temp_f: tempField(o.spa_temp_f),
        air_temp_f: tempField(o.air_temp_f),
        pool_heater_on: boolField(o.pool_heater_on),
        spa_heater_on: boolField(o.spa_heater_on),
        pump_on: boolField(o.pump_on),
        reported_at,
      },
    });
  }
  return { ok: true, reports };
}

export async function upsertPoolTelemetry(
  db: SupabaseClient,
  reports: { house: DunesHouse; telemetry: PoolTelemetryPublic }[]
): Promise<{ ok: true } | { ok: false; reason: "db-error" | "not-migrated" }> {
  const now = new Date().toISOString();
  for (const r of reports) {
    const { error } = await db.from("dunes_pool_telemetry").upsert(
      {
        house: r.house,
        controller_key: r.telemetry.controller_key,
        pool_temp_f: r.telemetry.pool_temp_f,
        spa_temp_f: r.telemetry.spa_temp_f,
        air_temp_f: r.telemetry.air_temp_f,
        pool_heater_on: r.telemetry.pool_heater_on,
        spa_heater_on: r.telemetry.spa_heater_on,
        pump_on: r.telemetry.pump_on,
        reported_at: r.telemetry.reported_at,
        updated_at: now,
      },
      { onConflict: "house" }
    );
    if (error) {
      if (isSupabaseSchemaMissingError(error)) {
        return { ok: false, reason: "not-migrated" };
      }
      return { ok: false, reason: "db-error" };
    }
  }
  return { ok: true };
}

export async function loadPoolTelemetryByHouse(
  db: SupabaseClient
): Promise<Record<DunesHouse, PoolTelemetryPublic | null> | null> {
  const { data, error } = await db
    .from("dunes_pool_telemetry")
    .select(
      "house, controller_key, pool_temp_f, spa_temp_f, air_temp_f, pool_heater_on, spa_heater_on, pump_on, reported_at"
    );
  if (error) {
    if (isSupabaseSchemaMissingError(error)) return null;
    return null;
  }
  const out: Record<DunesHouse, PoolTelemetryPublic | null> = {
    turtle: null,
    shell: null,
  };
  for (const row of data ?? []) {
    const house = row.house as DunesHouse;
    if (house !== "turtle" && house !== "shell") continue;
    out[house] = {
      controller_key: String(row.controller_key ?? "default"),
      pool_temp_f:
        row.pool_temp_f == null ? null : Number(row.pool_temp_f),
      spa_temp_f: row.spa_temp_f == null ? null : Number(row.spa_temp_f),
      air_temp_f: row.air_temp_f == null ? null : Number(row.air_temp_f),
      pool_heater_on: Boolean(row.pool_heater_on),
      spa_heater_on: Boolean(row.spa_heater_on),
      pump_on: Boolean(row.pump_on),
      reported_at: String(row.reported_at),
    };
  }
  return out;
}

export type PoolStatusRouteDeps = {
  getDb: () => SupabaseClient | null;
};

const defaultPoolDeps = (): PoolStatusRouteDeps => ({
  getDb: () => supabaseAdmin(),
});

export async function runDunesPoolStatusIngest(
  body: unknown,
  deps: Partial<PoolStatusRouteDeps> = {}
): Promise<DunesRouteResult> {
  const { getDb } = { ...defaultPoolDeps(), ...deps };

  const parsed = parsePoolStatusBody(body);
  if (!parsed.ok) {
    return routeJson(400, { error: "invalid-payload" });
  }

  const db = getDb();
  if (!db) {
    return routeJson(503, { error: "storage-not-configured" });
  }

  try {
    const written = await upsertPoolTelemetry(db, parsed.reports);
    if (!written.ok) {
      if (written.reason === "not-migrated") {
        return routeJson(503, { error: "storage-not-ready" });
      }
      return routeJson(500, { error: "write-failed" });
    }
  } catch {
    return routeJson(500, { error: "write-failed" });
  }

  return routeJson(200, { ok: true, count: parsed.reports.length });
}

export async function runDunesPoolStatusPost(
  authorizationHeader: string | null,
  body: unknown,
  deps: Partial<PoolStatusRouteDeps> = {}
): Promise<DunesRouteResult> {
  if (!verifyDunesStayFeedBearer(authorizationHeader)) {
    return routeJson(401, { error: "unauthorized" });
  }
  return runDunesPoolStatusIngest(body, deps);
}