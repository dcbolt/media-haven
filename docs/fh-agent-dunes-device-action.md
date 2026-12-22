# fh-agent-dunes ↔ media-haven device commands (CR-MH-2026-12-22-02)

Cloud **never** opens inbound connections to the property LAN. The on-site agent
polls media-haven over HTTPS (same bearer pattern as `POST /api/tv/power` and
`/api/node/local-input` on the `rea/host-local-input-draft` branch).

## Gates (fail-closed)

1. `app_config.host_node_control_enabled` must be `true` (default **`false`**).
2. Vercel env `NODE_AGENT_TOKEN_SHA256` = lowercase hex SHA-256 of the node bearer.
3. Supabase available to persist the outbound queue in `orgs.settings.hostNodeDeviceQueue`.

Until SECURITY ACCEPT + Devin's on-site test (2026-12-24), keep the flag **off**.

## Host path

`POST /api/host/device-action` (host session cookie) validates allowlists, fleet
ids, Sonos volume caps (America/New_York), streaming confirm, rate limits, and
audit. When gates pass, the handler **enqueues** one command and returns `202`.

## Node path

### `GET /api/node/device-action`

- Auth: `Authorization: Bearer <NODE_AGENT_TOKEN>` (hash must match env).
- Requires `host_node_control_enabled` on (same flag as host UI).
- Returns `{ commands: [...], now }` — pending rows atomically marked `claimed`.
- `Cache-Control: no-store`

### `POST /api/node/device-action`

- Auth: same bearer.
- Body: `{ acks: [ { id, ok, error? } ] }`
- Marks queue rows `done` / `failed`.

### Command object (poll)

| Field | Meaning |
|-------|---------|
| `id` | Queue uuid (echo in ack) |
| `deviceKind` | `tv` \| `sonos` |
| `deviceId` | `tv_devices.id` or registry `id` |
| `action` | Allowlisted action name |
| `params` | Sanitized params (volume cap already enforced server-side) |
| `sonosHardwareId` | RINCON id when configured; else null |
| `sonosZone` | `indoor` \| `outdoor` (for node-side cap re-check) |
| `volumeCap` | Max volume allowed at **claim** time (ET policy re-checked on poll; over-cap volume commands are marked `failed`, not delivered) |

## Sonos volume policy (server + node)

America/New_York:

| Window | Indoor max | Outdoor max |
|--------|------------|-------------|
| 08:00–21:59 ET | 60 | 60 |
| 22:00–07:59 ET | 25 | 15 |

Server **rejects** `set_volume` above cap (`400 volume_cap_*`). Node should
re-apply the same caps before hardware writes (defense in depth).

Registry: `data/sonos-dunes-fleet.ts` — paste verified `sonosId` values from
NR-DUNES-2026-12-22-01; leave `null` until inventory lands.

## Node env (fh-agent-dunes)

| Variable | Role |
|----------|------|
| `MEDIA_HAVEN_BASE_URL` | e.g. `https://tv.thefloridahavens.com` |
| `NODE_AGENT_TOKEN` | Plaintext bearer (file mode 600) |

No LAN IPs or tokens in this repo.