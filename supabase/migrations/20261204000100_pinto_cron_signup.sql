-- MIZRAHI PINTO – scheduled Web Push (every 5 minutes) + sign-up rate limiting. Applied after 20261204000000_pinto.sql.
create extension if not exists pg_net;
create extension if not exists pg_cron;

create table if not exists pinto_private.signup_attempts (id bigint generated always as identity primary key, ip text not null, at timestamptz not null default now());
create index if not exists pinto_signup_ip_idx on pinto_private.signup_attempts (ip, at desc);
create or replace function public.pinto_srv_signup_allowed(client_ip text) returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from pinto_private.signup_attempts where at < now() - interval '1 day';
  select count(*) into n from pinto_private.signup_attempts where ip = client_ip and at > now() - interval '1 hour';
  if n >= 8 then return false; end if;
  insert into pinto_private.signup_attempts (ip) values (left(client_ip, 64));
  return true;
end $$;
revoke execute on function public.pinto_srv_signup_allowed(text) from public, anon, authenticated;
grant execute on function public.pinto_srv_signup_allowed(text) to service_role;

-- the cron secret is generated in the database (pinto_private.config) and never leaves it
select cron.unschedule(jobid) from cron.job where jobname = 'pinto-push-every-5-min';
select cron.schedule('pinto-push-every-5-min', '*/5 * * * *', $job$
  select net.http_post(
    url := 'https://epmefghiziadiymdlvhv.supabase.co/functions/v1/pinto-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from pinto_private.config where key = 'cron_secret')),
    body := '{"action":"cron"}'::jsonb,
    timeout_milliseconds := 55000
  );
$job$);
