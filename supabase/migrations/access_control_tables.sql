-- =============================================================
-- access_control_tables.sql
-- Run this in: Supabase → SQL Editor → New query → Run
-- =============================================================

-- TABLE 1: device_access_grants
create table if not exists public.device_access_grants (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null references public.users   (uid) on delete cascade,
  device_id   uuid        not null references public.devices (id)  on delete cascade,
  method      text        not null check (method in ('pin', 'fingerprint', 'both')),
  granted_by  uuid        references public.users (uid) on delete set null,
  granted_at  timestamptz not null default now(),
  is_active   boolean     not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, device_id)
);

alter table public.device_access_grants enable row level security;

drop policy if exists "grants: read own"         on public.device_access_grants;
drop policy if exists "grants: write own"        on public.device_access_grants;
drop policy if exists "grants: service role all" on public.device_access_grants;

create policy "grants: read own"
  on public.device_access_grants for select
  using ( auth.uid() = user_id );

create policy "grants: write own"
  on public.device_access_grants for all
  using  ( auth.uid() = user_id )
  with check ( auth.uid() = user_id );

create policy "grants: service role all"
  on public.device_access_grants for all
  using  ( auth.role() = 'service_role' )
  with check ( auth.role() = 'service_role' );

create index if not exists grants_user_active_idx
  on public.device_access_grants (user_id, is_active, device_id);

-- TABLE 2: device_access_logs
create table if not exists public.device_access_logs (
  id          uuid        primary key default gen_random_uuid(),
  grant_id    uuid        references public.device_access_grants (id) on delete set null,
  user_id     uuid        references public.users   (uid) on delete set null,
  device_id   uuid        references public.devices (id)  on delete set null,
  event_type  text        not null check (event_type in ('granted', 'revoked', 'access_granted', 'access_denied')),
  method      text        not null check (method in ('pin', 'fingerprint', 'both')),
  success     boolean     not null default false,
  notes       text,
  event_at    timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

alter table public.device_access_logs enable row level security;

drop policy if exists "access_logs: read own"         on public.device_access_logs;
drop policy if exists "access_logs: insert own"       on public.device_access_logs;
drop policy if exists "access_logs: service role all" on public.device_access_logs;

create policy "access_logs: read own"
  on public.device_access_logs for select
  using ( auth.uid() = user_id );

create policy "access_logs: insert own"
  on public.device_access_logs for insert
  with check ( auth.uid() = user_id or user_id is null );

create policy "access_logs: service role all"
  on public.device_access_logs for all
  using  ( auth.role() = 'service_role' )
  with check ( auth.role() = 'service_role' );

create index if not exists access_logs_user_time_idx
  on public.device_access_logs (user_id, event_at desc);

create index if not exists access_logs_device_time_idx
  on public.device_access_logs (device_id, event_at desc);

-- REALTIME
alter publication supabase_realtime add table public.device_access_grants;
alter publication supabase_realtime add table public.device_access_logs;
