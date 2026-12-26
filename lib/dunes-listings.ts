/**
 * Dunes campus listing identity for automation feeds (fh-agent-dunes).
 * Matches Guesty-synced property names and optional env overrides.
 */

/** Whole-property listing ("The Havens at The Dunes") — lib/upsell.ts */
export const DUNES_COMBO_GUESTY_ID = "69309090f87e65003c635474";

export type DunesHouse = "turtle" | "shell";
export type DunesListingRole = DunesHouse | "combo";

function parseIdList(raw: string | undefined): Set<string> {
  if (!raw?.trim()) return new Set();
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

function envRoleByPropertyId(propertyId: string): DunesListingRole | null {
  if (parseIdList(process.env.DUNES_STAY_FEED_TURTLE_PROPERTY_IDS).has(propertyId)) {
    return "turtle";
  }
  if (parseIdList(process.env.DUNES_STAY_FEED_SHELL_PROPERTY_IDS).has(propertyId)) {
    return "shell";
  }
  if (parseIdList(process.env.DUNES_STAY_FEED_COMBO_PROPERTY_IDS).has(propertyId)) {
    return "combo";
  }
  return null;
}

function envRoleByGuestyId(guestyId: string | null): DunesListingRole | null {
  if (!guestyId) return null;
  if (parseIdList(process.env.DUNES_STAY_FEED_TURTLE_GUESTY_IDS).has(guestyId)) {
    return "turtle";
  }
  if (parseIdList(process.env.DUNES_STAY_FEED_SHELL_GUESTY_IDS).has(guestyId)) {
    return "shell";
  }
  if (parseIdList(process.env.DUNES_STAY_FEED_COMBO_GUESTY_IDS).has(guestyId)) {
    return "combo";
  }
  return null;
}

/** Short display name before Guesty marketing suffix ("… - 2 Heated Pools"). */
export function propertyShortName(name: string): string {
  return String(name ?? "")
    .split(" - ")[0]
    .trim();
}

/**
 * Classify a property row as a Dunes house, combo listing, or non-Dunes.
 * Name heuristics mirror lib/upsell.ts and lib/logos.ts.
 */
export function dunesListingRole(
  name: string,
  guestyId: string | null,
  propertyId?: string
): DunesListingRole | null {
  if (propertyId) {
    const byId = envRoleByPropertyId(propertyId);
    if (byId) return byId;
  }
  const byGuesty = envRoleByGuestyId(guestyId);
  if (byGuesty) return byGuesty;

  if (guestyId === DUNES_COMBO_GUESTY_ID) return "combo";

  const n = String(name ?? "").toLowerCase();
  const short = propertyShortName(name).toLowerCase();

  if (/havens at the dunes|the havens at the dunes/.test(n)) return "combo";
  if (short === "the dunes" || /^the dunes\b/.test(short)) return "combo";

  if (/turtle haven/.test(n) || short === "turtle haven") return "turtle";
  if (/shell haven/.test(n) || short === "shell haven") return "shell";

  return null;
}

export function isDunesCampusProperty(
  name: string,
  guestyId: string | null,
  propertyId?: string
): boolean {
  return dunesListingRole(name, guestyId, propertyId) !== null;
}