-- Checks for the database rules. Run on a throwaway database after
-- 00_supabase_stub.sql and the migrations (see supabase/README.md).
-- Any failed check stops the script with an error.
\set ON_ERROR_STOP 1

-- Two owners (Kofi and Ama) and a test day: next Monday, 10:00 in Accra (UTC+0).
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'kofi@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'ama@example.com');
create temp table t_day as
  select (date_trunc('week', now() at time zone 'Africa/Accra') + interval '7 days' + interval '10 hours') at time zone 'Africa/Accra' as at;
grant select on t_day to anon, authenticated;
-- These checks exercise the booking engine's inner functions (book, create_business) directly.
-- Since 0005_least_privilege.sql visitors can't call them, so the checks open them for this file
-- only, and at the end close again whatever they opened; 30_least_privilege.sql checks they stay closed.
select has_function_privilege('anon', 'public.book(text, uuid, timestamptz, text, text, uuid, text)', 'execute') as had_book,
       has_function_privilege('authenticated', 'public.create_business(text, text, text, text, text)', 'execute') as had_create \gset
grant execute on function public.book(text, uuid, timestamptz, text, text, uuid, text) to anon, authenticated;
grant execute on function public.create_business(text, text, text, text, text) to authenticated;

-- 1. Signed-out visitors cannot create a business.
set role anon;
do $$ begin
  perform public.create_business('kofi-cuts', 'Kofi Cuts');
  raise exception 'FAIL 1: anon created a business';
exception when insufficient_privilege then raise notice 'ok 1: anon cannot create a business';
end $$;
reset role;

-- 2. Self-serve sign-up: each owner creates their own business.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.create_business('kofi-cuts', 'Kofi Cuts', 'barber', 'Osu', '0241234567') \gset kofi_
insert into public.staff (business_id, name, sort)
  select id, n, s from public.businesses, (values ('Kofi', 1), ('Yaw', 2)) v(n, s) where slug = 'kofi-cuts';
insert into public.services (business_id, name, minutes, price_ghs)
  select id, 'Skin fade', 45, 80 from public.businesses where slug = 'kofi-cuts';
update public.businesses set is_live = true where slug = 'kofi-cuts';
do $$ begin
  if (select count(*) from public.opening_hours) <> 6 then raise exception 'FAIL 2: default hours missing'; end if;
  raise notice 'ok 2: owner created a business with staff, a service and default hours';
end $$;

-- 3. Reserved and badly formed shop links are refused.
do $$ begin
  begin perform public.create_business('dashboard', 'X'); raise exception 'FAIL 3a';
  exception when check_violation then null; end;
  begin perform public.create_business('Bad Slug!', 'X'); raise exception 'FAIL 3b';
  exception when check_violation then null; end;
  begin perform public.create_business('kofi-cuts', 'Copy'); raise exception 'FAIL 3c';
  exception when unique_violation then null; end;
  raise notice 'ok 3: reserved, malformed and taken links are refused';
end $$;

-- Ama signs up separately.
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select public.create_business('ama-braids', 'Ama Braids', 'braids') \gset

-- 4. Owners cannot see or change another business's data.
do $$ begin
  if exists (select 1 from public.members where business_id = (select id from public.businesses where slug = 'kofi-cuts')) then
    raise exception 'FAIL 4a: Ama sees Kofi''s team';
  end if;
  update public.businesses set name = 'Hacked' where slug = 'kofi-cuts';
  if (select name from public.businesses where slug = 'kofi-cuts') <> 'Kofi Cuts' then raise exception 'FAIL 4b'; end if;
  begin
    insert into public.services (business_id, name, minutes) select id, 'Fake', 30 from public.businesses where slug = 'kofi-cuts';
    raise exception 'FAIL 4c: Ama added a service to Kofi''s shop';
  exception when insufficient_privilege then null; end;
  raise notice 'ok 4: owners are isolated from each other';
end $$;
reset role;

