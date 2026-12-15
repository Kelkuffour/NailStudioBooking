-- Checks for 0004_hardening.sql. Runs after 10_rules.sql on the same database (Kofi Cuts is live,
-- its "skin-fade" service costs GH₵80). Any failed check stops the script with an error.
\set ON_ERROR_STOP 1

create temp table t_day as
  select (date_trunc('week', now() at time zone 'Africa/Accra') + interval '14 days' + interval '10 hours') at time zone 'Africa/Accra' as at;
grant select on t_day to anon, authenticated;

-- 19. Booking codes use only the look-alike-free letters and digits, and don't repeat.
do $$ declare n int; d int; begin
  select count(*), count(distinct c) into n, d from (select public.gen_booking_code() c from generate_series(1, 3000)) x
   where c ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$';
  if n <> 3000 or d < 2995 then raise exception 'FAIL 19: % valid, % distinct', n, d; end if;
  raise notice 'ok 19: booking codes come from the secure source, in the right alphabet';
end $$;

-- 20. A request can't claim a total below the service price, or send choices that aren't an object.
set role anon;
do $$ declare t timestamptz := (select at from t_day); begin
  begin perform public.request_booking('kofi-cuts', 'skin-fade', t, 'Akua Nyarko', '0245550301', null, 5);
    raise exception 'FAIL 20a: a GH₵5 total was accepted';
  exception when others then if sqlerrm <> 'total_invalid' then raise; end if; end;
  begin perform public.request_booking('kofi-cuts', 'skin-fade', t, 'Akua Nyarko', '0245550301', null, 80, '[1,2]');
    raise exception 'FAIL 20b: a list was accepted as the choices';
  exception when others then if sqlerrm <> 'selection_invalid' then raise; end if; end;
  perform public.request_booking('kofi-cuts', 'skin-fade', t, 'Akua Nyarko', '0245550301', null, 80, '{"shape":1}');
  raise notice 'ok 20: totals below the price and malformed choices are refused; a fair request goes through';
end $$;
reset role;

-- 21. Flood guard: after 30 online requests in an hour, the next one is turned away.
insert into public.bookings (business_id, service_id, staff_id, starts_at, ends_at, client_name, client_phone, status, source)
  select b.id, s.id, st.id, (select at from t_day) + make_interval(days => 1, mins => 45 * g), (select at from t_day) + make_interval(days => 1, mins => 45 * g + 30),
         'Flood ' || g, '23324' || lpad(g::text, 7, '0'), 'cancelled', 'online'
  from public.businesses b
  join public.services s on s.business_id = b.id and s.key = 'skin-fade'
  join lateral (select id from public.staff where business_id = b.id limit 1) st on true,
  generate_series(1, 30) g
  where b.slug = 'kofi-cuts';
set role anon;
do $$ begin
  perform public.request_booking('kofi-cuts', 'skin-fade', (select at from t_day) + interval '3 days', 'Late Comer', '0245550399', null, 80);
  raise exception 'FAIL 21: request 31 in an hour was accepted';
exception when others then if sqlerrm <> 'busy_try_later' then raise; end if;
  raise notice 'ok 21: more than 30 online requests an hour are turned away';
end $$;
reset role;
delete from public.bookings where client_name like 'Flood %';

-- 22. The same guard on the waitlist.
insert into public.waitlist (business_id, day, service_id, client_name, client_phone)
  select b.id, ((select at from t_day) at time zone 'Africa/Accra')::date, s.id, 'Flood ' || g, '23324' || lpad(g::text, 7, '0')
  from public.businesses b join public.services s on s.business_id = b.id and s.key = 'skin-fade', generate_series(1, 30) g
  where b.slug = 'kofi-cuts';
set role anon;
do $$ begin
  perform public.join_waitlist('kofi-cuts', ((select at from t_day) at time zone 'Africa/Accra')::date, 'skin-fade', 'Late Comer', '0245550398');
  raise exception 'FAIL 22: waitlist join 31 in an hour was accepted';
exception when others then if sqlerrm <> 'busy_try_later' then raise; end if;
  raise notice 'ok 22: more than 30 waitlist joins an hour are turned away';
end $$;
reset role;
delete from public.waitlist where client_name like 'Flood %';
