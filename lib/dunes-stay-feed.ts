import type { SupabaseClient } from "@supabase/supabase-js";

/** Canonical list in lib/guesty.ts — keep in sync for occupancy filtering. */
const ACTIVE_STAY_STATUSES = ["confirmed", "reserved", "checked_in"] as const;
import {
  dunesListingRole,
  type DunesHouse,
  type DunesListingRole,
} from "./dunes-listings.ts";
import { verifyDunesStayFeedBearer } from "./dunes-stay-feed-auth.ts";
import { supabaseAdmin } from "./supabase.ts";

const NO_STORE = { "Cache-Control": "no-store" } as const;

const CHECKOUT_LOOKBACK_MS = 48 * 60 * 60 * 1000;

export type DunesStayFeedStay = {
  stay_id: string;
  check_in_at: string;
  checkout_at: string;
  status: string;
  source_listing: DunesHouse | "dunes";
};

export type DunesStayFeedPayload = {
  site: "dunes";
  generated_at: string;
  guesty_last_sync_at: string | null;
  houses: {
    turtle: { stays: DunesStayFeedStay[] };
    shell: { stays: DunesStayFeedStay[] };
  };
};

export type DunesStayFeedRouteResult = {
  status: number;
  body: Record<string, unknown>;
  headers: Record<string, string>;
};

type PropertyRow = { id: string; name: string; guesty_id: string | null };
type ReservationRow = {
  id: string;
  property_id: string;
  check_in: string;
  check_out: string;
  status: string;
};

function feedJson(
  status: number,
  body: Record<string, unknown>
): DunesStayFeedRouteResult {
  return { status, body, headers: { ...NO_STORE } };
}

export function checkoutCutoffIso(nowMs: number): string {
  return new Date(nowMs - CHECKOUT_LOOKBACK_MS).toISOString();
}

export function mapPropertyRoles(
  properties: PropertyRow[]
): Map<string, DunesListingRole> {
  const map = new Map<string, DunesListingRole>();
  for (const p of properties) {
    const role = dunesListingRole(p.name, p.guesty_id, p.id);
    if (role) map.set(p.id, role);
  }
  return map;
}

export function stayRowsForHouse(
  roleByPropertyId: Map<string, DunesListingRole>,
  reservation: ReservationRow,
  house: DunesHouse
): DunesStayFeedStay[] {
  const role = roleByPropertyId.get(reservation.property_id);
  if (!role) return [];

  const base: DunesStayFeedStay = {
    stay_id: reservation.id,
    check_in_at: reservation.check_in,
    checkout_at: reservation.check_out,
    status: reservation.status,
    source_listing: house,
  };

  if (role === house) {
    return [{ ...base, source_listing: house }];
  }
  if (role === "combo") {
    return [{ ...base, source_listing: "dunes" }];
  }
  return [];
}

/** Fan-out combo stays to both houses; dedupe and sort by check_in_at. */
export function buildHousesFromReservations(
  roleByPropertyId: Map<string, DunesListingRole>,
  reservations: ReservationRow[]
): DunesStayFeedPayload["houses"] {
  const turtleMap = new Map<string, DunesStayFeedStay>();
  const shellMap = new Map<string, DunesStayFeedStay>();

  for (const r of reservations) {
    if (!ACTIVE_STAY_STATUSES.includes(r.status as (typeof ACTIVE_STAY_STATUSES)[number])) {
      continue;
    }
    const role = roleByPropertyId.get(r.property_id);
    if (!role) continue;

    if (role === "turtle") {
      for (const row of stayRowsForHouse(roleByPropertyId, r, "turtle")) {
        turtleMap.set(row.stay_id, row);
      }
    } else if (role === "shell") {
      for (const row of stayRowsForHouse(roleByPropertyId, r, "shell")) {
        shellMap.set(row.stay_id, row);
      }
    } else if (role === "combo") {
      for (const row of stayRowsForHouse(roleByPropertyId, r, "turtle")) {
        turtleMap.set(row.stay_id, row);
      }
      for (const row of stayRowsForHouse(roleByPropertyId, r, "shell")) {
        shellMap.set(row.stay_id, row);
      }
    }
  }

  const sortStays = (rows: DunesStayFeedStay[]) =>
    [...rows].sort(
      (a, b) =>
        new Date(a.check_in_at).getTime() - new Date(b.check_in_at).getTime()
    );

  return {
    turtle: { stays: sortStays([...turtleMap.values()]) },
    shell: { stays: sortStays([...shellMap.values()]) },
  };
}

