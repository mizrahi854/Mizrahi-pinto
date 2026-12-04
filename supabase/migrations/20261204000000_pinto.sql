-- MIZRAHI PINTO – cloud backend.
-- Lives inside a shared Supabase project, so EVERYTHING is namespaced: public.pinto_* tables (API-exposed, RLS on)
-- and the private schema pinto_private (never exposed through the API). Nothing outside these names is touched.

create extension if not exists pgcrypto with schema extensions;

-- ---------- private config (codes, VAPID keys, cron secret) ----------
create schema if not exists pinto_private;
revoke all on schema pinto_private from public, anon, authenticated;
create table if not exists pinto_private.config (key text primary key, value text not null, updated_at timestamptz not null default now());
revoke all on pinto_private.config from public, anon, authenticated;

-- ---------- full app state per user (offline-first sync, last write wins per field on the client) ----------
create table if not exists public.pinto_user_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null,
  schema_version int not null default 4,
  device text check (char_length(device) <= 80),
  updated_at timestamptz not null default now(),
  constraint pinto_state_is_object check (jsonb_typeof(state) = 'object'),
  constraint pinto_state_size check (octet_length(state::text) < 4000000)
);
alter table public.pinto_user_state enable row level security;
create policy pinto_state_select on public.pinto_user_state for select to authenticated using (user_id = (select auth.uid()));
create policy pinto_state_insert on public.pinto_user_state for insert to authenticated with check (user_id = (select auth.uid()));
create policy pinto_state_update on public.pinto_user_state for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy pinto_state_delete on public.pinto_user_state for delete to authenticated using (user_id = (select auth.uid()));

