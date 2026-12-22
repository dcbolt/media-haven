/**
 * lib/tv-power helpers (Powered off freshness).
 */
import {
  isPoweredOff,
  parseTvPowerState,
  POWER_FRESH_MS,
} from "../lib/tv-power.ts";
import { parseTvPowerStateFile } from "../lib/tv-power-report-client.ts";

let failed = 0;
function check(name, pass) {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
  if (!pass) failed = 1;
}

const now = Date.parse("2026-06-01T12:00:00.000Z");
const freshAt = new Date(now - POWER_FRESH_MS + 60_000).toISOString();
const staleAt = new Date(now - POWER_FRESH_MS - 1).toISOString();

check("parse on", parseTvPowerState("on") === "on");
check("parse standby", parseTvPowerState("standby") === "standby");
check("parse unknown", parseTvPowerState("unknown") === "unknown");
check("parse junk", parseTvPowerState("off") === null);

check(
  "fresh standby powered off",
  isPoweredOff({ power_state: "standby", power_at: freshAt }, now)
);
check(
  "stale standby not powered off",
  !isPoweredOff({ power_state: "standby", power_at: staleAt }, now)
);
check("on not powered off", !isPoweredOff({ power_state: "on", power_at: freshAt }, now));
check("null not powered off", !isPoweredOff({ power_state: null, power_at: null }, now));

check(
  "parse file",
  parseTvPowerStateFile(
    JSON.stringify({
      deviceId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      powerState: "standby",
    })
  )?.powerState === "standby"
);

process.exit(failed);