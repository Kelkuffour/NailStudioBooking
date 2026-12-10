-- Managed, dashboardless platform.
--
-- Businesses no longer sign in. The operator configures each business from a
-- versioned file (tenants/<slug>.json → apply_tenant()). Owners hear about
-- bookings through their calendar and WhatsApp, and change a booking through a
-- private manage link. The database stays the single source of truth: a booking
-- and the jobs that follow from it (calendar writes, reminders) are committed in
-- one transaction, and the jobs are retried until they succeed.
--
-- Security model
--   * Anonymous visitors can read nothing directly. They may only call
--     get_business_public(), get_slots() and get_ticket().
--   * Booking, managing a booking and joining a waitlist go through Edge
--     Functions (spam check + rate limit), which call the functions below with
--     the service role.
--   * Manage links carry a long random token; only its SHA-256 hash is stored.

-- ---------------------------------------------------------------------------
-- 1. Retire owner sign-in
-- ---------------------------------------------------------------------------
drop policy if exists businesses_read on public.businesses;
drop policy if exists businesses_edit on public.businesses;
drop policy if exists businesses_delete on public.businesses;
drop policy if exists members_read on public.members;
drop policy if exists members_remove on public.members;
drop policy if exists staff_read on public.staff;
drop policy if exists staff_write on public.staff;
drop policy if exists services_read on public.services;
drop policy if exists services_write on public.services;
drop policy if exists hours_read on public.opening_hours;
drop policy if exists hours_write on public.opening_hours;
drop policy if exists bookings_members on public.bookings;
drop function if exists public.create_business(text, text, text, text, text);
drop function if exists public.slug_available(text);
drop function if exists public.public_busy(text, timestamptz, timestamptz);
drop function if exists public.cancel_ticket(text);
drop function if exists public.book(text, uuid, timestamptz, text, text, uuid, text);
drop function if exists public.get_ticket(text);
drop function if exists public.is_owner(uuid);
drop function if exists public.is_member(uuid);
drop table if exists public.members;

do $$ begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'bookings') then
    alter publication supabase_realtime drop table public.bookings;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Businesses: everything the booking page and the automation need
-- ---------------------------------------------------------------------------
alter table public.businesses
  add column tagline            text check (char_length(tagline) <= 80),
  add column owner_name         text check (char_length(owner_name) <= 40),   -- "Haizel confirms on WhatsApp"
  add column whatsapp           text check (whatsapp ~ '^[0-9]{9,15}$'),
  add column currency           text not null default 'GHS' check (currency ~ '^[A-Z]{3}$'),
  add column deposit_amount     numeric(10, 2) not null default 0 check (deposit_amount >= 0),
  add column deposit_note       text check (char_length(deposit_note) <= 300),  -- how to pay it
  add column policies           jsonb not null default '[]' check (jsonb_typeof(policies) = 'array'),
  add column theme              jsonb not null default '{}' check (jsonb_typeof(theme) = 'object'),
  add column copy               jsonb not null default '{}' check (jsonb_typeof(copy) = 'object'),
  add column buffer_minutes     int not null default 0 check (buffer_minutes between 0 and 120),
  add column min_notice_minutes int not null default 120 check (min_notice_minutes between 0 and 10080),
  add column max_days_ahead     int not null default 60 check (max_days_ahead between 1 and 365),
  add column slot_step_minutes  int not null default 30 check (slot_step_minutes between 5 and 240),
  add column slot_times         int[] check (slot_times is null or (0 <= all (slot_times) and 1440 > all (slot_times))),
  add column calendar_id        text check (char_length(calendar_id) <= 200),
  add column calendar_status    text not null default 'not_connected' check (calendar_status in ('not_connected', 'ok', 'broken')),
  add column calendar_checked_at timestamptz,
  add column ics_token_hash     bytea;
alter table public.businesses alter column brand drop not null;

-- ---------------------------------------------------------------------------
-- 3. Catalogue
-- ---------------------------------------------------------------------------
alter table public.services rename column price_ghs to price;
alter table public.services
  add column category    text not null default '' check (char_length(category) <= 40),
  add column description text check (char_length(description) <= 160),
  add column key         text;  -- stable name from the tenant file, so re-applying updates in place
alter table public.services add constraint services_key unique (business_id, key);

create table public.option_groups (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  key         text not null,
  name        text not null check (char_length(name) between 1 and 40),
  pick        text not null check (pick in ('one', 'many')),
  required    boolean not null default false,
  sort        int not null default 0,
  unique (business_id, key),
  unique (business_id, id)
);

