-- ============================================================
-- fix_rls_policies.sql
-- Safe to run multiple times — drops before creating.
-- Run in: Supabase → SQL Editor → New query → Run
-- ============================================================

-- ── Drop every existing policy on public.users ───────────────
drop policy if exists "users: read own or admin reads all"    on public.users;
drop policy if exists "users: select own"                     on public.users;
drop policy if exists "users: admin select all"               on public.users;
drop policy if exists "users: insert own"                     on public.users;
drop policy if exists "users: insert own profile"             on public.users;
drop policy if exists "users: update own"                     on public.users;
drop policy if exists "users: update own profile"             on public.users;
drop policy if exists "users: admin updates any profile"      on public.users;
drop policy if exists "users: admin update any"               on public.users;
drop policy if exists "users: service role write"             on public.users;
drop policy if exists "users: service role all"               on public.users;

-- ── Recreate all users policies ──────────────────────────────
-- Uses JWT claims only — no self-referencing subquery → no recursion

create policy "users: select own"
  on public.users for select
  using ( auth.uid() = uid );

create policy "users: admin select all"
  on public.users for select
  using ( (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN' );

create policy "users: insert own"
  on public.users for insert
  with check ( auth.uid() = uid );

create policy "users: update own"
  on public.users for update
  using  ( auth.uid() = uid )
  with check ( auth.uid() = uid );

create policy "users: admin update any"
  on public.users for update
  using ( (auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN' );

create policy "users: service role all"
  on public.users for all
  using  ( auth.role() = 'service_role' )
  with check ( auth.role() = 'service_role' );

-- ── Drop and recreate activity_logs insert policy ────────────
drop policy if exists "activity_logs: authenticated users insert own" on public.activity_logs;
drop policy if exists "activity_logs: insert own"                     on public.activity_logs;
drop policy if exists "activity_logs: service role write"             on public.activity_logs;

create policy "activity_logs: insert own"
  on public.activity_logs for insert
  with check ( auth.uid() = user_id or user_id is null );

create policy "activity_logs: service role write"
  on public.activity_logs for insert
  with check ( auth.role() = 'service_role' );

-- ── Confirm existing unconfirmed users ───────────────────────
update auth.users
set
  email_confirmed_at = coalesce(email_confirmed_at, now()),
  updated_at         = now()
where deleted_at is null
  and email_confirmed_at is null;

-- ── Verify ───────────────────────────────────────────────────
select policyname, cmd
from pg_policies
where schemaname = 'public' and tablename = 'users'
order by policyname;