-- 5. A client books online with no account; the shop's phone format is normalised.
set role anon;
reset request.jwt.claim.sub;
do $$ declare r record; begin
  select * into r from public.book('kofi-cuts', (select id from public.services limit 1),
                                   (select at from t_day), 'Esi Mensah', '024 555 0101');
  if r.code !~ '^[A-Z2-9]{6}$' or r.status <> 'confirmed' then raise exception 'FAIL 5: %', r; end if;
  raise notice 'ok 5: client booked, ticket %', r.code;
end $$;

-- 6. Clients cannot read the bookings table or other shops' private data.
do $$ begin
  begin perform 1 from public.bookings; raise exception 'FAIL 6a: anon read bookings';
  exception when insufficient_privilege then null; end;
  if exists (select 1 from public.businesses where slug = 'ama-braids') then
    raise exception 'FAIL 6b: a shop that is not live is visible';
  end if;
  begin perform 1 from public.members; raise exception 'FAIL 6c: anon read members';
  exception when insufficient_privilege then null; end;
  raise notice 'ok 6: clients cannot see bookings, members or hidden shops';
end $$;

-- 7. Busy times reveal no client details; tickets show only what a ticket needs.
do $$ declare n int; begin
  select count(*) into n from public.public_busy('kofi-cuts', (select at from t_day) - interval '1 day', (select at from t_day) + interval '1 day');
  if n <> 1 then raise exception 'FAIL 7: % busy rows', n; end if;
  raise notice 'ok 7: busy times show one slot without client details';
end $$;

-- 8. Double booking: the same time goes to the second staff member, then is refused.
do $$ declare r record; begin
  select * into r from public.book('kofi-cuts', (select id from public.services limit 1),
                                   (select at from t_day) + interval '15 minutes', 'Kwame', '0205550102');
  begin
    perform public.book('kofi-cuts', (select id from public.services limit 1),
                        (select at from t_day), 'Abena', '0275550103');
    raise exception 'FAIL 8: third overlapping booking accepted';
  exception when others then
    if sqlerrm <> 'slot_taken' then raise; end if;
  end;
  raise notice 'ok 8: overlapping booking goes to the free barber, then is refused when both are busy';
end $$;

-- 9. Asking for a specific barber who is busy is refused, even if another is free later.
do $$ begin
  perform public.book('kofi-cuts', (select id from public.services limit 1), (select at from t_day) + interval '30 minutes',
                      'Akua', '0245550104', (select id from public.staff where name = 'Kofi'));
  raise exception 'FAIL 9';
exception when others then
  if sqlerrm <> 'slot_taken' then raise; end if;
  raise notice 'ok 9: a busy barber cannot be double-booked';
end $$;

-- 10. Times outside opening hours, in the past, or on a closed day are refused.
do $$ declare s uuid := (select id from public.services limit 1); t timestamptz := (select at from t_day); begin
  begin perform public.book('kofi-cuts', s, t + interval '8 hours 30 minutes', 'Late', '0245550105'); raise exception 'FAIL 10a';
  exception when others then if sqlerrm <> 'outside_opening_hours' then raise; end if; end;
  begin perform public.book('kofi-cuts', s, t - interval '1 day' , 'Sunday', '0245550106'); raise exception 'FAIL 10b';
  exception when others then if sqlerrm <> 'outside_opening_hours' then raise; end if; end;
  begin perform public.book('kofi-cuts', s, now() - interval '1 hour', 'Past', '0245550107'); raise exception 'FAIL 10c';
  exception when others then if sqlerrm <> 'time_in_past' then raise; end if; end;
  raise notice 'ok 10: closed times and past times are refused';
end $$;