export async function loadDunesStayFeedPayload(
  db: SupabaseClient,
  nowMs: number = Date.now()
): Promise<
  | { ok: true; payload: DunesStayFeedPayload }
  | { ok: false; reason: "db-error" }
> {
  const { data: properties, error: propErr } = await db
    .from("properties")
    .select("id, name, guesty_id");

  if (propErr) return { ok: false, reason: "db-error" };

  const roleByPropertyId = mapPropertyRoles(properties ?? []);
  const dunesPropertyIds = [...roleByPropertyId.keys()];
  if (dunesPropertyIds.length === 0) {
    const empty: DunesStayFeedPayload = {
      site: "dunes",
      generated_at: new Date(nowMs).toISOString(),
      guesty_last_sync_at: await readGuestyLastSyncAt(db),
      houses: { turtle: { stays: [] }, shell: { stays: [] } },
    };
    return { ok: true, payload: empty };
  }

  const cutoff = checkoutCutoffIso(nowMs);
  const { data: reservations, error: resErr } = await db
    .from("reservations")
    .select("id, property_id, check_in, check_out, status")
    .in("property_id", dunesPropertyIds)
    .in("status", [...ACTIVE_STAY_STATUSES])
    .gte("check_out", cutoff);

  if (resErr) return { ok: false, reason: "db-error" };

  const payload: DunesStayFeedPayload = {
    site: "dunes",
    generated_at: new Date(nowMs).toISOString(),
    guesty_last_sync_at: await readGuestyLastSyncAt(db),
    houses: buildHousesFromReservations(
      roleByPropertyId,
      (reservations ?? []) as ReservationRow[]
    ),
  };
  return { ok: true, payload };
}

async function readGuestyLastSyncAt(
  db: SupabaseClient
): Promise<string | null> {
  const { data } = await db
    .from("app_config")
    .select("value")
    .eq("key", "guesty_last_sync_at")
    .maybeSingle();
  const value = data?.value;
  return typeof value === "string" && value.trim() ? value : null;
}

export type DunesStayFeedRouteDeps = {
  getDb: () => SupabaseClient | null;
  loadPayload: (
    db: SupabaseClient,
    nowMs: number
  ) => Promise<
    | { ok: true; payload: DunesStayFeedPayload }
    | { ok: false; reason: "db-error" }
  >;
  nowMs: () => number;
};

const defaultDeps = (): DunesStayFeedRouteDeps => ({
  getDb: () => supabaseAdmin(),
  loadPayload: loadDunesStayFeedPayload,
  nowMs: () => Date.now(),
});

/** GET /api/dunes/stay-feed orchestration (Bearer DUNES_STAY_FEED_TOKEN only). */
export async function runDunesStayFeedRoute(
  authorizationHeader: string | null,
  deps: Partial<DunesStayFeedRouteDeps> = {}
): Promise<DunesStayFeedRouteResult> {
  const { getDb, loadPayload, nowMs } = { ...defaultDeps(), ...deps };

  if (!verifyDunesStayFeedBearer(authorizationHeader)) {
    return feedJson(401, { error: "unauthorized" });
  }

  const db = getDb();
  if (!db) {
    return feedJson(503, { error: "storage-not-configured" });
  }

  const loaded = await loadPayload(db, nowMs());
  if (!loaded.ok) {
    return feedJson(500, { error: "feed-unavailable" });
  }

  return feedJson(200, loaded.payload as unknown as Record<string, unknown>);
}