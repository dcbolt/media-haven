# Pending Supabase migrations 0027–0029 (Devin)

**CR-MH-2026-12-22-01 · Phase B**  
**Production today:** through **0024** (`0024_orgs_settings_version.sql`) only.  
**Do not apply via agent/MCP** — review SQL here, apply manually in Supabase SQL
editor (or CLI) before **Thu 2026-12-24**.

Optional **0025** / **0026** (QR analytics, PR #185) are **not** in this bundle;
apply them first if you want attribution before **0027**.

## Apply order

| Order | File | Depends on |
|------:|------|------------|
| 1 | `supabase/migrations/0027_tv_state_secret.sql` | 0024 (0026 optional) |
| 2 | `supabase/migrations/0028_host_device_action_audit.sql` | 0015 `app_config` |
| 3 | `supabase/migrations/0029_tv_devices_power_state.sql` | 0003 `tv_devices` |

**Note:** `supabase/migrations/0030_fk_indexes_tv_poll.sql` is a separate
performance bundle (renumbered from an earlier 0029 draft). Apply after 0029 if
desired; not required for power reporting.

---

## 0027 — `supabase/migrations/0027_tv_state_secret.sql`

**What it does**

- Adds hashed per-device secrets + pickup columns on `tv_devices` for
  `GET /api/tv/state` bearer enrollment (MH185-1).
- `REVOKE ALL` on `tv_devices` from `anon`, `authenticated`, and `public`.

**Verify**

```sql
select column_name
from information_schema.columns
where table_name = 'tv_devices'
  and column_name like 'state_secret%'
order by 1;
```

```sql
select count(*) from tv_devices; -- service role only after revoke
```

**Rollback**

- `docs/supabase/0027_tv_state_secret_rollback.sql`

**Pairs with code**

- Branch/PR `cursor/tv-state-device-secret-437d` (not on production tip until merged).

---

## 0028 — `supabase/migrations/0028_host_device_action_audit.sql`

**What it does**

- Creates `host_device_action_audit` (staff device-action audit trail).
- Indexes on `created_at` and `(device_id, created_at)`.
- RLS enabled; `REVOKE ALL` from `anon` / `authenticated`.
- Seeds `app_config.host_node_control_enabled` = `false`.

**Verify**

```sql
select to_regclass('public.host_device_action_audit');
select key, value from app_config where key = 'host_node_control_enabled';
```

**Rollback**

```sql
delete from app_config where key = 'host_node_control_enabled';
drop table if exists host_device_action_audit;
```

**Pairs with code**

- `POST /api/host/device-action` on `claude/media-haven` (node path gated off by default).

---

## 0029 — `supabase/migrations/0029_tv_devices_power_state.sql`

**What it does**

- Adds `tv_devices.power_state` (`on` | `standby` | `unknown`, nullable) and
  `power_at` (timestamptz, nullable).
- Check constraint `tv_devices_power_state_check`.
- Partial index `tv_devices_power_at_idx` for fleet freshness queries.

**Verify**

```sql
select id, power_state, power_at
from tv_devices
where power_at is not null
order by power_at desc
limit 5;
```

```sql
-- should fail:
-- update tv_devices set power_state = 'bogus' where id = (select id from tv_devices limit 1);
```

**Rollback**

```sql
drop index if exists tv_devices_power_at_idx;
alter table tv_devices drop constraint if exists tv_devices_power_state_check;
alter table tv_devices
  drop column if exists power_at,
  drop column if exists power_state;
```

**Pairs with code**

- `POST /api/tv/power` (node bearer `NODE_AGENT_TOKEN_SHA256`).
- Host "Powered off" UI: PR **#188** (`rea/tv-powered-off-phase-a`) after 0029 + deploy.

---

## After apply

1. Set `NODE_AGENT_TOKEN_SHA256` on Vercel (hash of node bearer).
2. Smoke: node `scripts/tv-power-report-from-file.mjs` with a test file → `200`
   `{ "ok": true }`.
3. Confirm row updates in Table Editor (`power_state`, `power_at`).