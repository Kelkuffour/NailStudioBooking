-- Slotted: initial schema for the real product.
-- Owners sign up with email, create their business and manage bookings.
-- Clients book on a public page (slotted.app/<slug>) without an account.
--
-- Security model
--   * Row-level security on every table. Owners only ever see their own business.
--   * Clients never read the bookings table. They go through a few
--     security-definer functions (busy times, book, ticket, cancel) that return
--     only what a client may see.
--   * Double bookings are impossible: an exclusion constraint stops two active
--     bookings for the same staff member from overlapping, even when two clients
--     press Book at the same moment.

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.booking_status as enum ('pending', 'confirmed', 'done', 'cancelled', 'no_show');
create type public.booking_source as enum ('online', 'walk_in', 'owner');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.businesses (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  name          text not null check (char_length(name) between 2 and 60),
  trade         text not null default 'other' check (trade in ('barber', 'braids', 'nails', 'other')),
  area          text check (char_length(area) <= 80),
  phone         text check (phone ~ '^[0-9]{9,15}$'),
  brand         text not null default '#FFB81C' check (brand ~ '^#[0-9A-Fa-f]{6}$'),
  auto_confirm  boolean not null default true,
  timezone      text not null default 'Africa/Accra',
  is_live       boolean not null default false,  -- public booking page on/off
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint slug_format check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' and slug !~ '--'),
  constraint slug_not_reserved check (slug not in (
    'home', 'dashboard', 'login', 'signin', 'signup', 'sign-in', 'sign-up', 'logout', 'auth', 'api', 'admin',
    'app', 'settings', 'account', 'pricing', 'faq', 'terms', 'privacy', 'help', 'support', 'about', 'blog',
    'www', 'slotted', 'book', 'ticket', 'static', 'assets', 'new'))
);

create table public.members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null default 'owner' check (role in ('owner', 'staff')),
  created_at  timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index members_user_idx on public.members (user_id);

create table public.staff (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  tone        text not null default 'sky',
  active      boolean not null default true,
  sort        int not null default 0,
  unique (business_id, id)
);

create table public.services (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  minutes     int not null check (minutes between 5 and 600),
  price_ghs   numeric(10, 2) not null default 0 check (price_ghs >= 0),
  note        text check (char_length(note) <= 80),
  active      boolean not null default true,
  sort        int not null default 0,
  unique (business_id, id)
);

-- One row per open day. A missing weekday means closed. 0 = Sunday.
create table public.opening_hours (
  business_id uuid not null references public.businesses (id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),
  opens       time not null,
  closes      time not null,
  primary key (business_id, weekday),
  check (opens < closes)
);

create or replace function public.gen_booking_code() returns text
language sql volatile as $$
  -- 6 characters without look-alikes (no 0/O, 1/I/L)
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, 6)
$$;