-- 11. Ticket lookup and client cancel free the slot again.
reset role;
select code as esi_code from public.bookings where client_phone = '233245550101' \gset
set role anon;
select set_config('test.code', :'esi_code', false);
do $$ declare tk record; begin
  select * into tk from public.get_ticket(lower(current_setting('test.code')));
  if tk.business_name <> 'Kofi Cuts' or tk.service_name <> 'Skin fade' then raise exception 'FAIL 11a: %', tk; end if;
  perform public.cancel_ticket(current_setting('test.code'));
  perform public.book('kofi-cuts', (select id from public.services limit 1), (select at from t_day), 'Abena', '0275550103');
  begin perform public.cancel_ticket('NOPE99'); raise exception 'FAIL 11b';
  exception when others then if sqlerrm <> 'cannot_cancel' then raise; end if; end;
  raise notice 'ok 11: ticket lookup works, a cancel frees the slot for someone else';
end $$;
reset role;

-- 12. The owner sees their bookings; the other owner sees none.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  if (select count(*) from public.bookings) <> 3 then raise exception 'FAIL 12a: Kofi sees % bookings', (select count(*) from public.bookings); end if;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  if (select count(*) from public.bookings) <> 0 then raise exception 'FAIL 12b'; end if;
  raise notice 'ok 12: owners see only their own bookings';
end $$;
reset role;

-- 13. Even the database itself refuses overlap (two sessions racing past the function).
do $$ begin
  insert into public.bookings (business_id, service_id, staff_id, starts_at, ends_at, client_name, status)
  select b.business_id, b.service_id, b.staff_id, b.starts_at + interval '5 minutes', b.ends_at, 'Racer', 'confirmed'
  from public.bookings b where b.status = 'confirmed' limit 1;
  raise exception 'FAIL 13';
exception when exclusion_violation then raise notice 'ok 13: the database blocks overlapping bookings directly';
end $$;

-- 14. A booking request by service key keeps the client's shape, add-ons and total, and the ticket shows them.
update public.services set key = 'skin-fade' where name = 'Skin fade';
set role anon;
do $$ declare r record; tk record; t timestamptz := (select at from t_day) + interval '1 day 3 hours'; begin
  select * into r from public.request_booking('kofi-cuts', 'skin-fade', t, 'Akua Nyarko', '0245550120', 'Almond shape, Chrome', 205, '{"shape":3,"extras":[1]}');
  select * into tk from public.get_ticket(r.code);
  if tk.extras <> 'Almond shape, Chrome' or tk.total_ghs <> 205 or tk.service_key <> 'skin-fade' or (tk.sel->>'shape')::int <> 3 then
    raise exception 'FAIL 14: %', tk;
  end if;
  begin perform public.request_booking('kofi-cuts', 'no-such', t, 'Akua', '0245550121'); raise exception 'FAIL 14b';
  exception when others then if sqlerrm <> 'service_not_found' then raise; end if; end;
  raise notice 'ok 14: a request keeps shape, add-ons and total, and the ticket returns them';
end $$;
reset role;

-- 15. Time off hides those hours and refuses bookings in them; other owners can't add it.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.blocks (business_id, starts_at, ends_at, reason)
  select id, (select at from t_day) + interval '2 days', (select at from t_day) + interval '2 days 4 hours', 'Wedding' from public.businesses where slug = 'kofi-cuts';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  insert into public.blocks (business_id, starts_at, ends_at) select id, now() + interval '1 day', now() + interval '2 days' from public.businesses where slug = 'kofi-cuts';
  raise exception 'FAIL 15a: Ama blocked Kofi''s time';
exception when insufficient_privilege then null;
end $$;
set role anon;
do $$ declare t timestamptz := (select at from t_day) + interval '2 days 1 hour'; begin
  if not exists (select 1 from public.public_busy('kofi-cuts', t - interval '1 hour', t + interval '1 hour') where staff_id is null) then
    raise exception 'FAIL 15b: time off not in busy times';
  end if;
  begin perform public.request_booking('kofi-cuts', 'skin-fade', t, 'Yaa Badu', '0245550122'); raise exception 'FAIL 15c';
  exception when others then if sqlerrm <> 'slot_taken' then raise; end if; end;
  raise notice 'ok 15: time off shows as taken and refuses bookings; only the owner can add it';
end $$;

