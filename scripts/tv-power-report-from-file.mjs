#!/usr/bin/env node
/**
 * Property-node cron: read one JSON power-state file → POST /api/tv/power.
 *
 * Env:
 *   MEDIA_HAVEN_BASE_URL — e.g. https://media-haven-lilac.vercel.app
 *   NODE_AGENT_TOKEN     — plaintext bearer (never commit; not logged here)
 *   TV_POWER_STATE_FILE  — path to JSON { deviceId, powerState, observedAt? }
 */
import { readFileSync } from "node:fs";
import {
  parseTvPowerStateFile,
  postTvPowerReport,
} from "../lib/tv-power-report-client.ts";

const baseUrl = (process.env.MEDIA_HAVEN_BASE_URL ?? "").trim();
const token = (process.env.NODE_AGENT_TOKEN ?? "").trim();
const filePath = (process.env.TV_POWER_STATE_FILE ?? "").trim();

if (!baseUrl || !token || !filePath) {
  console.error("Missing MEDIA_HAVEN_BASE_URL, NODE_AGENT_TOKEN, or TV_POWER_STATE_FILE");
  process.exit(2);
}

const parsed = parseTvPowerStateFile(readFileSync(filePath, "utf8"));
if (!parsed) {
  console.error("Invalid power state file");
  process.exit(2);
}

const result = await postTvPowerReport({
  baseUrl,
  bearerToken: token,
  deviceId: parsed.deviceId,
  powerState: parsed.powerState,
  observedAt: parsed.observedAt,
});

if (!result.ok) {
  console.error(`POST /api/tv/power failed (${result.status})`);
  process.exit(1);
}
console.log("ok");