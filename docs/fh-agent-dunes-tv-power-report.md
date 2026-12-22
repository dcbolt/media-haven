# fh-agent-dunes → media-haven TV power report

Read-only telemetry: the Dunes site agent reads local Roku power mode (ECP) and
posts it to media-haven. **The agent must not send power/input commands to TVs.**

## Cloud endpoint

- `POST /api/tv/power`
- Header: `Authorization: Bearer <NODE_AGENT_TOKEN>`
- Body (JSON):

```json
{
  "deviceId": "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  "powerState": "standby",
  "observedAt": "2026-12-22T17:00:00.000Z"
}
```

`powerState` is one of `on`, `standby`, or `unknown`. Map Roku ECP
`PowerMode` `PowerOn` → `on`, `DisplayOff` / `Ready` → `standby`, unreadable →
`unknown`.

`deviceId` is the media-haven `tv_devices.id` (same UUID the signage app uses).
Resolve Roku serial → `deviceId` **on the node** via local pairing config — do
not put LAN IPs or serials in the POST body.

## Vercel env (media-haven)

| Name | Purpose |
|------|---------|
| `NODE_AGENT_TOKEN_SHA256` | Lowercase hex SHA-256 of the shared bearer token |

Generate once on a trusted machine: `echo -n "$TOKEN" | sha256sum`. Store
plaintext token only in the node secret store and Vercel (as hash on the server).

## Node env (fh-agent-dunes)

| Name | Purpose |
|------|---------|
| `MEDIA_HAVEN_BASE_URL` | Production Stay OS base URL |
| `NODE_AGENT_TOKEN` | Plaintext bearer (file permissions 600) |
| `TV_POWER_STATE_FILE` | Path to JSON snapshot (see below) |

## Local power-state file

The Roku poller should rewrite a small JSON file atomically (write temp + rename):

```json
{
  "deviceId": "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  "powerState": "standby",
  "observedAt": "2026-12-22T17:00:00.000Z"
}
```

## Helpers in this repo

- `lib/tv-power-report-client.ts` — `parseTvPowerStateFile`, `postTvPowerReport`
- `scripts/tv-power-report-from-file.mjs` — cron entrypoint:

```bash
MEDIA_HAVEN_BASE_URL=https://media-haven-lilac.vercel.app \
NODE_AGENT_TOKEN='…' \
TV_POWER_STATE_FILE=/var/lib/fh-agent/roku-power.json \
node --experimental-strip-types scripts/tv-power-report-from-file.mjs
```

Copy the script + client into fh-agent-dunes or invoke from a git checkout of
media-haven on the node.

## Database

Requires migration `0029_tv_devices_power_state.sql` applied on Supabase before
reports persist. Until then the API returns `503` with
`power columns not migrated (apply 0029)`.