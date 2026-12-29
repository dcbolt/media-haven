-- Dunes read-only telemetry: Roku state, pool/spa snapshot, zero-PII usage counters.
-- Service-role only (RLS enabled, no anon/authenticated policies).

create table if not exists dunes_roku_status (
  house text not null check (house in ('turtle', 'shell')),
  room text not null,
  device_key text not null,
  power_state text,
  active_app text,
  player_state text,
  last_play_at timestamptz,
  last_activity_at timestamptz,
  reported_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (house, device_key)
);

create index if not exists dunes_roku_status_house_room_idx
  on dunes_roku_status (house, room);

alter table dunes_roku_status enable row level security;

create table if not exists dunes_roku_history (
  id uuid primary key default gen_random_uuid(),
  house text not null check (house in ('turtle', 'shell')),
  room text not null,
  device_key text not null,
  power_state text,
  active_app text,
  player_state text,
  recorded_at timestamptz not null default now()
);

create index if not exists dunes_roku_history_device_recorded_idx
  on dunes_roku_history (house, device_key, recorded_at desc);

alter table dunes_roku_history enable row level security;

create table if not exists usage_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (event_type in ('go_scan', 'welcome_open')),
  slug text,
  stay_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists usage_events_type_created_idx
  on usage_events (event_type, created_at desc);

create index if not exists usage_events_slug_created_idx
  on usage_events (slug, created_at desc)
  where slug is not null;

alter table usage_events enable row level security;

create table if not exists dunes_pool_telemetry (
  house text primary key check (house in ('turtle', 'shell')),
  controller_key text not null,
  pool_temp_f numeric,
  spa_temp_f numeric,
  air_temp_f numeric,
  pool_heater_on boolean not null default false,
  spa_heater_on boolean not null default false,
  pump_on boolean not null default false,
  reported_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table dunes_pool_telemetry enable row level security;