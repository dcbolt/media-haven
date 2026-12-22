/**
 * POST /api/tv/power — node bearer auth + validation (CR-MH Phase B).
 */
import { createHash } from "node:crypto";
import { runTvPowerRoute } from "../lib/tv-power-route.ts";
import { pinNodeAgentTokenSha256ForTests } from "../lib/node-agent-auth.ts";

const TOKEN = "test-node-agent-token";
const HASH = createHash("sha256").update(TOKEN).digest("hex");
const DEVICE = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

let failed = 0;
function check(name, pass) {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
  if (!pass) failed = 1;
}

pinNodeAgentTokenSha256ForTests(HASH);

function auth(extra = {}) {
  return {
    authorizationHeader: `Bearer ${TOKEN}`,
    rawBody: JSON.stringify({
      deviceId: DEVICE,
      powerState: "standby",
      ...extra,
    }),
    updateDevicePower: async () => "ok",
  };
}

{
  const r = await runTvPowerRoute({
    authorizationHeader: null,
    rawBody: "{}",
    updateDevicePower: async () => "ok",
  });
  check("missing auth → 401", r.status === 401);
}

{
  const r = await runTvPowerRoute({
    authorizationHeader: "Bearer wrong",
    rawBody: "{}",
    updateDevicePower: async () => "ok",
  });
  check("wrong bearer → 401", r.status === 401);
}

{
  const r = await runTvPowerRoute({
    ...auth({ deviceId: "not-a-uuid" }),
  });
  check("bad device id → 400", r.status === 400);
}

{
  const r = await runTvPowerRoute({
    ...auth({ powerState: "off" }),
  });
  check("bad powerState → 400", r.status === 400);
}

{
  const r = await runTvPowerRoute({
    authorizationHeader: `Bearer ${TOKEN}`,
    rawBody: "{",
    updateDevicePower: async () => "ok",
  });
  check("invalid json → 400", r.status === 400);
}

{
  let seen = null;
  const r = await runTvPowerRoute({
    ...auth({ powerState: "on", observedAt: "2026-01-01T00:00:00.000Z" }),
    nowIso: "2026-06-01T00:00:00.000Z",
    updateDevicePower: async (input) => {
      seen = input;
      return "ok";
    },
  });
  check("happy path → 200", r.status === 200 && r.body.ok === true);
  check(
    "forwards device + power",
    seen?.deviceId === DEVICE &&
      seen?.powerState === "on" &&
      seen?.powerAt === "2026-01-01T00:00:00.000Z"
  );
}

{
  const r = await runTvPowerRoute({
    ...auth(),
    updateDevicePower: async () => "missing",
  });
  check("unknown device → 404", r.status === 404);
}

{
  const r = await runTvPowerRoute({
    ...auth(),
    updateDevicePower: async () => "schema",
  });
  check("missing columns → 503", r.status === 503);
}

pinNodeAgentTokenSha256ForTests(null);
process.exit(failed);