create table public.bookings (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  service_id   uuid not null,
  staff_id     uuid not null,
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  during       tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  client_name  text not null check (char_length(client_name) between 2 and 60),
  client_phone text check (client_phone ~ '^[0-9]{9,15}$'),
  note         text check (char_length(note) <= 300),
  status       public.booking_status not null default 'confirmed',
  source       public.booking_source not null default 'owner',
  code         text not null unique default public.gen_booking_code(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (ends_at > starts_at),
  -- staff and service must belong to the same business as the booking
  foreign key (business_id, staff_id) references public.staff (business_id, id) on delete cascade,
  foreign key (business_id, service_id) references public.services (business_id, id) on delete cascade,
  -- the double-booking guarantee
  constraint no_overlap exclude using gist (staff_id with =, during with &&)
    where (status in ('pending', 'confirmed', 'done'))
);
create index bookings_business_time_idx on public.bookings (business_id, starts_at);

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger businesses_touch before update on public.businesses for each row execute function public.touch_updated_at();
create trigger bookings_touch before update on public.bookings for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Membership helper (security definer so policies don't recurse into members)
-- ---------------------------------------------------------------------------
create or replace function public.is_member(bid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m where m.business_id = bid and m.user_id = auth.uid())
$$;

create or replace function public.is_owner(bid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m where m.business_id = bid and m.user_id = auth.uid() and m.role = 'owner')
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.businesses    enable row level security;
alter table public.members       enable row level security;
alter table public.staff         enable row level security;
alter table public.services      enable row level security;
alter table public.opening_hours enable row level security;
alter table public.bookings      enable row level security;

-- Businesses: anyone can read a live business (its booking page); members read and edit their own.
create policy businesses_read on public.businesses for select using (is_live or public.is_member(id));
create policy businesses_edit on public.businesses for update using (public.is_member(id)) with check (public.is_member(id));
create policy businesses_delete on public.businesses for delete using (public.is_owner(id));

-- Members: you see the team of businesses you belong to. Joining happens through create_business().
create policy members_read on public.members for select using (user_id = auth.uid() or public.is_member(business_id));
create policy members_remove on public.members for delete using (public.is_owner(business_id) and user_id <> auth.uid());

-- Staff, services, hours: public read for live businesses (the booking page needs them); members manage.
create policy staff_read on public.staff for select
  using (public.is_member(business_id) or exists (select 1 from public.businesses b where b.id = business_id and b.is_live));
create policy staff_write on public.staff for all using (public.is_member(business_id)) with check (public.is_member(business_id));

create policy services_read on public.services for select
  using (public.is_member(business_id) or exists (select 1 from public.businesses b where b.id = business_id and b.is_live));
create policy services_write on public.services for all using (public.is_member(business_id)) with check (public.is_member(business_id));

create policy hours_read on public.opening_hours for select
  using (public.is_member(business_id) or exists (select 1 from public.businesses b where b.id = business_id and b.is_live));
create policy hours_write on public.opening_hours for all using (public.is_member(business_id)) with check (public.is_member(business_id));

-- Bookings: members only. Clients use the functions below.
create policy bookings_members on public.bookings for all using (public.is_member(business_id)) with check (public.is_member(business_id));

-- Table privileges (RLS still applies on top).
revoke all on all tables in schema public from anon, authenticated;
grant select on public.businesses, public.staff, public.services, public.opening_hours to anon, authenticated;
grant update, delete on public.businesses to authenticated;
grant select, delete on public.members to authenticated;
grant insert, update, delete on public.staff, public.services, public.opening_hours to authenticated;
grant select, insert, update, delete on public.bookings to authenticated;

-- ---------------------------------------------------------------------------
-- Owner sign-up: create a business and become its owner
-- ---------------------------------------------------------------------------
create or replace function public.slug_available(p_slug text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'
     and p_slug !~ '--'
     and not exists (select 1 from public.businesses where slug = p_slug)
$$;

create or replace function public.create_business(
  p_slug text, p_name text, p_trade text default 'other', p_area text default null, p_phone text default null
) returns public.businesses
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  b public.businesses;
begin
  if uid is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if (select count(*) from public.members where user_id = uid and role = 'owner') >= 5 then
    raise exception 'too_many_businesses' using errcode = 'P0001';
  end if;
  insert into public.businesses (slug, name, trade, area, phone)
  values (lower(trim(p_slug)), trim(p_name), coalesce(p_trade, 'other'), nullif(trim(p_area), ''), nullif(p_phone, ''))
  returning * into b;
  insert into public.members (business_id, user_id, role) values (b.id, uid, 'owner');
  -- Sensible starting hours (Mon–Sat, 9am–7pm); the owner edits them in setup.
  insert into public.opening_hours (business_id, weekday, opens, closes)
  select b.id, d, '09:00', '19:00' from generate_series(1, 6) d;
  return b;
end $$;

-- ---------------------------------------------------------------------------
-- Client booking functions (no account needed)
-- ---------------------------------------------------------------------------

-- Taken times for a live business, without any client details.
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
$$;

-- Book a slot. With no staff chosen, the first free staff member (fewest bookings that day) gets it.
create or replace function public.book(
  p_slug text, p_service_id uuid, p_starts_at timestamptz, p_name text, p_phone text,
  p_staff_id uuid default null, p_note text default null
) returns table (code text, status public.booking_status, staff_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  b    public.businesses;
  s    public.services;
  h    public.opening_hours;
  v_end timestamptz;
  v_local timestamp;
  v_status public.booking_status;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  cand uuid;
  r public.bookings;
begin
  select * into b from public.businesses where slug = p_slug and is_live;
  if not found then raise exception 'business_not_found' using errcode = 'P0002'; end if;

  select * into s from public.services where id = p_service_id and business_id = b.id and active;
  if not found then raise exception 'service_not_found' using errcode = 'P0002'; end if;

  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'name_required' using errcode = '22023'; end if;
  if v_phone !~ '^[0-9]{9,15}$' then raise exception 'phone_invalid' using errcode = '22023'; end if;
  -- Ghana numbers typed locally (024…) become international (23324…)
  if v_phone ~ '^0[0-9]{9}$' then v_phone := '233' || substr(v_phone, 2); end if;

  if p_starts_at < now() then raise exception 'time_in_past' using errcode = '22023'; end if;
  if p_starts_at > now() + interval '60 days' then raise exception 'too_far_ahead' using errcode = '22023'; end if;

  v_end := p_starts_at + make_interval(mins => s.minutes);
  v_local := p_starts_at at time zone b.timezone;
  select * into h from public.opening_hours
   where business_id = b.id and weekday = extract(dow from v_local)::int;
  if not found
     or v_local::time < h.opens
     or (v_end at time zone b.timezone)::time > h.closes
     or (v_end at time zone b.timezone)::date <> v_local::date then
    raise exception 'outside_opening_hours' using errcode = '22023';
  end if;

  -- Guard against one phone number filling the diary.
  if (select count(*) from public.bookings x
       where x.business_id = b.id and x.client_phone = v_phone
         and x.status in ('pending', 'confirmed') and x.starts_at > now()) >= 3 then
    raise exception 'too_many_bookings' using errcode = 'P0001';
  end if;

  v_status := case when b.auto_confirm then 'confirmed' else 'pending' end;

  for cand in
    select st.id from public.staff st
    where st.business_id = b.id and st.active and (p_staff_id is null or st.id = p_staff_id)
    order by (select count(*) from public.bookings x
               where x.staff_id = st.id and x.status in ('pending', 'confirmed')
                 and (x.starts_at at time zone b.timezone)::date = v_local::date), st.sort, st.name
  loop
    begin
      insert into public.bookings (business_id, service_id, staff_id, starts_at, ends_at, client_name, client_phone, note, status, source)
      values (b.id, s.id, cand, p_starts_at, v_end, trim(p_name), v_phone, nullif(trim(p_note), ''), v_status, 'online')
      returning * into r;
      return query select r.code, r.status, r.staff_id, r.starts_at, r.ends_at;
      return;
    exception
      when exclusion_violation then null;  -- that person is busy; try the next one
      when unique_violation then           -- booking code clash (very rare): retry once with a new code
        begin
          insert into public.bookings (business_id, service_id, staff_id, starts_at, ends_at, client_name, client_phone, note, status, source, code)
          values (b.id, s.id, cand, p_starts_at, v_end, trim(p_name), v_phone, nullif(trim(p_note), ''), v_status, 'online', public.gen_booking_code())
          returning * into r;
          return query select r.code, r.status, r.staff_id, r.starts_at, r.ends_at;
          return;
        exception when exclusion_violation then null;
        end;
    end;
  end loop;

  raise exception 'slot_taken' using errcode = 'P0001';
end $$;

-- A client's ticket, looked up by its code. Only what the ticket shows.
create or replace function public.get_ticket(p_code text)
returns table (code text, status public.booking_status, starts_at timestamptz, ends_at timestamptz,
               client_name text, business_name text, business_slug text, business_phone text, brand text,
               service_name text, staff_name text)
language sql stable security definer set search_path = public as $$
  select bk.code, bk.status, bk.starts_at, bk.ends_at, bk.client_name, b.name, b.slug, b.phone, b.brand, s.name, st.name
  from public.bookings bk
  join public.businesses b on b.id = bk.business_id
  join public.services s on s.id = bk.service_id
  join public.staff st on st.id = bk.staff_id
  where bk.code = upper(trim(p_code))
$$;

-- A client cancels their own upcoming booking with its code.
create or replace function public.cancel_ticket(p_code text) returns public.booking_status
language plpgsql security definer set search_path = public as $$
declare v public.booking_status;
begin
  update public.bookings set status = 'cancelled'
   where code = upper(trim(p_code)) and status in ('pending', 'confirmed') and starts_at > now()
  returning status into v;
  if v is null then raise exception 'cannot_cancel' using errcode = 'P0001'; end if;
  return v;
end $$;

revoke execute on all functions in schema public from public;
grant execute on function public.slug_available(text) to anon, authenticated;
grant execute on function public.public_busy(text, timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.book(text, uuid, timestamptz, text, text, uuid, text) to anon, authenticated;
grant execute on function public.get_ticket(text) to anon, authenticated;
grant execute on function public.cancel_ticket(text) to anon, authenticated;
grant execute on function public.create_business(text, text, text, text, text) to authenticated;
grant execute on function public.is_member(uuid), public.is_owner(uuid), public.gen_booking_code() to anon, authenticated;

-- Live updates on the owner's calendar (Supabase Realtime).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.bookings;
  end if;
end $$;