create table public.options (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null,
  group_id      uuid not null,
  key           text not null,
  name          text not null check (char_length(name) between 1 and 60),
  price         numeric(10, 2) not null default 0 check (price >= 0),
  extra_minutes int not null default 0 check (extra_minutes between 0 and 240),
  note          text check (char_length(note) <= 120),
  is_default    boolean not null default false,
  active        boolean not null default true,
  sort          int not null default 0,
  foreign key (business_id, group_id) references public.option_groups (business_id, id) on delete cascade,
  unique (group_id, key)
);
create index options_business_idx on public.options (business_id);

-- "Book this look": a photo with a ready-made selection.
create table public.gallery_items (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 60),
  image       text not null check (char_length(image) <= 300),
  service_key text,
  option_keys text[] not null default '{}',
  sort        int not null default 0
);
create index gallery_business_idx on public.gallery_items (business_id, sort);

-- ---------------------------------------------------------------------------
-- 4. Availability
-- ---------------------------------------------------------------------------
-- Several intervals per day (for a lunch break).
alter table public.opening_hours drop constraint opening_hours_pkey;
alter table public.opening_hours add primary key (business_id, weekday, opens);

-- Days off, holidays and one-off blocks set by the operator.
create table public.blocked_times (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  reason      text check (char_length(reason) <= 120),
  check (ends_at > starts_at)
);
create index blocked_business_idx on public.blocked_times (business_id, starts_at);

-- The owner's own busy times, copied from their calendar every 15 minutes.
create table public.external_busy (
  business_id uuid not null references public.businesses (id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  fetched_at  timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index external_busy_idx on public.external_busy (business_id, starts_at);

-- ---------------------------------------------------------------------------
-- 5. Bookings
-- ---------------------------------------------------------------------------
-- The double-booking guard now covers the appointment plus the clean-up buffer.
alter table public.bookings drop constraint no_overlap;
alter table public.bookings drop column during;
alter table public.bookings
  add column held_until         timestamptz,
  add column options            jsonb not null default '[]' check (jsonb_typeof(options) = 'array'),
  add column total              numeric(10, 2) not null default 0 check (total >= 0),
  add column deposit            numeric(10, 2) not null default 0 check (deposit >= 0),
  add column calendar_event_id  text,
  add column calendar_synced_at timestamptz,
  add column reminded_at        timestamptz;
update public.bookings set held_until = ends_at;
alter table public.bookings alter column held_until set not null;
alter table public.bookings add constraint held_after_end check (held_until >= ends_at);
-- A booking made without a buffer (by the operator, say) is held until it ends.
create or replace function public.fill_held_until() returns trigger language plpgsql as $$
begin
  if new.held_until is null or new.held_until < new.ends_at then new.held_until := new.ends_at; end if;
  return new;
end $$;
create trigger bookings_held before insert or update of ends_at, held_until on public.bookings
  for each row execute function public.fill_held_until();
alter table public.bookings add column during tstzrange generated always as (tstzrange(starts_at, held_until, '[)')) stored;
alter table public.bookings add constraint no_overlap exclude using gist (staff_id with =, during with &&)
  where (status in ('pending', 'confirmed', 'done'));

-- Who did what to a booking.
create table public.booking_events (
  id         bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  kind       text not null check (kind in ('created', 'confirmed', 'declined', 'cancelled', 'rescheduled', 'calendar_synced', 'reminder_sent')),
  actor      text not null check (actor in ('client', 'owner', 'operator', 'system')),
  detail     jsonb not null default '{}',
  at         timestamptz not null default now()
);
create index booking_events_booking_idx on public.booking_events (booking_id, at);

create table public.waitlist (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  day         date not null,
  service_id  uuid,
  client_name text not null check (char_length(client_name) between 2 and 60),
  client_phone text not null check (client_phone ~ '^[0-9]{9,15}$'),
  created_at  timestamptz not null default now(),
  unique (business_id, day, client_phone)
);

-- ---------------------------------------------------------------------------
-- 6. Automation and security
-- ---------------------------------------------------------------------------
-- Jobs that follow from a booking. Written in the same transaction as the
-- booking; a worker sends them and retries with backoff. dedupe_key stops a job
-- from being queued twice.
create table public.outbox (
  id              bigint generated always as identity primary key,
  business_id     uuid not null references public.businesses (id) on delete cascade,
  booking_id      uuid references public.bookings (id) on delete cascade,
  kind            text not null check (kind in ('calendar_upsert', 'calendar_delete', 'operator_alert')),
  payload         jsonb not null default '{}',
  dedupe_key      text not null unique,
  status          text not null default 'queued' check (status in ('queued', 'sending', 'done', 'failed')),
  attempts        int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error      text,
  created_at      timestamptz not null default now(),
  done_at         timestamptz
);
create index outbox_due_idx on public.outbox (next_attempt_at) where status in ('queued', 'sending');

create table public.manage_tokens (
  token_hash bytea primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  role       text not null check (role in ('client', 'owner')),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index manage_tokens_booking_idx on public.manage_tokens (booking_id);

create table public.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  hits         int not null default 0,
  primary key (key, window_start)
);

alter table public.option_groups  enable row level security;
alter table public.options        enable row level security;
alter table public.gallery_items  enable row level security;
alter table public.blocked_times  enable row level security;
alter table public.external_busy  enable row level security;
alter table public.booking_events enable row level security;
alter table public.waitlist       enable row level security;
alter table public.outbox         enable row level security;
alter table public.manage_tokens  enable row level security;
alter table public.rate_limits    enable row level security;

-- No policies: with RLS on and no policy, anon and authenticated see nothing.
revoke all on all tables in schema public from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. Helpers
-- ---------------------------------------------------------------------------
create or replace function public.normalize_phone(p text) returns text
language sql immutable as $$
  select case
    when d ~ '^0[0-9]{9}$' then '233' || substr(d, 2)   -- Ghana, typed locally: 024… → 23324…
    when d ~ '^[0-9]{9,15}$' then d
  end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x
$$;

create or replace function public.hash_token(p_token text) returns bytea
language sql immutable as $$ select digest(coalesce(p_token, ''), 'sha256') $$;

create or replace function public.new_token() returns text
language sql volatile as $$
  select translate(rtrim(encode(gen_random_bytes(32), 'base64'), '='), '+/', '-_')
$$;

-- Fixed-window rate limit. Returns true if the call is allowed.
create or replace function public.hit_rate_limit(p_key text, p_window interval, p_max int) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / extract(epoch from p_window)) * extract(epoch from p_window));
  n int;