-- 16. Clients join the waitlist but can't read it; the owner can.
do $$ begin
  perform public.join_waitlist('kofi-cuts', (now() + interval '3 days')::date, 'skin-fade', 'Efua Darko', '0245550123');
  perform public.join_waitlist('kofi-cuts', (now() + interval '3 days')::date, 'skin-fade', 'Efua Darko', '0245550123');
  begin perform count(*) from public.waitlist; raise exception 'FAIL 16a: anon read the waitlist';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  if (select count(*) from public.waitlist) <> 1 then raise exception 'FAIL 16b'; end if;
  raise notice 'ok 16: clients join the waitlist once; only the owner reads it';
end $$;
reset role;

-- 17. Signed-out visitors can't read bookings, names or phone numbers directly.
set role anon;
do $$ begin
  begin perform client_phone from public.bookings; raise exception 'FAIL 17';
  exception when insufficient_privilege then null; end;
  raise notice 'ok 17: anon cannot read bookings';
end $$;
reset role;


-- 18. Emails to the owner: a request, a client cancel and a waitlist join each queue one; the owner declining doesn't.
reset role;
do $$ begin
  -- No settings yet: nothing is sent, and nothing fails.
  if (select count(*) from net.sent) <> 0 then raise exception 'FAIL 18a: sent without settings'; end if;
end $$;
insert into private.notify_settings (url, secret) values ('https://example.com/api/notify', 'test-secret-0123456789');
set role anon;
reset request.jwt.claim.sub;
do $$ declare t timestamptz := (select at from t_day) + interval '3 days 2 hours'; r record; begin
  select * into r from public.request_booking('kofi-cuts', 'skin-fade', t, 'Abena <b>Owusu</b>', '0245550130', 'Square shape', 95);
  perform set_config('test.code2', r.code, false);
end $$;
reset role;
do $$ declare m net.sent; begin
  select * into m from net.sent order by id desc limit 1;
  if m.body->>'kind' <> 'request' or m.body->>'service' <> 'Skin fade' or m.body->>'extras' <> 'Square shape' or (m.body->>'total')::numeric <> 95
     or m.headers->>'x-notify-secret' <> 'test-secret-0123456789' or m.url <> 'https://example.com/api/notify' then
    raise exception 'FAIL 18b: request email %', m.body;
  end if;
end $$;
set role anon;
select public.cancel_ticket(current_setting('test.code2'));
reset role;
do $$ begin
  if (select body->>'kind' from net.sent order by id desc limit 1) <> 'cancelled' then raise exception 'FAIL 18c: no cancel email'; end if;
end $$;
-- The owner declining a request sends nothing.
set role anon;
do $$ declare t timestamptz := (select at from t_day) + interval '3 days 4 hours'; r record; begin
  select * into r from public.request_booking('kofi-cuts', 'skin-fade', t, 'Kwame Asare', '0245550131');
  perform set_config('test.code3', r.code, false);
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
reset role;
create temp table t_before as select count(*) n from net.sent;
set role authenticated;
update public.bookings set status = 'cancelled' where code = current_setting('test.code3');
reset role;
do $$ begin
  if (select count(*) from net.sent) <> (select n from t_before) then raise exception 'FAIL 18d: the owner declining sent an email'; end if;
end $$;
set role anon;
reset request.jwt.claim.sub;
do $$ begin
  perform public.join_waitlist('kofi-cuts', (now() + interval '4 days')::date, 'skin-fade', 'Esi Mensah', '0245550132');
  begin perform * from private.notify_settings; raise exception 'FAIL 18f: anon read the settings';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if (select body->>'kind' from net.sent order by id desc limit 1) <> 'waitlist' then raise exception 'FAIL 18e: no waitlist email'; end if;
  raise notice 'ok 18: requests, client cancels and waitlist joins email the owner; declining doesn''t; settings stay private';
end $$;

\if :had_book
\else
revoke execute on function public.book(text, uuid, timestamptz, text, text, uuid, text) from anon, authenticated;
\endif
\if :had_create
\else
revoke execute on function public.create_business(text, text, text, text, text) from authenticated;
\endif

\echo 'All checks passed.'
