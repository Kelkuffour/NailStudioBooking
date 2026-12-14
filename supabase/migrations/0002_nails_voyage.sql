-- Nails Voyage additions: what a nail booking carries (shape, add-ons, total),
-- the owner's time off, and the waitlist. Runs after 0001_init.sql.

-- ---------------------------------------------------------------------------
-- Services keep the booking page's own ids (hz-ac1, hz-bg2, ...)
-- ---------------------------------------------------------------------------
alter table public.services add column key text check (key ~ '^[a-z0-9-]{1,30}$');
create unique index services_key_idx on public.services (business_id, key);

-- ---------------------------------------------------------------------------
-- A nail booking's choices: shape and add-ons as text for the owner, the
-- booking page's own record (sel) so a ticket can show them again, and the total.
-- ---------------------------------------------------------------------------
alter table public.bookings
  add column extras    text check (char_length(extras) <= 300),
  add column total_ghs numeric(10, 2) check (total_ghs between 0 and 100000),
  add column sel       jsonb check (pg_column_size(sel) <= 2000);

-- ---------------------------------------------------------------------------
-- Time off: whole days or hours when the owner can't take bookings.
-- ---------------------------------------------------------------------------
create table public.blocks (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  reason      text check (char_length(reason) <= 80),
  created_at  timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index blocks_business_time_idx on public.blocks (business_id, starts_at);
alter table public.blocks enable row level security;
create policy blocks_members on public.blocks for all using (public.is_member(business_id)) with check (public.is_member(business_id));
grant select, insert, update, delete on public.blocks to authenticated;

-- ---------------------------------------------------------------------------
-- Waitlist: clients who want a full day. Only the owner reads it.
-- ---------------------------------------------------------------------------
create table public.waitlist (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  day          date not null,
  service_id   uuid not null,
  client_name  text not null check (char_length(client_name) between 2 and 60),
  client_phone text not null check (client_phone ~ '^[0-9]{9,15}$'),
  created_at   timestamptz not null default now(),
  foreign key (business_id, service_id) references public.services (business_id, id) on delete cascade,
  unique (business_id, day, service_id, client_phone)
);
alter table public.waitlist enable row level security;
create policy waitlist_members on public.waitlist for all using (public.is_member(business_id)) with check (public.is_member(business_id));
grant select, delete on public.waitlist to authenticated;

-- ---------------------------------------------------------------------------
-- Taken times now include time off (staff_id is null for a block: nobody is free).
-- ---------------------------------------------------------------------------
create or replace function public.public_busy(p_slug text, p_from timestamptz, p_to timestamptz)
returns table (staff_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select bk.staff_id, bk.starts_at, bk.ends_at
  from public.bookings bk
  join public.businesses b on b.id = bk.business_id
  where b.slug = p_slug and b.is_live
    and bk.status in ('pending', 'confirmed', 'done')
    and bk.starts_at < p_to and bk.ends_at > p_from
    and p_to - p_from <= interval '62 days'
  union all
  select null::uuid, bl.starts_at, bl.ends_at
  from public.blocks bl
  join public.businesses b on b.id = bl.business_id
  where b.slug = p_slug and b.is_live
    and bl.starts_at < p_to and bl.ends_at > p_from
    and p_to - p_from <= interval '62 days'
$$;

-- ---------------------------------------------------------------------------
-- The booking page's request: picks the service by its key, refuses time off,
-- then books through book() (hours, past times, double bookings, phone limit)
-- and keeps the client's shape, add-ons and total on the booking.
-- ---------------------------------------------------------------------------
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
  if exists (select 1 from public.blocks bl where bl.business_id = b.id
              and bl.starts_at < p_starts_at + make_interval(mins => s.minutes) and bl.ends_at > p_starts_at) then
    raise exception 'slot_taken' using errcode = 'P0001';
  end if;
  select * into r from public.book(p_slug, s.id, p_starts_at, p_name, p_phone, null, p_note);
  update public.bookings set extras = nullif(trim(p_extras), ''), total_ghs = p_total, sel = p_sel where bookings.code = r.code;
  return query select r.code, r.status, r.starts_at, r.ends_at;
end $$;

-- A client's ticket, now with the service key and their choices so the page can show them.
drop function public.get_ticket(text);
create function public.get_ticket(p_code text)
returns table (code text, status public.booking_status, starts_at timestamptz, ends_at timestamptz,
               client_name text, business_name text, business_slug text, business_phone text, brand text,
               service_name text, service_key text, staff_name text, extras text, total_ghs numeric, sel jsonb)
language sql stable security definer set search_path = public as $$
  select bk.code, bk.status, bk.starts_at, bk.ends_at, bk.client_name, b.name, b.slug, b.phone, b.brand,
         s.name, s.key, st.name, bk.extras, bk.total_ghs, bk.sel
  from public.bookings bk
  join public.businesses b on b.id = bk.business_id
  join public.services s on s.id = bk.service_id
  join public.staff st on st.id = bk.staff_id
  where bk.code = upper(trim(p_code))
$$;

-- Join the waitlist for a full day. Joining twice is harmless.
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
  if (select count(*) from public.waitlist w where w.business_id = b.id and w.client_phone = v_phone and w.day >= current_date) >= 5 then
    raise exception 'too_many_waits' using errcode = 'P0001';
  end if;
  insert into public.waitlist (business_id, day, service_id, client_name, client_phone)
  values (b.id, p_day, s.id, trim(p_name), v_phone)
  on conflict (business_id, day, service_id, client_phone) do nothing;
end $$;

revoke execute on function public.request_booking(text, text, timestamptz, text, text, text, numeric, jsonb, text) from public;
revoke execute on function public.get_ticket(text) from public;
revoke execute on function public.join_waitlist(text, date, text, text, text) from public;
grant execute on function public.request_booking(text, text, timestamptz, text, text, text, numeric, jsonb, text) to anon, authenticated;
grant execute on function public.get_ticket(text) to anon, authenticated;
grant execute on function public.join_waitlist(text, date, text, text, text) to anon, authenticated;

-- Live updates for the owner's page.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.blocks, public.waitlist;
  end if;
end $$;
