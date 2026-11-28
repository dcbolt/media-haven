-- Host device-action audit (TV / Sonos / climate commands). Service-role only.
-- Do not apply until Devin GO; pairs with POST /api/host/device-action.

create table if not exists host_device_action_audit (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  ip text not null,
  device_kind text,
  device_id text,
  action text,
  params jsonb,
  result text not null,
  created_at timestamptz not null default now()
);

create index if not exists host_device_action_audit_created_idx
  on host_device_action_audit (created_at desc);

create index if not exists host_device_action_audit_device_idx
  on host_device_action_audit (device_id, created_at desc);

alter table host_device_action_audit enable row level security;

-- Service-role only: anon/authenticated must not read staff audit rows (F-7478).
revoke all on table host_device_action_audit from anon, authenticated;

-- Optional: enable node control path without redeploy (default off).
insert into app_config (key, value)
values ('host_node_control_enabled', 'false')
on conflict (key) do nothing;