begin
  insert into public.rate_limits (key, window_start, hits) values (p_key, w, 1)
  on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into n;
  delete from public.rate_limits where window_start < now() - interval '1 day';
  return n <= p_max;
end $$;

-- Price, length and a snapshot of the chosen options. Validates the choice
-- against the business's option groups (one-of groups, required groups).
create or replace function public.quote(p_business uuid, p_service uuid, p_option_ids uuid[])
returns table (price numeric, minutes int, options jsonb)
language plpgsql stable security definer set search_path = public as $$
declare
  s public.services;
  g record;
  n int;
  ids uuid[] := coalesce(p_option_ids, '{}');
begin
  select * into s from public.services where id = p_service and business_id = p_business and active;
  if not found then raise exception 'service_not_found' using errcode = 'P0002'; end if;
  if cardinality(ids) <> (select count(distinct x) from unnest(ids) x) then
    raise exception 'options_invalid' using errcode = '22023';
  end if;
  if (select count(*) from public.options o where o.id = any (ids) and o.business_id = p_business and o.active) <> cardinality(ids) then
    raise exception 'options_invalid' using errcode = '22023';
  end if;
  for g in select * from public.option_groups where business_id = p_business loop
    select count(*) into n from public.options o where o.group_id = g.id and o.id = any (ids);
    if g.pick = 'one' and n > 1 then raise exception 'options_invalid' using errcode = '22023'; end if;
    if g.required and n = 0 then raise exception 'option_required' using errcode = '22023'; end if;
  end loop;
  return query
  select s.price + coalesce(sum(o.price), 0),
         s.minutes + coalesce(sum(o.extra_minutes), 0)::int,
         coalesce(jsonb_agg(jsonb_build_object('group', g2.name, 'name', o.name, 'price', o.price) order by g2.sort, o.sort)
                  filter (where o.id is not null), '[]')
  from (select 1) one
  left join public.options o on o.id = any (ids)
  left join public.option_groups g2 on g2.id = o.group_id;
end $$;

