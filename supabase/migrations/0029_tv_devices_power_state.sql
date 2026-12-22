-- CR-MH-2026-12-22-01 Phase B: site-node Roku power telemetry on tv_devices.
-- Paired with POST /api/tv/power (node bearer auth). Read-only on the TV/device;
-- updates only these columns via the site agent — no power/input writes to hardware.
-- NOT applied to production by the agent — Devin reviews and applies via Supabase.

alter table tv_devices
  add column if not exists power_state text,
  add column if not exists power_at timestamptz;

comment on column tv_devices.power_state is
  'Last power mode from the property node (e.g. Roku ECP standby). null = never reported.';
comment on column tv_devices.power_at is
  'When power_state was last ingested from POST /api/tv/power (distinct from last_seen).';

alter table tv_devices drop constraint if exists tv_devices_power_state_check;
alter table tv_devices add constraint tv_devices_power_state_check
  check (power_state is null or power_state in ('on', 'standby', 'unknown'));

create index if not exists tv_devices_power_at_idx
  on tv_devices (power_at desc)
  where power_at is not null;

-- Rollback (manual):
-- drop index if exists tv_devices_power_at_idx;
-- alter table tv_devices drop constraint if exists tv_devices_power_state_check;
-- alter table tv_devices drop column if exists power_at, drop column if exists power_state;