-- ---------- automatic backups (one per ~12h, last 20 kept) ----------
create table if not exists public.pinto_state_backups (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  state jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists pinto_backups_user_idx on public.pinto_state_backups (user_id, created_at desc);
alter table public.pinto_state_backups enable row level security;
create policy pinto_backups_select on public.pinto_state_backups for select to authenticated using (user_id = (select auth.uid()));

create or replace function pinto_private.backup_state() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if not exists (select 1 from public.pinto_state_backups b where b.user_id = new.user_id and b.created_at > now() - interval '12 hours') then
    insert into public.pinto_state_backups (user_id, state) values (new.user_id, coalesce(case when tg_op = 'UPDATE' then old.state end, new.state));
    delete from public.pinto_state_backups b where b.user_id = new.user_id and b.id not in (
      select id from public.pinto_state_backups x where x.user_id = new.user_id order by created_at desc limit 20);
  end if;
  return new;
end $$;
drop trigger if exists pinto_state_backup on public.pinto_user_state;
create trigger pinto_state_backup before insert or update on public.pinto_user_state for each row execute function pinto_private.backup_state();

-- ---------- Premium entitlement: written ONLY by server functions ----------
create table if not exists public.pinto_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null check (status in ('BASIC','PREMIUM_PENDING','PREMIUM_ACTIVE')),
  source text check (source in ('code','admin','request')),
  activated_at timestamptz,
  expires_at timestamptz,
  requested_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.pinto_entitlements enable row level security;
create policy pinto_ent_select on public.pinto_entitlements for select to authenticated using (user_id = (select auth.uid()));
-- no insert/update/delete policies: clients cannot grant themselves Premium

create table if not exists public.pinto_admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.pinto_admins enable row level security;
create policy pinto_admins_self on public.pinto_admins for select to authenticated using (user_id = (select auth.uid()));

-- redeem the shared activation code (only its sha256 is stored, in pinto_private.config 'shared_code_sha256', comma separated)
create or replace function public.pinto_redeem_code(code text) returns text language plpgsql security definer set search_path = '' as $$
declare n text := upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g')); hashes text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if char_length(n) < 4 or char_length(n) > 40 then return 'invalid'; end if;
  select value into hashes from pinto_private.config where key = 'shared_code_sha256';
  if hashes is null or not (encode(extensions.digest(n, 'sha256'), 'hex') = any (string_to_array(hashes, ','))) then return 'invalid'; end if;
  insert into public.pinto_entitlements (user_id, status, source, activated_at, updated_at) values (auth.uid(), 'PREMIUM_ACTIVE', 'code', now(), now())
  on conflict (user_id) do update set status = 'PREMIUM_ACTIVE', source = 'code', activated_at = now(), expires_at = null, updated_at = now();
  return 'ok';
end $$;

-- "I sent the WhatsApp request" → PENDING (never ACTIVE)
create or replace function public.pinto_request_premium() returns text language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  insert into public.pinto_entitlements (user_id, status, source, requested_at) values (auth.uid(), 'PREMIUM_PENDING', 'request', now())
  on conflict (user_id) do update set requested_at = now(), status = case when public.pinto_entitlements.status = 'PREMIUM_ACTIVE' then 'PREMIUM_ACTIVE' else 'PREMIUM_PENDING' end, updated_at = now();
  return 'ok';
end $$;

-- admin: approve / revoke by e-mail (caller must be in pinto_admins). Data is never deleted on revoke.
create or replace function public.pinto_admin_set_premium(target_email text, active boolean, days int default null) returns text language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if not exists (select 1 from public.pinto_admins a where a.user_id = auth.uid()) then raise exception 'forbidden'; end if;
  select id into t from auth.users where lower(email) = lower(trim(target_email));
  if t is null then return 'not_found'; end if;
  insert into public.pinto_entitlements (user_id, status, source, activated_at, expires_at)
  values (t, case when active then 'PREMIUM_ACTIVE' else 'BASIC' end, 'admin', case when active then now() end, case when active and days is not null then now() + make_interval(days => days) end)
  on conflict (user_id) do update set status = excluded.status, source = 'admin', activated_at = excluded.activated_at, expires_at = excluded.expires_at, updated_at = now();
  return 'ok';
end $$;

revoke execute on function public.pinto_redeem_code(text), public.pinto_request_premium(), public.pinto_admin_set_premium(text, boolean, int) from public, anon;
grant execute on function public.pinto_redeem_code(text), public.pinto_request_premium(), public.pinto_admin_set_premium(text, boolean, int) to authenticated;

-- ---------- Web Push ----------
create table if not exists public.pinto_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  tz text not null default 'Asia/Jerusalem' check (char_length(tz) <= 60),
  user_agent text check (char_length(user_agent) <= 300),
  fail_count int not null default 0,
  last_ok_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists pinto_push_user_idx on public.pinto_push_subscriptions (user_id);
alter table public.pinto_push_subscriptions enable row level security;
create policy pinto_push_all on public.pinto_push_subscriptions for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table if not exists public.pinto_push_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  title text, body text, url text,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.pinto_push_log enable row level security;
create policy pinto_push_log_select on public.pinto_push_log for select to authenticated using (user_id = (select auth.uid()));

-- public VAPID key for the client (the private key never leaves pinto_private)
create or replace function public.pinto_vapid_public_key() returns text language sql security definer set search_path = '' stable as $$
  select value from pinto_private.config where key = 'vapid_public'
$$;
grant execute on function public.pinto_vapid_public_key() to anon, authenticated;

-- server-only accessors used by the pinto-push Edge Function (service role)
create or replace function public.pinto_srv_config(k text) returns text language sql security definer set search_path = '' stable as $$
  select value from pinto_private.config where key = k
$$;
create or replace function public.pinto_srv_set_config(k text, v text) returns void language sql security definer set search_path = '' as $$
  insert into pinto_private.config (key, value) values (k, v) on conflict (key) do update set value = excluded.value, updated_at = now()
$$;
revoke execute on function public.pinto_srv_config(text), public.pinto_srv_set_config(text, text) from public, anon, authenticated;
grant execute on function public.pinto_srv_config(text), public.pinto_srv_set_config(text, text) to service_role;

-- seed: shared code hash (sha256 of the normalized code) and a random cron secret
insert into pinto_private.config (key, value) values ('shared_code_sha256', 'bc0292ab3dd00420d1421d0437e8d28cd54adbc82dca57a9dc18f1e654bf34c8') on conflict (key) do nothing;
insert into pinto_private.config (key, value) values ('cron_secret', encode(extensions.gen_random_bytes(24), 'hex')) on conflict (key) do nothing;