-- Is [p_start, p_held) free for a business? (Opening hours, blocked times,
-- the owner's calendar, and at least one staff member without a booking.)
create or replace function public.slot_is_free(p_business uuid, p_start timestamptz, p_end timestamptz, p_held timestamptz, p_ignore uuid default null)
returns uuid  -- the staff member who is free, or null
language plpgsql stable security definer set search_path = public as $$
declare
  b public.businesses;
  v_local timestamp;
  ok boolean;
  st uuid;
begin
  select * into b from public.businesses where id = p_business;
  v_local := p_start at time zone b.timezone;
  -- the appointment itself must fit inside one opening interval on that day
  select exists (
    select 1 from public.opening_hours h
     where h.business_id = b.id and h.weekday = extract(dow from v_local)::int
       and v_local::time >= h.opens
       and (p_end at time zone b.timezone)::time <= h.closes
       and (p_end at time zone b.timezone)::date = v_local::date
  ) into ok;
  if not ok then return null; end if;
  if exists (select 1 from public.blocked_times x where x.business_id = b.id and x.starts_at < p_held and x.ends_at > p_start) then return null; end if;
  if exists (select 1 from public.external_busy x where x.business_id = b.id and x.starts_at < p_end and x.ends_at > p_start) then return null; end if;
  select s.id into st from public.staff s
   where s.business_id = b.id and s.active
     and not exists (select 1 from public.bookings k
                      where k.staff_id = s.id and k.status in ('pending', 'confirmed', 'done')
                        and k.during && tstzrange(p_start, p_held, '[)')
                        and k.id is distinct from p_ignore)
   order by (select count(*) from public.bookings k2
              where k2.staff_id = s.id and k2.status in ('pending', 'confirmed')
                and (k2.starts_at at time zone b.timezone)::date = v_local::date), s.sort, s.name
   limit 1;
  return st;
end $$;

-- ---------------------------------------------------------------------------
-- 8. Public functions (anonymous)
-- ---------------------------------------------------------------------------
-- Everything the booking page shows for one business.
create or replace function public.get_business_public(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'slug', b.slug, 'name', b.name, 'tagline', b.tagline, 'area', b.area, 'ownerName', b.owner_name,
    'whatsapp', b.whatsapp, 'currency', b.currency, 'timezone', b.timezone,
    'deposit', b.deposit_amount, 'depositNote', b.deposit_note, 'autoConfirm', b.auto_confirm,
    'policies', b.policies, 'theme', b.theme, 'copy', b.copy,
    'rules', jsonb_build_object('minNoticeMinutes', b.min_notice_minutes, 'maxDaysAhead', b.max_days_ahead),
    'hours', (select coalesce(jsonb_agg(jsonb_build_object('weekday', h.weekday, 'opens', to_char(h.opens, 'HH24:MI'), 'closes', to_char(h.closes, 'HH24:MI')) order by h.weekday, h.opens), '[]')
                from public.opening_hours h where h.business_id = b.id),
    'services', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'key', s.key, 'name', s.name, 'category', s.category,
                   'description', s.description, 'minutes', s.minutes, 'price', s.price) order by s.sort, s.name), '[]')
                 from public.services s where s.business_id = b.id and s.active),
    'optionGroups', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'key', g.key, 'name', g.name, 'pick', g.pick, 'required', g.required,
                       'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'key', o.key, 'name', o.name, 'price', o.price,
                                     'extraMinutes', o.extra_minutes, 'note', o.note, 'default', o.is_default) order by o.sort, o.name), '[]')
                                   from public.options o where o.group_id = g.id and o.active)) order by g.sort), '[]')
                     from public.option_groups g where g.business_id = b.id),
    'gallery', (select coalesce(jsonb_agg(jsonb_build_object('title', i.title, 'image', i.image, 'service', i.service_key, 'options', i.option_keys) order by i.sort), '[]')
                from public.gallery_items i where i.business_id = b.id)
  )
  from public.businesses b
  where b.slug = lower(trim(p_slug)) and b.is_live
$$;

