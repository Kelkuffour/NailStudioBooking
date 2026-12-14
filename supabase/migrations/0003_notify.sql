-- Email Rose when a client sends a request, cancels, or joins the waitlist.
-- The database queues a web request (pg_net, asynchronous) to the site's /api/notify,
-- which sends the email. Nothing here can block or slow a booking: every step is
-- wrapped so a notification problem is swallowed.
--
-- After running this file, store the address and a shared secret once (see supabase/README.md):
--   insert into private.notify_settings (url, secret)
--   values ('https://nailsvoyage.vercel.app/api/notify', gen_random_uuid()::text) returning secret;

do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create schema if not exists extensions;
    create extension if not exists pg_net with schema extensions;
  else
    raise notice 'pg_net is not available here: notifications are off';
  end if;
end $$;

-- Kept out of the public API: no grants to anon or authenticated.
create schema if not exists private;
revoke all on schema private from public;

create table if not exists private.notify_settings (
  id     int primary key default 1 check (id = 1),
  url    text not null check (url ~ '^https://'),
  secret text not null check (char_length(secret) >= 16)
);
revoke all on private.notify_settings from public;

create or replace function private.notify(p_kind text, p_payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare cfg private.notify_settings;
begin
  select * into cfg from private.notify_settings where id = 1;
  if not found then return; end if;
  perform net.http_post(
    url := cfg.url,
    body := jsonb_build_object('kind', p_kind) || p_payload,
    headers := jsonb_build_object('content-type', 'application/json', 'x-notify-secret', cfg.secret),
    timeout_milliseconds := 5000
  );
exception when others then
  raise warning 'notify % failed: %', p_kind, sqlerrm;
end $$;

-- What an email about a booking needs, read at the end of the transaction so the
-- extras and total that request_booking adds after inserting are already there.
create or replace function private.booking_payload(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'business', b.name, 'code', bk.code, 'client', bk.client_name, 'phone', bk.client_phone,
    'service', s.name, 'starts_at', bk.starts_at, 'extras', bk.extras, 'total', bk.total_ghs, 'note', bk.note)
  from public.bookings bk
  join public.businesses b on b.id = bk.business_id
  join public.services s on s.id = bk.service_id
  where bk.id = p_id
$$;

-- A new online request.
create or replace function private.on_booking_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.source = 'online' then perform private.notify('request', private.booking_payload(new.id)); end if;
  return null;
exception when others then return null;
end $$;

-- A client cancelled (through cancel_ticket, with no signed-in user). Rose declining is her own doing.
create or replace function private.on_booking_cancel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' and auth.uid() is null then
    perform private.notify('cancelled', private.booking_payload(new.id));
  end if;
  return null;
exception when others then return null;
end $$;

-- Someone joined the waitlist.
create or replace function private.on_waitlist_join() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify('waitlist', (
    select jsonb_build_object('business', b.name, 'client', new.client_name, 'phone', new.client_phone, 'service', s.name, 'day', new.day)
    from public.businesses b join public.services s on s.id = new.service_id
    where b.id = new.business_id));
  return null;
exception when others then return null;
end $$;

drop trigger if exists notify_request on public.bookings;
create constraint trigger notify_request after insert on public.bookings
  deferrable initially deferred for each row execute function private.on_booking_request();
drop trigger if exists notify_cancel on public.bookings;
create constraint trigger notify_cancel after update of status on public.bookings
  deferrable initially deferred for each row execute function private.on_booking_cancel();
drop trigger if exists notify_waitlist on public.waitlist;
create constraint trigger notify_waitlist after insert on public.waitlist
  deferrable initially deferred for each row execute function private.on_waitlist_join();

revoke all on all functions in schema private from public;
