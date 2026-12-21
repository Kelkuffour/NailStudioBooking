-- Checks for 0005_least_privilege.sql. Runs after 20_hardening.sql on the same database.
-- Any failed check stops the script with an error.
\set ON_ERROR_STOP 1

-- A fresh live shop, so the earlier files' flood-guard rows don't get in the way.
insert into public.businesses (slug, name, is_live) values ('esi-nails', 'Esi Nails', true);
insert into public.staff (business_id, name) select id, 'Esi' from public.businesses where slug = 'esi-nails';
insert into public.services (business_id, name, minutes, price_ghs, key)
  select id, 'Gel', 60, 100, 'gel' from public.businesses where slug = 'esi-nails';
insert into public.opening_hours (business_id, weekday, opens, closes)
  select id, d, '09:00', '19:00' from public.businesses, generate_series(1, 6) d where slug = 'esi-nails';
create temp table t_esi as
  select (date_trunc('week', now() at time zone 'Africa/Accra') + interval '21 days' + interval '11 hours') at time zone 'Africa/Accra' as at,
         (select id from public.services where key = 'gel') as svc;
grant select on t_esi to anon, authenticated;
-- Esi is off at 14:00 that day.
insert into public.blocks (business_id, starts_at, ends_at)
  select b.id, t.at + interval '3 hours', t.at + interval '4 hours' from public.businesses b, t_esi t where b.slug = 'esi-nails';

-- 23. Visitors can't call book() directly, so they can't skip the time-off check or the flood guard.
set role anon;
do $$ declare t timestamptz := (select at from t_esi); s uuid := (select svc from t_esi); begin
  begin perform public.book('esi-nails', s, t + interval '3 hours', 'Sneaky', '0245550401');
    raise exception 'FAIL 23a: anon called book() directly';
  exception when insufficient_privilege then null; end;
  raise notice 'ok 23: visitors cannot call book() directly';
end $$;
reset role;

-- 24. The booking page's own path still works, and still refuses time off.
set role anon;
do $$ declare t timestamptz := (select at from t_esi); r record; begin
  select * into r from public.request_booking('esi-nails', 'gel', t, 'Efua Mensah', '0245550402', 'Square shape', 100, '{"shape":0}');
  if r.code is null then raise exception 'FAIL 24a: no booking code'; end if;
  begin perform public.request_booking('esi-nails', 'gel', t + interval '3 hours', 'Efua Mensah', '0245550403', null, 100);
    raise exception 'FAIL 24b: a request during time off went through';
  exception when others then if sqlerrm <> 'slot_taken' then raise; end if; end;
  raise notice 'ok 24: request_booking still books as a visitor and refuses time off';
end $$;
reset role;

-- 25. The old multi-shop sign-up helpers are closed to everyone outside the database.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  begin perform public.create_business('new-shop', 'New Shop');
    raise exception 'FAIL 25a: a signed-in user created a business';
  exception when insufficient_privilege then null; end;
  begin perform public.slug_available('new-shop');
    raise exception 'FAIL 25b: slug_available is still public';
  exception when insufficient_privilege then null; end;
  raise notice 'ok 25: create_business and slug_available are closed';
end $$;
reset role;
reset request.jwt.claim.sub;

-- 26. Advisor fixes are in place.
do $$ begin
  if not exists (select 1 from pg_proc where proname = 'touch_updated_at' and proconfig::text like '%search_path=public%') then
    raise exception 'FAIL 26a: touch_updated_at has no fixed search_path';
  end if;
  if (select count(*) from pg_indexes where indexname in
      ('bookings_business_service_idx', 'bookings_business_staff_idx', 'waitlist_business_service_idx')) <> 3 then
    raise exception 'FAIL 26b: foreign-key indexes missing';
  end if;
  raise notice 'ok 26: fixed search_path and foreign-key indexes are in place';
end $$;

\echo 'Least-privilege checks passed.'
