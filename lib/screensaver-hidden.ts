/**
 * Google Drive (and other non-deletable) screensaver URLs hidden from TV
 * rotation. Persisted on Tenant Zero org settings — no new table.
 */

import { getFloridaHavensOrgId } from "./org.ts";
import { patchHiddenUrlsMutate } from "./screensaver-hidden-cas.ts";
import {
  filterOutHiddenScreensavers,
  sanitizeScreensaverHiddenUrlList,
} from "./screensaver-rotation-utils.ts";
import { invalidateOrgSettingsReadCache } from "./org-settings-read-cache.ts";
import { supabaseAdmin } from "./supabase.ts";

export { filterOutHiddenScreensavers } from "./screensaver-rotation-utils.ts";
export {
  canonicalJsonbText,
  estimateSettingsPatchQueryBytes,
  patchHiddenUrlsMutate,
  settingsJsonbTextCasFilter,
} from "./screensaver-hidden-cas.ts";

const SETTINGS_KEY = "screensaverHiddenUrls";

export function invalidateScreensaverHiddenCache(): void {
  invalidateOrgSettingsReadCache(getFloridaHavensOrgId());
}

export async function loadScreensaverHiddenUrls(
  orgId: string = getFloridaHavensOrgId()
): Promise<Set<string>> {
  const { loadOrgSettingsReadCache } = await import("./org-settings-read-cache.ts");
  const settings = await loadOrgSettingsReadCache(orgId);
  return new Set(sanitizeScreensaverHiddenUrlList(settings[SETTINGS_KEY]));
}

export async function hideScreensaverUrl(
  url: string,
  orgId: string = getFloridaHavensOrgId()
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (typeof url !== "string" || !url.startsWith("https://") || url.length > 2000) {
    return { ok: false, error: "bad url" };
  }
  const result = await patchHiddenUrlsMutate(
    orgId,
    (current) => (current.includes(url) ? current : [...current, url]),
    supabaseAdmin()
  );
  if (result.ok) invalidateScreensaverHiddenCache();
  return result;
}

export async function unhideScreensaverUrl(
  url: string,
  orgId: string = getFloridaHavensOrgId()
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (typeof url !== "string" || !url.startsWith("https://")) {
    return { ok: false, error: "bad url" };
  }
  const result = await patchHiddenUrlsMutate(
    orgId,
    (current) => (current.includes(url) ? current.filter((u) => u !== url) : current),
    supabaseAdmin()
  );
  if (result.ok) invalidateScreensaverHiddenCache();
  return result;
}
