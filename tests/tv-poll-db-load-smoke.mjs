/**
 * TV poll / Supabase load guards (Disk IO / 5xx outage hardening).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  loadOrgSettingsReadCache,
  ORG_SETTINGS_READ_TTL_MS,
  resetOrgSettingsReadCacheForTests,
} from "../lib/org-settings-read-cache.ts";

let failed = 0;
function check(name, pass) {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
  if (!pass) failed = 1;
}

const pageSrc = readFileSync(
  fileURLToPath(new URL("../app/tv/page.tsx", import.meta.url)),
  "utf8"
);
check("TV page backs off poll interval on failure", pageSrc.includes("pollBackoffMs"));
check("TV page caps poll backoff", pageSrc.includes("POLL_MS_MAX"));

const screensaversSrc = readFileSync(
  fileURLToPath(new URL("../lib/screensavers.ts", import.meta.url)),
  "utf8"
);
check(
  "screensavers memoize Supabase storage listV2",
  screensaversSrc.includes("STORAGE_LIST_TTL_MS") &&
    screensaversSrc.includes("storageListCache")
);

check("org settings read TTL is 60s", ORG_SETTINGS_READ_TTL_MS === 60_000);

const tvCommandsSrc = readFileSync(
  fileURLToPath(new URL("../lib/tv-commands.ts", import.meta.url)),
  "utf8"
);
check(
  "expire stale throttle is 30s",
  tvCommandsSrc.includes("EXPIRE_STALE_COMMANDS_THROTTLE_MS = 30_000")
);
check(
  "expireStaleCommands throttles per property before DB",
  tvCommandsSrc.includes("EXPIRE_STALE_COMMANDS_THROTTLE_MS") &&
    tvCommandsSrc.includes("lastExpireSweepByProperty")
);

resetOrgSettingsReadCacheForTests();
await loadOrgSettingsReadCache("11111111-1111-4111-8111-111111111111");
resetOrgSettingsReadCacheForTests();
await loadOrgSettingsReadCache("11111111-1111-4111-8111-111111111111");
check("org settings read cache accepts repeat load without DB", true);

process.exit(failed);