-- Free start times for a service and its options, between two local dates.
create or replace function public.get_slots(p_slug text, p_from date, p_to date, p_service uuid, p_option_ids uuid[] default '{}')
returns table (starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  b public.businesses;
  q record;
  d date;
  h record;
  m int;
  t timestamptz;
  earliest timestamptz;
  latest timestamptz;
begin
  select * into b from public.businesses where slug = lower(trim(p_slug)) and is_live;
  if not found then raise exception 'business_not_found' using errcode = 'P0002'; end if;
  if p_to < p_from or p_to - p_from > 31 then raise exception 'range_invalid' using errcode = '22023'; end if;
  select * into q from public.quote(b.id, p_service, p_option_ids);
  earliest := now() + make_interval(mins => b.min_notice_minutes);
  latest := now() + make_interval(days => b.max_days_ahead);
  d := p_from;
  while d <= p_to loop
    for h in select * from public.opening_hours where business_id = b.id and weekday = extract(dow from d)::int order by opens loop
      for m in
        select x from unnest(coalesce(b.slot_times,
          (select array_agg(g) from generate_series(0, 1439, b.slot_step_minutes) g))) x
        where x >= extract(epoch from h.opens)::int / 60 order by x
      loop
        t := (d + make_interval(mins => m)) at time zone b.timezone;
        continue when t < earliest or t > latest;
        exit when ((t + make_interval(mins => q.minutes)) at time zone b.timezone)::time > h.closes
               or ((t + make_interval(mins => q.minutes)) at time zone b.timezone)::date <> d;
        if public.slot_is_free(b.id, t, t + make_interval(mins => q.minutes),
                               t + make_interval(mins => q.minutes + b.buffer_minutes)) is not null then
          starts_at := t; return next;
        end if;
      end loop;
    end loop;
    d := d + 1;
  end loop;
end $$;

-- A ticket by its short code: for viewing only. Changing a booking needs the manage link.
create or replace function public.get_ticket(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'code', bk.code, 'status', bk.status, 'startsAt', bk.starts_at, 'endsAt', bk.ends_at,
    'clientName', bk.client_name, 'service', s.name, 'category', s.category, 'options', bk.options,
    'total', bk.total, 'deposit', bk.deposit, 'currency', b.currency,
    'business', jsonb_build_object('slug', b.slug, 'name', b.name, 'whatsapp', b.whatsapp, 'ownerName', b.owner_name, 'timezone', b.timezone))
  from public.bookings bk
  join public.businesses b on b.id = bk.business_id
  join public.services s on s.id = bk.service_id
  where bk.code = upper(trim(p_code))
$$;

-- ---------------------------------------------------------------------------
-- 9. Service-role functions (called by Edge Functions)
-- ---------------------------------------------------------------------------
create or replace function public.queue_calendar(p_booking uuid, p_owner_token text default null)
returns void language plpgsql security definer set search_path = public as $$
declare k public.bookings;
begin
  select * into k from public.bookings where id = p_booking;
  insert into public.outbox (business_id, booking_id, kind, payload, dedupe_key)
  values (k.business_id, k.id,
          case when k.status in ('cancelled', 'no_show') then 'calendar_delete' else 'calendar_upsert' end,
          case when p_owner_token is null then '{}'::jsonb else jsonb_build_object('ownerToken', p_owner_token) end,
          'cal:' || k.id || ':' || extract(epoch from k.updated_at)::text || ':' || k.status)
  on conflict (dedupe_key) do nothing;
end $$;

-- Make a booking. Returns the ticket code and the two private manage tokens
-- (client and owner). The raw tokens are never stored.
create or replace function public.book(
  p_slug text, p_service uuid, p_option_ids uuid[], p_starts_at timestamptz,
  p_name text, p_phone text, p_note text default null
) returns table (code text, status public.booking_status, starts_at timestamptz, ends_at timestamptz,
                 total numeric, client_token text, owner_token text)
language plpgsql security definer set search_path = public as $$
declare
  b public.businesses;
  q record;
  v_phone text := public.normalize_phone(p_phone);
  v_end timestamptz;
  v_held timestamptz;
  st uuid;
  r public.bookings;
  ct text := public.new_token();
  ot text := public.new_token();
begin
  select * into b from public.businesses where slug = lower(trim(p_slug)) and is_live;
  if not found then raise exception 'business_not_found' using errcode = 'P0002'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'name_required' using errcode = '22023'; end if;
  if v_phone is null then raise exception 'phone_invalid' using errcode = '22023'; end if;
  if p_starts_at < now() + make_interval(mins => b.min_notice_minutes) then raise exception 'too_soon' using errcode = '22023'; end if;
  if p_starts_at > now() + make_interval(days => b.max_days_ahead) then raise exception 'too_far_ahead' using errcode = '22023'; end if;
  if (select count(*) from public.bookings x
       where x.business_id = b.id and x.client_phone = v_phone
         and x.status in ('pending', 'confirmed') and x.starts_at > now()) >= 3 then
    raise exception 'too_many_bookings' using errcode = 'P0001';
  end if;

  select * into q from public.quote(b.id, p_service, p_option_ids);
  v_end := p_starts_at + make_interval(mins => q.minutes);
  v_held := v_end + make_interval(mins => b.buffer_minutes);

  -- Serialise bookings per business so two requests can't both pass the checks.
  perform pg_advisory_xact_lock(hashtext(b.id::text));
  st := public.slot_is_free(b.id, p_starts_at, v_end, v_held);
  if st is null then raise exception 'slot_taken' using errcode = 'P0001'; end if;

  begin
    insert into public.bookings (business_id, service_id, staff_id, starts_at, ends_at, held_until, client_name, client_phone,
                                 note, status, source, options, total, deposit)
    values (b.id, p_service, st, p_starts_at, v_end, v_held, trim(p_name), v_phone, nullif(trim(p_note), ''),
            (case when b.auto_confirm then 'confirmed' else 'pending' end)::public.booking_status, 'online', q.options, q.price, b.deposit_amount)
    returning * into r;
  exception
    when exclusion_violation then raise exception 'slot_taken' using errcode = 'P0001';
    when unique_violation then  -- booking code clash (very rare): one retry with a new code
      insert into public.bookings (business_id, service_id, staff_id, starts_at, ends_at, held_until, client_name, client_phone,
                                   note, status, source, options, total, deposit, code)
      values (b.id, p_service, st, p_starts_at, v_end, v_held, trim(p_name), v_phone, nullif(trim(p_note), ''),
              (case when b.auto_confirm then 'confirmed' else 'pending' end)::public.booking_status, 'online', q.options, q.price, b.deposit_amount,
              public.gen_booking_code())
      returning * into r;
  end;

  insert into public.manage_tokens (token_hash, booking_id, role, expires_at) values
    (public.hash_token(ct), r.id, 'client', r.ends_at + interval '1 day'),
    (public.hash_token(ot), r.id, 'owner',  r.ends_at + interval '1 day');
  insert into public.booking_events (booking_id, kind, actor, detail)
  values (r.id, 'created', 'client', jsonb_build_object('status', r.status));
  perform public.queue_calendar(r.id, ot);

  return query select r.code, r.status, r.starts_at, r.ends_at, r.total, ct, ot;
end $$;

-- What a manage link may do. Raises if the token is unknown, revoked or expired.
create or replace function public.manage_lookup(p_token text)
returns table (booking_id uuid, role text)
language plpgsql stable security definer set search_path = public as $$
begin
  return query
  select t.booking_id, t.role from public.manage_tokens t
   where t.token_hash = public.hash_token(p_token) and t.revoked_at is null and t.expires_at > now();
  if not found then raise exception 'link_invalid' using errcode = 'P0002'; end if;
end $$;

create or replace function public.manage_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t record; v jsonb;
begin
  select * into t from public.manage_lookup(p_token);
  select public.get_ticket(k.code) || jsonb_build_object(
           'role', t.role, 'clientPhone', case when t.role = 'owner' then k.client_phone end,
           'can', jsonb_build_object(
             'cancel',     k.status in ('pending', 'confirmed') and k.starts_at > now(),
             'reschedule', k.status in ('pending', 'confirmed') and k.starts_at > now(),
             'confirm',    t.role = 'owner' and k.status = 'pending',
             'decline',    t.role = 'owner' and k.status = 'pending'))
    into v from public.bookings k where k.id = t.booking_id;
  return v;
end $$;

-- cancel | confirm | decline
create or replace function public.manage_act(p_token text, p_action text) returns public.booking_status
language plpgsql security definer set search_path = public as $$
declare t record; k public.bookings; v_next public.booking_status;
begin
  select * into t from public.manage_lookup(p_token);
  select * into k from public.bookings where id = t.booking_id for update;
  if p_action = 'cancel' and k.status in ('pending', 'confirmed') and k.starts_at > now() then v_next := 'cancelled';
  elsif p_action = 'confirm' and t.role = 'owner' and k.status = 'pending' then v_next := 'confirmed';
  elsif p_action = 'decline' and t.role = 'owner' and k.status = 'pending' then v_next := 'cancelled';
  else raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  update public.bookings set status = v_next where id = k.id;
  insert into public.booking_events (booking_id, kind, actor)
  values (k.id, case p_action when 'cancel' then 'cancelled' when 'confirm' then 'confirmed' else 'declined' end, t.role);
  perform public.queue_calendar(k.id);
  return v_next;
end $$;

-- Move a booking to a new time; same row, same code, same links.
create or replace function public.manage_reschedule(p_token text, p_starts_at timestamptz) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare t record; k public.bookings; b public.businesses; mins int; v_end timestamptz; v_held timestamptz; st uuid;
begin
  select * into t from public.manage_lookup(p_token);
  select * into k from public.bookings where id = t.booking_id for update;
  if k.status not in ('pending', 'confirmed') or k.starts_at <= now() then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select * into b from public.businesses where id = k.business_id;
  if t.role = 'client' and p_starts_at < now() + make_interval(mins => b.min_notice_minutes) then raise exception 'too_soon' using errcode = '22023'; end if;
  if p_starts_at > now() + make_interval(days => b.max_days_ahead) then raise exception 'too_far_ahead' using errcode = '22023'; end if;
  mins := extract(epoch from k.ends_at - k.starts_at)::int / 60;
  v_end := p_starts_at + make_interval(mins => mins);
  v_held := v_end + make_interval(mins => b.buffer_minutes);
  perform pg_advisory_xact_lock(hashtext(b.id::text));
  st := public.slot_is_free(b.id, p_starts_at, v_end, v_held, k.id);
  if st is null then raise exception 'slot_taken' using errcode = 'P0001'; end if;
  update public.bookings set starts_at = p_starts_at, ends_at = v_end, held_until = v_held, staff_id = st, reminded_at = null
   where id = k.id;
  update public.manage_tokens set expires_at = v_end + interval '1 day' where booking_id = k.id and revoked_at is null;
  insert into public.booking_events (booking_id, kind, actor, detail)
  values (k.id, 'rescheduled', t.role, jsonb_build_object('from', k.starts_at, 'to', p_starts_at));
  perform public.queue_calendar(k.id);
  return p_starts_at;
end $$;

create or replace function public.join_waitlist(p_slug text, p_day date, p_service uuid, p_name text, p_phone text)
returns void language plpgsql security definer set search_path = public as $$
declare b public.businesses; v_phone text := public.normalize_phone(p_phone);
begin
  select * into b from public.businesses where slug = lower(trim(p_slug)) and is_live;
  if not found then raise exception 'business_not_found' using errcode = 'P0002'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'name_required' using errcode = '22023'; end if;
  if v_phone is null then raise exception 'phone_invalid' using errcode = '22023'; end if;
  if p_day < (now() at time zone b.timezone)::date then raise exception 'time_in_past' using errcode = '22023'; end if;
  insert into public.waitlist (business_id, day, service_id, client_name, client_phone)
  values (b.id, p_day, p_service, trim(p_name), v_phone)
  on conflict (business_id, day, client_phone) do nothing;
end $$;

-- Worker: claim due jobs (skips jobs another worker holds), then report back.
create or replace function public.outbox_claim(p_limit int default 20) returns setof public.outbox
language sql security definer set search_path = public as $$
  update public.outbox o set status = 'sending', attempts = o.attempts + 1,
         next_attempt_at = now() + interval '5 minutes'   -- if the worker dies, the job comes back
   where o.id in (select id from public.outbox
                   where status in ('queued', 'sending') and next_attempt_at <= now()
                   order by next_attempt_at limit p_limit for update skip locked)
  returning o.*
$$;

create or replace function public.outbox_done(p_id bigint, p_ok boolean, p_error text default null)
returns void language plpgsql security definer set search_path = public as $$
declare o public.outbox; backoff interval[] := array['1 minute', '5 minutes', '30 minutes', '2 hours', '12 hours']::interval[];
begin
  select * into o from public.outbox where id = p_id for update;
  if p_ok then
    update public.outbox set status = 'done', done_at = now(), last_error = null where id = p_id;
  elsif o.attempts >= 8 then
    update public.outbox set status = 'failed', last_error = left(p_error, 500) where id = p_id;
    insert into public.outbox (business_id, booking_id, kind, payload, dedupe_key)
    values (o.business_id, o.booking_id, 'operator_alert', jsonb_build_object('failedJob', o.id, 'error', left(p_error, 500)), 'alert:' || o.id)
    on conflict (dedupe_key) do nothing;
  else
    update public.outbox set status = 'queued', last_error = left(p_error, 500),
           next_attempt_at = now() + backoff[least(o.attempts, array_length(backoff, 1))]
     where id = p_id;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 10. Operator: apply a tenant file in one transaction
-- ---------------------------------------------------------------------------
create or replace function public.apply_tenant(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  bid uuid;
  sid uuid;
  gid uuid;
  s jsonb; g jsonb; o jsonb; h jsonb; i jsonb;
  n int := 0; m int;
begin
  insert into public.businesses as x (slug, name, trade, area, tagline, owner_name, whatsapp, currency, deposit_amount, deposit_note,
    policies, theme, copy, auto_confirm, timezone, buffer_minutes, min_notice_minutes, max_days_ahead, slot_step_minutes, slot_times,
    calendar_id, is_live)
  values (p->>'slug', p->>'name', coalesce(p->>'trade', 'other'), p->>'area', p->>'tagline', p->>'ownerName',
    public.normalize_phone(p->>'whatsapp'), coalesce(p->>'currency', 'GHS'), coalesce((p->>'deposit')::numeric, 0), p->>'depositNote',
    coalesce(p->'policies', '[]'), coalesce(p->'theme', '{}'), coalesce(p->'copy', '{}'), coalesce((p->>'autoConfirm')::boolean, true),
    coalesce(p->>'timezone', 'Africa/Accra'), coalesce((p->'rules'->>'bufferMinutes')::int, 0),
    coalesce((p->'rules'->>'minNoticeMinutes')::int, 120), coalesce((p->'rules'->>'maxDaysAhead')::int, 60),
    coalesce((p->'rules'->>'slotStepMinutes')::int, 30),
    (select array_agg(public.hhmm(v) order by public.hhmm(v)) from jsonb_array_elements_text(p->'rules'->'slotTimes') v),
    p->'calendar'->>'id', coalesce((p->>'live')::boolean, false))
  on conflict (slug) do update set name = excluded.name, trade = excluded.trade, area = excluded.area, tagline = excluded.tagline,
    owner_name = excluded.owner_name, whatsapp = excluded.whatsapp, currency = excluded.currency,
    deposit_amount = excluded.deposit_amount, deposit_note = excluded.deposit_note, policies = excluded.policies,
    theme = excluded.theme, copy = excluded.copy, auto_confirm = excluded.auto_confirm, timezone = excluded.timezone,
    buffer_minutes = excluded.buffer_minutes, min_notice_minutes = excluded.min_notice_minutes,
    max_days_ahead = excluded.max_days_ahead, slot_step_minutes = excluded.slot_step_minutes, slot_times = excluded.slot_times,
    calendar_id = excluded.calendar_id, is_live = excluded.is_live,
    calendar_status = case when x.calendar_id is distinct from excluded.calendar_id then 'not_connected' else x.calendar_status end
  returning id into bid;

  -- Staff: keep it simple, one row per name; a business with nobody listed gets one.
  insert into public.staff (business_id, name, sort)
  select bid, v, ord from jsonb_array_elements_text(coalesce(p->'staff', '["Owner"]')) with ordinality as t(v, ord)
  where not exists (select 1 from public.staff where business_id = bid and name = v);
  update public.staff set active = (name in (select jsonb_array_elements_text(coalesce(p->'staff', '["Owner"]')))) where business_id = bid;

  -- Services: matched by key. Removed services are switched off, not deleted (old bookings point at them).
  update public.services set active = false where business_id = bid;
  for s in select * from jsonb_array_elements(coalesce(p->'services', '[]')) loop
    n := n + 1;
    insert into public.services (business_id, key, name, category, description, minutes, price, sort, active)
    values (bid, s->>'key', s->>'name', coalesce(s->>'category', ''), s->>'description', (s->>'minutes')::int, (s->>'price')::numeric, n, true)
    on conflict (business_id, key) do update set name = excluded.name, category = excluded.category, description = excluded.description,
      minutes = excluded.minutes, price = excluded.price, sort = excluded.sort, active = true;
  end loop;

  update public.options set active = false where business_id = bid;
  n := 0;
  for g in select * from jsonb_array_elements(coalesce(p->'optionGroups', '[]')) loop
    n := n + 1;
    insert into public.option_groups (business_id, key, name, pick, required, sort)
    values (bid, g->>'key', g->>'name', g->>'pick', coalesce((g->>'required')::boolean, false), n)
    on conflict (business_id, key) do update set name = excluded.name, pick = excluded.pick, required = excluded.required, sort = excluded.sort
    returning id into gid;
    m := 0;
    for o in select * from jsonb_array_elements(coalesce(g->'options', '[]')) loop
      m := m + 1;
      insert into public.options (business_id, group_id, key, name, price, extra_minutes, note, is_default, sort, active)
      values (bid, gid, o->>'key', o->>'name', coalesce((o->>'price')::numeric, 0), coalesce((o->>'extraMinutes')::int, 0), o->>'note',
              coalesce((o->>'default')::boolean, false), m, true)
      on conflict (group_id, key) do update set name = excluded.name, price = excluded.price, extra_minutes = excluded.extra_minutes,
        note = excluded.note, is_default = excluded.is_default, sort = excluded.sort, active = true;
    end loop;
  end loop;
  delete from public.option_groups og where og.business_id = bid
    and og.key not in (select x->>'key' from jsonb_array_elements(coalesce(p->'optionGroups', '[]')) x);

  delete from public.opening_hours where business_id = bid;
  for h in select * from jsonb_array_elements(coalesce(p->'hours', '[]')) loop
    insert into public.opening_hours (business_id, weekday, opens, closes)
    values (bid, (h->>'weekday')::smallint, (h->>'opens')::time, (h->>'closes')::time);
  end loop;

  delete from public.gallery_items where business_id = bid;
  n := 0;
  for i in select * from jsonb_array_elements(coalesce(p->'gallery', '[]')) loop
    n := n + 1;
    insert into public.gallery_items (business_id, title, image, service_key, option_keys, sort)
    values (bid, i->>'title', i->>'image', i->>'service',
            coalesce((select array_agg(v) from jsonb_array_elements_text(i->'options') v), '{}'), n);
  end loop;

  -- Blocked dates in the file are the operator's list; ones added by scripts stay.
  delete from public.blocked_times where business_id = bid and reason like 'file:%';
  for i in select * from jsonb_array_elements(coalesce(p->'blocked', '[]')) loop
    insert into public.blocked_times (business_id, starts_at, ends_at, reason)
    values (bid, ((i->>'from')::timestamp at time zone coalesce(p->>'timezone', 'Africa/Accra')),
                 ((i->>'to')::timestamp at time zone coalesce(p->>'timezone', 'Africa/Accra')),
                 'file:' || coalesce(i->>'reason', ''));
  end loop;
  return bid;
end $$;

create or replace function public.hhmm(v text) returns int
language sql immutable as $$ select split_part(v, ':', 1)::int * 60 + split_part(v, ':', 2)::int $$;

-- ---------------------------------------------------------------------------
-- 11. Privileges
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.get_business_public(text) to anon, authenticated;
grant execute on function public.get_slots(text, date, date, uuid, uuid[]) to anon, authenticated;
grant execute on function public.get_ticket(text) to anon, authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
