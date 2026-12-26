/**
 * Phase A: "Powered off" = fresh standby power report (no browser).
 */
import {
  POWER_FRESH_MS,
  isPoweredOff,
} from "../lib/tv-power.ts";

let failed = 0;
function check(name, pass) {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
  if (!pass) failed = 1;
}

const now = Date.parse("2026-06-15T12:00:00.000Z");
const recent = new Date(now - 60_000).toISOString();
const stale = new Date(now - POWER_FRESH_MS - 1).toISOString();
const skewOk = new Date(now + 30_000).toISOString();

check("fresh standby", isPoweredOff({ power_state: "standby", power_at: recent }, now));
check("stale power_at", !isPoweredOff({ power_state: "standby", power_at: stale }, now));
check("null power_state", !isPoweredOff({ power_state: null, power_at: recent }, now));
check("null power_at", !isPoweredOff({ power_state: "standby", power_at: null }, now));
check("power on", !isPoweredOff({ power_state: "on", power_at: recent }, now));
check("garbage power_at", !isPoweredOff({ power_state: "standby", power_at: "not-a-date" }, now));
check("clock skew grace", isPoweredOff({ power_state: "standby", power_at: skewOk }, now));

process.exit(failed);