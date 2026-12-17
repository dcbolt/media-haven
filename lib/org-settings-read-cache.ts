/**
 * Short TTL cache for orgs.settings reads on hot paths (TV state poll).
 * Cuts duplicate PostgREST round-trips per poll (campaigns, takeover, mediaMeta, …).
 * Writes must call invalidateOrgSettingsReadCache.
 */

import { supabaseAdmin } from "./supabase.ts";

export const ORG_SETTINGS_READ_TTL_MS = 60_000;

type CacheEntry = { at: number; settings: Record<string, unknown> };

const cache = new Map<string, CacheEntry>();

export function invalidateOrgSettingsReadCache(orgId?: string): void {
  if (orgId) cache.delete(orgId);
  else cache.clear();
}

export function resetOrgSettingsReadCacheForTests(): void {
  cache.clear();
}

function settingsRecord(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

/** Cached read of orgs.settings (empty object when DB missing / row absent). */
export async function loadOrgSettingsReadCache(
  orgId: string
): Promise<Record<string, unknown>> {
  const hit = cache.get(orgId);
  const now = Date.now();
  if (hit && now - hit.at < ORG_SETTINGS_READ_TTL_MS) {
    return hit.settings;
  }
  const db = supabaseAdmin();
  if (!db) {
    const empty = {};
    cache.set(orgId, { at: now, settings: empty });
    return empty;
  }
  const { data, error } = await db
    .from("orgs")
    .select("settings")
    .eq("id", orgId)
    .maybeSingle();
  const settings =
    error || !data ? {} : settingsRecord(data.settings);
  cache.set(orgId, { at: now, settings });
  return settings;
}