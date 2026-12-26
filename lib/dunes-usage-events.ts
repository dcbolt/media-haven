import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { isSupabaseSchemaMissingError } from "./dunes-db-grace.ts";
import { supabaseAdmin } from "./supabase.ts";

export type UsageEventType = "go_scan" | "welcome_open";

const GO_SCAN_SLUG_MAX = 64;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function runAfterBestEffort(work: () => Promise<void>): void {
  try {
    after(() => {
      void work();
    });
  } catch {
    void work();
  }
}

/** Schedule insert after the response (Next 15+). Never throws. */
export function scheduleGoScanEvent(slug: string): void {
  runAfterBestEffort(() => recordGoScanEvent(slug));
}

/** Schedule insert after the response (Next 15+). Never throws. */
export function scheduleWelcomeOpenEvent(stayId: string): void {
  runAfterBestEffort(() => recordWelcomeOpenEvent(stayId));
}

/** Fire-and-forget; never throws. No IP, User-Agent, or guest fields. */
export async function recordGoScanEvent(slug: string): Promise<void> {
  const normalized = String(slug ?? "").slice(0, GO_SCAN_SLUG_MAX);
  if (!normalized) return;
  try {
    const db = supabaseAdmin();
    if (!db) return;
    const { error } = await db.from("usage_events").insert({
      event_type: "go_scan",
      slug: normalized,
      stay_id: null,
    });
    if (error && !isSupabaseSchemaMissingError(error)) {
      // best-effort only — no logging of tokens or guest data
    }
  } catch {
    // analytics must not break redirects
  }
}

/** Fire-and-forget; opaque reservation UUID only. */
export async function recordWelcomeOpenEvent(stayId: string): Promise<void> {
  if (!UUID_RE.test(stayId)) return;
  try {
    const db = supabaseAdmin();
    if (!db) return;
    const { error } = await db.from("usage_events").insert({
      event_type: "welcome_open",
      slug: null,
      stay_id: stayId,
    });
    if (error && !isSupabaseSchemaMissingError(error)) {
      // best-effort
    }
  } catch {
    // best-effort
  }
}

export type UsageSummary = {
  goScanBySlug: { slug: string; count: number }[];
  goScanTotal7d: number;
  welcomeOpen7d: number;
  welcomeOpen30d: number;
};

export type RokuActivitySummary = {
  house: "turtle" | "shell";
  room: string;
  device_key: string;
  snapshot_count_7d: number;
  last_recorded_at: string | null;
};

function sinceIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

export async function loadUsageSummaryForHost(
  db: SupabaseClient
): Promise<UsageSummary | null> {
  const since7 = sinceIso(7);
  const since30 = sinceIso(30);

  const { data: goRows, error: goErr } = await db
    .from("usage_events")
    .select("slug")
    .eq("event_type", "go_scan")
    .gte("created_at", since7);
  if (goErr) {
    if (isSupabaseSchemaMissingError(goErr)) return null;
    return null;
  }

  const bySlug = new Map<string, number>();
  for (const row of goRows ?? []) {
    const slug = typeof row.slug === "string" ? row.slug : "";
    if (!slug) continue;
    bySlug.set(slug, (bySlug.get(slug) ?? 0) + 1);
  }
  const goScanBySlug = [...bySlug.entries()]
    .map(([slug, count]) => ({ slug, count }))
    .sort((a, b) => b.count - a.count);

  const { count: welcome7, error: w7Err } = await db
    .from("usage_events")
    .select("id", { count: "exact", head: true })
    .eq("event_type", "welcome_open")
    .gte("created_at", since7);
  if (w7Err && isSupabaseSchemaMissingError(w7Err)) return null;

  const { count: welcome30, error: w30Err } = await db
    .from("usage_events")
    .select("id", { count: "exact", head: true })
    .eq("event_type", "welcome_open")
    .gte("created_at", since30);
  if (w30Err && isSupabaseSchemaMissingError(w30Err)) return null;

  return {
    goScanBySlug,
    goScanTotal7d: goRows?.length ?? 0,
    welcomeOpen7d: welcome7 ?? 0,
    welcomeOpen30d: welcome30 ?? 0,
  };
}

export async function loadRokuActivitySummaryForHost(
  db: SupabaseClient,
  days = 7
): Promise<RokuActivitySummary[] | null> {
  const since = sinceIso(days);
  const { data, error } = await db
    .from("dunes_roku_history")
    .select("house, room, device_key, recorded_at")
    .gte("recorded_at", since)
    .order("recorded_at", { ascending: false });
  if (error) {
    if (isSupabaseSchemaMissingError(error)) return null;
    return null;
  }

  const map = new Map<string, RokuActivitySummary>();
  for (const row of data ?? []) {
    const house = row.house as "turtle" | "shell";
    const room = String(row.room ?? "");
    const device_key = String(row.device_key ?? "");
    const key = `${house}:${device_key}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        house,
        room,
        device_key,
        snapshot_count_7d: 1,
        last_recorded_at:
          typeof row.recorded_at === "string" ? row.recorded_at : null,
      });
    } else {
      existing.snapshot_count_7d += 1;
    }
  }
  return [...map.values()].sort((a, b) =>
    (b.last_recorded_at ?? "").localeCompare(a.last_recorded_at ?? "")
  );
}