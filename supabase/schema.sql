-- ============================================================
-- SmartPACS – Supabase Schema
-- Run this entire file in the Supabase SQL Editor.
-- It is idempotent: safe to re-run after the first time.
-- ============================================================

-- Enable pgcrypto so gen_random_uuid() is available on older Postgres versions
create extension if not exists pgcrypto;

-- ============================================================
-- HELPER: a convenience function used by RLS policies to check
-- whether the signed-in user has an approved profile.
-- ============================================================
create or replace function public.get_user_profile(p_uid uuid)
returns table (role text, status text)
language sql
security definer
stable
as $$
  select role, status
  from   public.users
  where  uid = p_uid;
$$;

-- ============================================================
-- TABLE: users
-- Mirrors the authenticated user in auth.users (1-to-1).
-- Primary key is uid = auth.users.id.
-- ============================================================
create table if not exists public.users (
  uid          uuid        primary key references auth.users (id) on delete cascade,
  full_name    text        not null default '',
  email        text        not null default '',
  phone_number text        not null default '',
  role         text        not null default 'PENDING_USER'
                           check (role in ('ADMIN', 'AUTHORIZED_USER', 'PENDING_USER')),
  status       text        not null default 'PENDING'
                           check (status in ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED')),
  -- approval fields (set by reviewUserAccess edge function)
  approved_at  timestamptz,
  approved_by  uuid        references public.users (uid) on delete set null,
  rejected_at  timestamptz,
  rejected_by  uuid        references public.users (uid) on delete set null,
  suspended_at timestamptz,
  suspended_by uuid        references public.users (uid) on delete set null,
  -- timestamps
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.users enable row level security;

-- Users can read their own profile; admins can read all profiles.
create policy "users: read own or admin reads all"
  on public.users for select
  using (
    auth.uid() = uid
    or (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN'
      and exists (
        select 1 from public.users u
        where  u.uid = auth.uid()
        and    u.role = 'ADMIN'
        and    u.status = 'APPROVED'
      )
    )
  );

-- Only edge functions (service role) may insert/update/delete users.
create policy "users: service role write"
  on public.users for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

-- ============================================================
-- TABLE: devices
-- Physical or virtual PACS devices.
-- owner_id        – the user who owns the device.
-- authorized_user_ids – additional users granted access.
-- ============================================================
create table if not exists public.devices (
  id                   uuid        primary key default gen_random_uuid(),
  name                 text        not null default '',
  owner_id             uuid        references public.users (uid) on delete set null,
  authorized_user_ids  uuid[]      not null default '{}',
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

alter table public.devices enable row level security;

-- A user can see a device if they own it, are in authorized_user_ids, or are an admin.
create policy "devices: approved users access their devices"
  on public.devices for select
  using (
    exists (
      select 1 from public.users u
      where  u.uid = auth.uid()
      and    u.status = 'APPROVED'
      and    u.role in ('ADMIN', 'AUTHORIZED_USER')
    )
    and (
      owner_id = auth.uid()
      or auth.uid() = any (authorized_user_ids)
      or (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN'
        and exists (
          select 1 from public.users u
          where  u.uid = auth.uid()
          and    u.role = 'ADMIN'
          and    u.status = 'APPROVED'
        )
      )
    )
  );

-- Admins manage devices; ESP32 / cloud ingest uses service role.
create policy "devices: admin or service role write"
  on public.devices for all
  using (
    auth.role() = 'service_role'
    or (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN'
      and exists (
        select 1 from public.users u
        where  u.uid = auth.uid()
        and    u.role = 'ADMIN'
        and    u.status = 'APPROVED'
      )
    )
  )
  with check (
    auth.role() = 'service_role'
    or (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN'
      and exists (
        select 1 from public.users u
        where  u.uid = auth.uid()
        and    u.role = 'ADMIN'
        and    u.status = 'APPROVED'
      )
    )
  );

-- ============================================================
-- TABLE: sensor_readings
-- One row per reading pushed from an ESP32 or cloud ingest.
-- Columns match the toSensorReading() mapper in telemetry.ts.
-- ============================================================
create table if not exists public.sensor_readings (
  id                   uuid        primary key default gen_random_uuid(),
  device_id            uuid        not null references public.devices (id) on delete cascade,
  source               text        not null default 'unknown'
                                   check (source in ('esp32', 'cloud', 'demo', 'unknown')),
  -- electrical measurements
  voltage_v            numeric,
  current_a            numeric,
  power_w              numeric,
  energy_kwh           numeric,
  energy_increment_kwh numeric,
  -- environmental measurements
  temperature_c        numeric,
  humidity_percent     numeric,
  -- status fields
  risk_level           text        not null default 'unknown'
                                   check (risk_level in ('normal', 'warning', 'critical', 'unknown')),
  power_state          text        not null default 'unknown'
                                   check (power_state in ('on', 'off', 'unknown')),
  -- timestamps
  recorded_at          timestamptz not null default now(),
  received_at          timestamptz not null default now()
);

alter table public.sensor_readings enable row level security;

-- A user can read readings for devices they can access.
create policy "sensor_readings: device access required"
  on public.sensor_readings for select
  using (
    exists (
      select 1
      from   public.devices d
      join   public.users   u on u.uid = auth.uid()
      where  d.id = sensor_readings.device_id
      and    u.status = 'APPROVED'
      and    u.role in ('ADMIN', 'AUTHORIZED_USER')
      and (
        d.owner_id = auth.uid()
        or auth.uid() = any (d.authorized_user_ids)
        or (
          (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN'
          and u.role = 'ADMIN'
        )
      )
    )
  );

-- Only service role (ESP32 / cloud ingest / edge functions) writes readings.
create policy "sensor_readings: service role write"
  on public.sensor_readings for insert
  with check (auth.role() = 'service_role');

-- Index for the latest-reading query in observeLatestReading()
create index if not exists sensor_readings_device_recorded_at_idx
  on public.sensor_readings (device_id, recorded_at desc);

-- ============================================================
-- TABLE: alerts
-- One alert row per risk event.
-- reading_snapshot stores a JSONB copy of the sensor values at
-- alert time (matches the SensorSnapshot shape).
-- ============================================================
create table if not exists public.alerts (
  id                uuid        primary key default gen_random_uuid(),
  device_id         uuid        not null references public.devices (id) on delete cascade,
  source            text        not null default 'unknown'
                                check (source in ('esp32', 'cloud', 'unknown')),
  severity          text        not null
                                check (severity in ('warning', 'critical')),
  title             text        not null default '',
  message           text        not null default '',
  status            text        not null default 'open'
                                check (status in ('open', 'acknowledged')),
  acknowledged_by   uuid        references public.users (uid) on delete set null,
  acknowledged_at   timestamptz,
  -- JSONB snapshot with keys: voltage_v, current_a, power_w, energy_kwh,
  -- temperature_c, humidity_percent, risk_level, power_state, recorded_at
  reading_snapshot  jsonb,
  event_at          timestamptz,
  created_at        timestamptz not null default now()
);

alter table public.alerts enable row level security;

create policy "alerts: device access required"
  on public.alerts for select
  using (
    exists (
      select 1
      from   public.devices d
      join   public.users   u on u.uid = auth.uid()
      where  d.id = alerts.device_id
      and    u.status = 'APPROVED'
      and    u.role in ('ADMIN', 'AUTHORIZED_USER')
      and (
        d.owner_id = auth.uid()
        or auth.uid() = any (d.authorized_user_ids)
        or (
          (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN'
          and u.role = 'ADMIN'
        )
      )
    )
  );

create policy "alerts: service role write"
  on public.alerts for all
  using  (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

-- Index for the per-device alert query in observeAccessibleAlerts()
create index if not exists alerts_device_created_at_idx
  on public.alerts (device_id, created_at desc);

-- ============================================================
-- TABLE: activity_logs
-- Audit trail written by edge functions.
-- sensor_snapshot  – optional JSONB copy of sensor values.
-- activity_type values used by the app:
--   account_registered, sign_in, sign_out, password_changed,
--   access_approve, access_reject, access_suspend,
--   power_command_requested, power_command_succeeded, power_command_failed,
--   risk_alert_created, alert_acknowledged
-- ============================================================
create table if not exists public.activity_logs (
  id               uuid        primary key default gen_random_uuid(),
  user_id          uuid        references public.users (uid) on delete set null,
  device_id        uuid        references public.devices (id) on delete set null,
  activity_type    text        not null,
  description      text        not null default '',
  result           text,
  sensor_snapshot  jsonb,
  measurement_at   timestamptz,
  event_at         timestamptz not null default now(),
  created_at       timestamptz not null default now()
);

alter table public.activity_logs enable row level security;

-- Approved users see their own activity and activity for their devices.
-- Admins see everything.
create policy "activity_logs: approved users see relevant rows"
  on public.activity_logs for select
  using (
    exists (
      select 1 from public.users u
      where  u.uid = auth.uid()
      and    u.status = 'APPROVED'
      and    u.role in ('ADMIN', 'AUTHORIZED_USER')
    )
    and (
      -- admin sees all
      (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN'
        and exists (
          select 1 from public.users u
          where  u.uid = auth.uid() and u.role = 'ADMIN'
        )
      )
      -- own account events
      or user_id = auth.uid()
      -- events for accessible devices
      or exists (
        select 1
        from   public.devices d
        where  d.id = activity_logs.device_id
        and (
          d.owner_id = auth.uid()
          or auth.uid() = any (d.authorized_user_ids)
        )
      )
    )
  );

create policy "activity_logs: service role write"
  on public.activity_logs for insert
  with check (auth.role() = 'service_role');

-- Indexes for the two query patterns in observeSystemActivities()
create index if not exists activity_logs_user_event_at_idx
  on public.activity_logs (user_id, event_at desc);

create index if not exists activity_logs_device_event_at_idx
  on public.activity_logs (device_id, event_at desc);

create index if not exists activity_logs_event_at_idx
  on public.activity_logs (event_at desc);

-- ============================================================
-- TABLE: device_commands
-- Power ON/OFF commands sent from the app and acknowledged
-- by the ESP32 controller via acknowledgePowerCommand.
-- ============================================================
create table if not exists public.device_commands (
  id               uuid        primary key default gen_random_uuid(),
  user_id          uuid        not null references public.users (uid) on delete cascade,
  device_id        uuid        not null references public.devices (id) on delete cascade,
  command_type     text        not null
                               check (command_type in ('power_on', 'power_off')),
  command_status   text        not null default 'requested'
                               check (command_status in ('requested', 'accepted', 'rejected', 'succeeded', 'failed')),
  requested_at     timestamptz not null default now(),
  executed_at      timestamptz,
  response_message text
);

alter table public.device_commands enable row level security;

create policy "device_commands: approved users see their commands"
  on public.device_commands for select
  using (
    exists (
      select 1 from public.users u
      where  u.uid = auth.uid()
      and    u.status = 'APPROVED'
      and    u.role in ('ADMIN', 'AUTHORIZED_USER')
    )
    and (
      user_id = auth.uid()
      or (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN'
        and exists (
          select 1 from public.users u
          where  u.uid = auth.uid() and u.role = 'ADMIN'
        )
      )
      or exists (
        select 1
        from   public.devices d
        where  d.id = device_commands.device_id
        and (
          d.owner_id = auth.uid()
          or auth.uid() = any (d.authorized_user_ids)
        )
      )
    )
  );

create policy "device_commands: service role write"
  on public.device_commands for all
  using  (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

-- ============================================================
-- REALTIME
-- Enable Realtime publications for the tables the app listens
-- to via supabase.channel().on('postgres_changes', ...).
-- ============================================================
alter publication supabase_realtime add table public.users;
alter publication supabase_realtime add table public.devices;
alter publication supabase_realtime add table public.sensor_readings;
alter publication supabase_realtime add table public.alerts;
alter publication supabase_realtime add table public.activity_logs;

-- ============================================================
-- DONE
-- After running this script:
-- 1. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env
-- 2. Deploy edge functions:  supabase functions deploy
-- 3. Wire createElectricalRiskAlert as a Database Webhook on
--    sensor_readings INSERT in the Supabase dashboard.
-- ============================================================
