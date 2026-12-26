-- Proposed: Performance Advisor FK indexes + tv_devices property lookup.
-- Numbered 0030 (was 0029_fk_indexes_tv_poll.sql) so 0029 is tv_devices power_state.
-- NOT applied to production by the agent — Devin reviews and applies via Supabase.
-- Use CREATE INDEX CONCURRENTLY in manual apply if the table is large under load.

-- guest_subscribers.reservation_id (launch / stay joins)
create index if not exists guest_subscribers_reservation_id_idx
  on guest_subscribers (reservation_id)
  where reservation_id is not null;

-- tv_commands foreign keys (claim, rate-limit counts, org scoping)
create index if not exists tv_commands_claimed_by_device_id_idx
  on tv_commands (claimed_by_device_id)
  where claimed_by_device_id is not null;

create index if not exists tv_commands_org_id_idx
  on tv_commands (org_id);

create index if not exists tv_commands_tv_device_id_idx
  on tv_commands (tv_device_id)
  where tv_device_id is not null;

-- tv_devices.property_id (listOnlineTvs, fleet map, offline sweep)
create index if not exists tv_devices_property_id_idx
  on tv_devices (property_id)
  where property_id is not null;

-- tv_offline_alerts.property_id (host / reporting filters)
create index if not exists tv_offline_alerts_property_id_idx
  on tv_offline_alerts (property_id)
  where property_id is not null;

-- Expire-stale path: pending/claimed rows past expires_at (per property)
create index if not exists tv_commands_expire_sweep_idx
  on tv_commands (property_id, expires_at)
  where status in ('pending', 'claimed');