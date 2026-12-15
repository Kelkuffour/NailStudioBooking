-- Hardening from the launch audit. Runs after 0003_notify.sql. Safe to run again.
--
-- 1. Booking codes come from a secure random source. A code is all a client needs to see
--    or cancel a booking, so it must not be guessable from the database's ordinary random().
-- 2. A request's total can't be lower than the service's own price. The total comes from the
--    browser, so without this check a tampered request could show Rose a wrong (lower) price.
-- 3. A flood guard: at most 30 online requests, and 30 waitlist joins, per business per hour.
--    A small studio never gets near this, but a script sending fake requests would fill the diary.
-- 4. A request's saved choices (sel) must be a JSON object, as the booking page sends.

-- 1 -------------------------------------------------------------------------
-- pgcrypto lives in the "extensions" schema on Supabase and in "public" on a plain Postgres.
create or replace function public.gen_booking_code() returns text
language sql volatile set search_path = public, extensions as $$
  -- 6 characters without look-alikes (no 0/O, 1/I/L), one secure random byte each
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(r.b, i) % 31), 1), '' order by i)
  from (select gen_random_bytes(6) as b) r, generate_series(0, 5) as i
$$;

-- 2, 3, 4 -------------------------------------------------------------------
create or replace function public.request_booking(
  p_slug text, p_service_key text, p_starts_at timestamptz, p_name text, p_phone text,
  p_extras text default null, p_total numeric default null, p_sel jsonb default null, p_note text default null
) returns table (code text, status public.booking_status, starts_at timestamptz, ends_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  b public.businesses;
  s public.services;
  r record;
begin
  select * into b from public.businesses where slug = p_slug and is_live;
  if not found then raise exception 'business_not_found' using errcode = 'P0002'; end if;
  select * into s from public.services where business_id = b.id and key = p_service_key and active;
  if not found then raise exception 'service_not_found' using errcode = 'P0002'; end if;
  if p_total is not null and p_total < s.price_ghs then
    raise exception 'total_invalid' using errcode = '22023';
  end if;
  if p_sel is not null and jsonb_typeof(p_sel) <> 'object' then
    raise exception 'selection_invalid' using errcode = '22023';
  end if;
  if (select count(*) from public.bookings x
       where x.business_id = b.id and x.source = 'online' and x.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'busy_try_later' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.blocks bl where bl.business_id = b.id
              and bl.starts_at < p_starts_at + make_interval(mins => s.minutes) and bl.ends_at > p_starts_at) then
    raise exception 'slot_taken' using errcode = 'P0001';
  end if;
  select * into r from public.book(p_slug, s.id, p_starts_at, p_name, p_phone, null, p_note);
  update public.bookings set extras = nullif(trim(p_extras), ''), total_ghs = p_total, sel = p_sel where bookings.code = r.code;
  return query select r.code, r.status, r.starts_at, r.ends_at;
end $$;

create or replace function public.join_waitlist(p_slug text, p_day date, p_service_key text, p_name text, p_phone text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  b public.businesses;
  s public.services;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  select * into b from public.businesses where slug = p_slug and is_live;
  if not found then raise exception 'business_not_found' using errcode = 'P0002'; end if;
  select * into s from public.services where business_id = b.id and key = p_service_key and active;
  if not found then raise exception 'service_not_found' using errcode = 'P0002'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'name_required' using errcode = '22023'; end if;
  if v_phone ~ '^0[0-9]{9}$' then v_phone := '233' || substr(v_phone, 2); end if;
  if v_phone !~ '^[0-9]{9,15}$' then raise exception 'phone_invalid' using errcode = '22023'; end if;
  if p_day < (now() at time zone b.timezone)::date or p_day > (now() at time zone b.timezone)::date + 60 then
    raise exception 'day_out_of_range' using errcode = '22023';
  end if;
  if (select count(*) from public.waitlist w where w.business_id = b.id and w.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'busy_try_later' using errcode = 'P0001';
  end if;
  if (select count(*) from public.waitlist w where w.business_id = b.id and w.client_phone = v_phone
        and w.day >= (now() at time zone b.timezone)::date) >= 5 then
    raise exception 'too_many_waits' using errcode = 'P0001';
  end if;
  insert into public.waitlist (business_id, day, service_id, client_name, client_phone)
  values (b.id, p_day, s.id, trim(p_name), v_phone)
  on conflict (business_id, day, service_id, client_phone) do nothing;
end $$;

-- The flood guards count recent rows per business; these keep the counts quick.
create index if not exists bookings_business_created_idx on public.bookings (business_id, created_at);
create index if not exists waitlist_business_created_idx on public.waitlist (business_id, created_at);

-- create or replace keeps existing grants; restated so a fresh run is complete on its own.
revoke execute on function public.request_booking(text, text, timestamptz, text, text, text, numeric, jsonb, text) from public;
revoke execute on function public.join_waitlist(text, date, text, text, text) from public;
grant execute on function public.request_booking(text, text, timestamptz, text, text, text, numeric, jsonb, text) to anon, authenticated;
grant execute on function public.join_waitlist(text, date, text, text, text) to anon, authenticated;
grant execute on function public.gen_booking_code() to anon, authenticated;
