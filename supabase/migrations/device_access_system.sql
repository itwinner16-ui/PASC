-- =============================================================
-- device_access_system.sql
-- Individual Device Access Request and Admin Approval System
--
-- HOW TO RUN:
--   Supabase → SQL Editor → New query → paste all → Run
--   Safe to re-run (IF NOT EXISTS + DROP POLICY IF EXISTS)
--
-- TABLES CREATED:
--   electrical_devices    — catalogue of physical devices
--   access_requests       — user requests for device access
--   device_permissions    — approved active permissions
--   access_approval_logs  — admin decision audit trail
--   device_usage_logs     — per-operation audit trail
-- =============================================================

-- ── EXTENSIONS ───────────────────────────────────────────────
create extension if not exists pgcrypto;

-- ── TABLE: electrical_devices ────────────────────────────────
-- Catalogue of physical electrical devices managed by PACS.
-- Each device has a unique hardware_id used by the ESP32.
create table if not exists public.electrical_devices (
  id              uuid        primary key default gen_random_uuid(),
  name            text        not null,
  device_type     text        not null default 'general'
                              check (device_type in ('light','socket','multiplug','motor','hvac','general','other')),
  location        text        not null default '',
  hardware_id     text        unique,                   -- ESP32 device identifier
  description     text        default '',
  status          text        not null default 'active'
                              check (status in ('active','inactive','maintenance','fault')),
  owner_id        uuid        references public.users (uid) on delete set null,
  is_public       boolean     not null default true,    -- visible to all users for requesting
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

alter table public.electrical_devices enable row level security;

drop policy if exists "electrical_devices: anyone can view active" on public.electrical_devices;
drop policy if exists "electrical_devices: admin full access"      on public.electrical_devices;

create policy "electrical_devices: anyone can view active"
  on public.electrical_devices for select
  using (
    auth.uid() is not null
    and (is_public = true or owner_id = auth.uid())
  );

create policy "electrical_devices: admin full access"
  on public.electrical_devices for all
  using  ( (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN' )
  with check ( (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN' );

create index if not exists electrical_devices_status_idx
  on public.electrical_devices (status);
create index if not exists electrical_devices_hardware_id_idx
  on public.electrical_devices (hardware_id);

-- ── TABLE: access_requests ───────────────────────────────────
-- Users submit requests to gain access to a specific device.
-- One pending request per user+device at a time.
create table if not exists public.access_requests (
  id              uuid        primary key default gen_random_uuid(),
  user_id         uuid        not null references public.users (uid)               on delete cascade,
  device_id       uuid        not null references public.electrical_devices (id)   on delete cascade,
  reason          text        not null default '',
  requested_duration_hours integer    default null,     -- null = indefinite
  status          text        not null default 'pending'
                              check (status in ('pending','approved','rejected','cancelled','expired')),
  reviewed_by     uuid        references public.users (uid) on delete set null,
  reviewed_at     timestamptz,
  review_note     text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

alter table public.access_requests enable row level security;

drop policy if exists "access_requests: users read own"      on public.access_requests;
drop policy if exists "access_requests: users insert own"    on public.access_requests;
drop policy if exists "access_requests: users cancel own"    on public.access_requests;
drop policy if exists "access_requests: admin full access"   on public.access_requests;

create policy "access_requests: users read own"
  on public.access_requests for select
  using ( auth.uid() = user_id );

create policy "access_requests: users insert own"
  on public.access_requests for insert
  with check ( auth.uid() = user_id );

create policy "access_requests: users cancel own"
  on public.access_requests for update
  using  ( auth.uid() = user_id and status = 'pending' )
  with check ( status = 'cancelled' );

create policy "access_requests: admin full access"
  on public.access_requests for all
  using  ( (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN' )
  with check ( (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN' );

-- Prevent duplicate pending requests (same user + device)
create unique index if not exists access_requests_pending_unique_idx
  on public.access_requests (user_id, device_id)
  where status = 'pending';

create index if not exists access_requests_user_idx   on public.access_requests (user_id, created_at desc);
create index if not exists access_requests_device_idx on public.access_requests (device_id, status);
create index if not exists access_requests_status_idx on public.access_requests (status, created_at desc);

-- ── TABLE: device_permissions ────────────────────────────────
-- Active (approved) permissions per user+device.
-- Created/updated by the admin when approving a request.
create table if not exists public.device_permissions (
  id              uuid        primary key default gen_random_uuid(),
  user_id         uuid        not null references public.users (uid)             on delete cascade,
  device_id       uuid        not null references public.electrical_devices (id) on delete cascade,
  request_id      uuid        references public.access_requests (id)            on delete set null,
  granted_by      uuid        references public.users (uid)                     on delete set null,
  granted_at      timestamptz not null default now(),
  expires_at      timestamptz,                          -- null = no expiry
  status          text        not null default 'active'
                              check (status in ('active','expired','revoked')),
  revoked_by      uuid        references public.users (uid) on delete set null,
  revoked_at      timestamptz,
  revoke_reason   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, device_id)                           -- one permission per user+device
);

alter table public.device_permissions enable row level security;

drop policy if exists "device_permissions: users read own"    on public.device_permissions;
drop policy if exists "device_permissions: admin full access" on public.device_permissions;

create policy "device_permissions: users read own"
  on public.device_permissions for select
  using ( auth.uid() = user_id );

create policy "device_permissions: admin full access"
  on public.device_permissions for all
  using  ( (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN' )
  with check ( (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN' );

create index if not exists device_permissions_user_idx
  on public.device_permissions (user_id, status);
create index if not exists device_permissions_device_idx
  on public.device_permissions (device_id, status);
create index if not exists device_permissions_expires_idx
  on public.device_permissions (expires_at)
  where expires_at is not null and status = 'active';

-- ── TABLE: access_approval_logs ──────────────────────────────
-- Immutable audit trail of every admin approve/reject/revoke action.
create table if not exists public.access_approval_logs (
  id              uuid        primary key default gen_random_uuid(),
  request_id      uuid        references public.access_requests (id)   on delete set null,
  permission_id   uuid        references public.device_permissions (id) on delete set null,
  admin_id        uuid        references public.users (uid)             on delete set null,
  user_id         uuid        references public.users (uid)             on delete set null,
  device_id       uuid        references public.electrical_devices (id) on delete set null,
  action          text        not null
                              check (action in ('approved','rejected','revoked','expired')),
  note            text,
  event_at        timestamptz not null default now(),
  created_at      timestamptz not null default now()
);

alter table public.access_approval_logs enable row level security;

drop policy if exists "approval_logs: users read own"    on public.access_approval_logs;
drop policy if exists "approval_logs: admin full access" on public.access_approval_logs;

create policy "approval_logs: users read own"
  on public.access_approval_logs for select
  using ( auth.uid() = user_id );

create policy "approval_logs: admin full access"
  on public.access_approval_logs for all
  using  ( (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN' )
  with check ( (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN' );

create policy "approval_logs: service role"
  on public.access_approval_logs for all
  using  ( auth.role() = 'service_role' )
  with check ( auth.role() = 'service_role' );

create index if not exists approval_logs_user_idx   on public.access_approval_logs (user_id, event_at desc);
create index if not exists approval_logs_device_idx on public.access_approval_logs (device_id, event_at desc);

-- ── TABLE: device_usage_logs ─────────────────────────────────
-- Records every POWER_ON / POWER_OFF attempt and outcome.
-- Written by the verify-power-operation Edge Function.
create table if not exists public.device_usage_logs (
  id              uuid        primary key default gen_random_uuid(),
  user_id         uuid        references public.users (uid)             on delete set null,
  device_id       uuid        references public.electrical_devices (id) on delete set null,
  permission_id   uuid        references public.device_permissions (id) on delete set null,
  operation       text        not null
                              check (operation in ('POWER_ON','POWER_OFF','GET_STATUS')),
  result          text        not null
                              check (result in ('authorized','denied','failed','expired','error')),
  denial_reason   text,
  command_token   text,                                 -- short-lived token issued to ESP32
  token_expires_at timestamptz,
  esp32_response  text,
  event_at        timestamptz not null default now(),
  created_at      timestamptz not null default now()
);

alter table public.device_usage_logs enable row level security;

drop policy if exists "usage_logs: users read own"    on public.device_usage_logs;
drop policy if exists "usage_logs: admin full access" on public.device_usage_logs;
drop policy if exists "usage_logs: service role"      on public.device_usage_logs;

create policy "usage_logs: users read own"
  on public.device_usage_logs for select
  using ( auth.uid() = user_id );

create policy "usage_logs: admin full access"
  on public.device_usage_logs for all
  using  ( (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN' )
  with check ( (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN' );

create policy "usage_logs: service role"
  on public.device_usage_logs for all
  using  ( auth.role() = 'service_role' )
  with check ( auth.role() = 'service_role' );

create index if not exists usage_logs_user_idx   on public.device_usage_logs (user_id, event_at desc);
create index if not exists usage_logs_device_idx on public.device_usage_logs (device_id, event_at desc);

-- ── TABLE: in_app_notifications ──────────────────────────────
-- In-app notification inbox for access events.
create table if not exists public.in_app_notifications (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null references public.users (uid) on delete cascade,
  title       text        not null,
  body        text        not null,
  type        text        not null
                          check (type in ('request_submitted','request_approved','request_rejected','permission_revoked','permission_expired','new_request_admin')),
  reference_id uuid,                                   -- request or permission id
  is_read     boolean     not null default false,
  created_at  timestamptz not null default now()
);

alter table public.in_app_notifications enable row level security;

drop policy if exists "notifications: users read own"   on public.in_app_notifications;
drop policy if exists "notifications: users update own" on public.in_app_notifications;
drop policy if exists "notifications: service role"     on public.in_app_notifications;

create policy "notifications: users read own"
  on public.in_app_notifications for select
  using ( auth.uid() = user_id );

create policy "notifications: users update own"
  on public.in_app_notifications for update
  using  ( auth.uid() = user_id )
  with check ( auth.uid() = user_id );

create policy "notifications: service role"
  on public.in_app_notifications for all
  using  ( auth.role() = 'service_role' )
  with check ( auth.role() = 'service_role' );

create index if not exists notifications_user_unread_idx
  on public.in_app_notifications (user_id, is_read, created_at desc);

-- ── TRIGGER: auto-expire permissions ─────────────────────────
-- Marks permissions as 'expired' when expires_at is in the past.
create or replace function public.expire_device_permissions()
returns void
language plpgsql
security definer
as $$
begin
  update public.device_permissions
  set    status     = 'expired',
         updated_at = now()
  where  status    = 'active'
  and    expires_at is not null
  and    expires_at < now();
end;
$$;

-- ── TRIGGER: updated_at auto-update ─────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists electrical_devices_updated_at on public.electrical_devices;
create trigger electrical_devices_updated_at
  before update on public.electrical_devices
  for each row execute function public.set_updated_at();

drop trigger if exists access_requests_updated_at on public.access_requests;
create trigger access_requests_updated_at
  before update on public.access_requests
  for each row execute function public.set_updated_at();

drop trigger if exists device_permissions_updated_at on public.device_permissions;
create trigger device_permissions_updated_at
  before update on public.device_permissions
  for each row execute function public.set_updated_at();

-- ── REALTIME ─────────────────────────────────────────────────
alter publication supabase_realtime add table public.electrical_devices;
alter publication supabase_realtime add table public.access_requests;
alter publication supabase_realtime add table public.device_permissions;
alter publication supabase_realtime add table public.in_app_notifications;

-- ── SEED: sample devices (safe, skipped if already exist) ────
insert into public.electrical_devices (name, device_type, location, hardware_id, description, is_public)
values
  ('Main Office Light',   'light',     'Office Room A', 'ESP32-LIGHT-001',  'Ceiling light in main office', true),
  ('Server Room Socket',  'socket',    'Server Room',   'ESP32-SOCK-001',   'Power socket for server rack', true),
  ('Conference Multiplug','multiplug', 'Conference Room','ESP32-MULTI-001', 'Multiplug for AV equipment',   true),
  ('Lab HVAC Unit',       'hvac',      'Laboratory',    'ESP32-HVAC-001',   'Air conditioning unit',         true)
on conflict (hardware_id) do nothing;

-- ── VERIFY ───────────────────────────────────────────────────
select table_name,
  (select count(*) from pg_policies p where p.tablename = t.table_name) as policies
from information_schema.tables t
where table_schema = 'public'
  and table_name in (
    'electrical_devices','access_requests','device_permissions',
    'access_approval_logs','device_usage_logs','in_app_notifications'
  )
order by table_name;
