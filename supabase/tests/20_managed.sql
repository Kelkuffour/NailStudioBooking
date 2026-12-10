-- Checks for 0002_managed.sql. Runs after 0001's checks, on the same database.
\set ON_ERROR_STOP 1
\set tenant `cat ../tenants/haizel-luxe-studio.json`

-- A Tuesday at least three days away, as a local date in Accra (Haizel opens Tue–Sat).
create temp table t_day as
  select d::date as day from generate_series((now() at time zone 'Africa/Accra')::date + 3,
                                              (now() at time zone 'Africa/Accra')::date + 10, interval '1 day') d
  where extract(dow from d) = 2 limit 1;
create or replace function pg_temp.at(hhmm text) returns timestamptz language sql as
  $$ select ((select day from t_day) + hhmm::time) at time zone 'Africa/Accra' $$;
create or replace function pg_temp.svc(k text) returns uuid language sql as
  $$ select s.id from services s join businesses b on b.id = s.business_id where b.slug = 'haizel-luxe-studio' and s.key = k $$;
create or replace function pg_temp.opt(g text, k text) returns uuid language sql as
  $$ select o.id from options o join option_groups og on og.id = o.group_id join businesses b on b.id = o.business_id
      where b.slug = 'haizel-luxe-studio' and og.key = g and o.key = k $$;
create or replace function pg_temp.slots(k text, opts uuid[]) returns text[] language sql as
  $$ select coalesce(array_agg(to_char(starts_at at time zone 'Africa/Accra', 'HH24:MI') order by starts_at), '{}')
       from get_slots('haizel-luxe-studio', (select day from t_day), (select day from t_day), pg_temp.svc(k), opts) $$;
create or replace function pg_temp.fails(q text) returns text language plpgsql as $$
begin execute q; return null; exception when others then return sqlerrm; end $$;

-- 1 ------------------------------------------------------------------------
select set_config('t.first', apply_tenant(:'tenant'::jsonb)::text, false);
do $$ declare b businesses; begin
  select * into b from businesses where slug = 'haizel-luxe-studio';
  assert b.is_live and b.deposit_amount = 50 and not b.auto_confirm and b.owner_name = 'Haizel', 'business fields';
  assert (select count(*) from services where business_id = b.id and active) = 11, 'services';
  assert (select count(*) from option_groups where business_id = b.id) = 2, 'option groups';
  assert (select count(*) from options where business_id = b.id and active) = 17, 'options';
  assert (select count(*) from opening_hours where business_id = b.id) = 5, 'hours';
  assert (select count(*) from gallery_items where business_id = b.id) = 6, 'gallery';
  assert cardinality(b.slot_times) = 15 and b.slot_times[1] = 540, 'slot times';
  raise notice 'ok 1: the tenant file creates the whole business';
end $$;

-- 2 ------------------------------------------------------------------------
select set_config('t.second', apply_tenant(:'tenant'::jsonb)::text, false);
do $$ begin
  assert current_setting('t.first') = current_setting('t.second'), 'same business';
  assert (select count(*) from services s join businesses b on b.id = s.business_id where b.slug = 'haizel-luxe-studio') = 11, 'no duplicate services';
  assert (select count(*) from options o join businesses b on b.id = o.business_id where b.slug = 'haizel-luxe-studio') = 17, 'no duplicate options';
  raise notice 'ok 2: applying the file again changes nothing';
end $$;

-- 3 ------------------------------------------------------------------------
do $$ declare p jsonb := get_business_public('haizel-luxe-studio'); begin
  assert jsonb_array_length(p->'services') = 11, 'public services';
  assert p->'optionGroups'->0->>'key' = 'shape' and jsonb_array_length(p->'optionGroups'->1->'options') = 12, 'public options';
  assert jsonb_array_length(p->'policies') = 7 and p->>'tagline' = 'Luxury nails in Accra', 'public copy';
  assert p::text not like '%calendar%' and p::text not like '%ics_token%', 'no private settings';
  assert get_business_public('nobody-here') is null, 'unknown slug';
  raise notice 'ok 3: the public profile has the catalogue and nothing private';
end $$;

-- 4 ------------------------------------------------------------------------
do $$ declare q record; bid uuid := (select id from businesses where slug = 'haizel-luxe-studio'); begin
  select * into q from quote(bid, pg_temp.svc('app-medium'), array[pg_temp.opt('shape','almond'), pg_temp.opt('design','french-tips')]);
  assert q.price = 165 and q.minutes = 105, 'medium + almond + French = 165';
  assert jsonb_array_length(q.options) = 2 and q.options->0->>'name' = 'Almond', 'option snapshot';
  assert pg_temp.fails(format('select quote(%L, %L, %L)', bid, pg_temp.svc('app-short'), '{}'::uuid[])) = 'option_required', 'shape required';
  assert pg_temp.fails(format('select quote(%L, %L, %L)', bid, pg_temp.svc('app-short'),
         array[pg_temp.opt('shape','round'), pg_temp.opt('shape','square')])) = 'options_invalid', 'one shape only';
  raise notice 'ok 4: prices and lengths are worked out on the server';
end $$;

-- 5 ------------------------------------------------------------------------
do $$ declare sq uuid[] := array[pg_temp.opt('shape','square')]; s text[]; begin
  s := pg_temp.slots('app-short', sq);
  assert s[1] = '09:00' and '17:30' = any (s) and not ('18:00' = any (s)), format('short (90 min) slots: %s', s);
  s := pg_temp.slots('app-2xl', sq);
  assert '16:30' = any (s) and not ('17:00' = any (s)), format('2XL (150 min) must end by 19:00: %s', s);
  raise notice 'ok 5: slots respect opening hours and appointment length';
end $$;

-- 6 ------------------------------------------------------------------------
create temp table t_book as
  select * from book('haizel-luxe-studio', pg_temp.svc('app-medium'),
                     array[pg_temp.opt('shape','almond'), pg_temp.opt('design','french-tips')],
                     pg_temp.at('09:00'), 'Ama Mensah', '024 555 1234');
do $$ declare r record; k bookings; begin
  select * into r from t_book;
  select * into k from bookings where code = r.code;
  assert r.status = 'pending' and r.total = 165, 'pending, total 165';
  assert k.client_phone = '233245551234' and k.deposit = 50 and k.ends_at = pg_temp.at('10:45'), 'stored booking';
  assert length(r.client_token) >= 40 and r.client_token <> r.owner_token, 'two long tokens';
  assert not exists (select 1 from manage_tokens where token_hash::text like '%' || r.client_token || '%'), 'raw token not stored';
  assert (select count(*) from manage_tokens where booking_id = k.id) = 2, 'two token rows';
  assert (select payload->>'ownerToken' from outbox where booking_id = k.id and kind = 'calendar_upsert') = r.owner_token, 'calendar job queued';
  assert exists (select 1 from booking_events where booking_id = k.id and kind = 'created'), 'audit';
  raise notice 'ok 6: a booking is stored with its total, deposit, links and calendar job in one go';
end $$;

-- 7 ------------------------------------------------------------------------
do $$ declare s text[] := pg_temp.slots('app-short', array[pg_temp.opt('shape','square')]); begin
  assert not ('09:00' = any (s)) and not ('09:45' = any (s)) and not ('10:30' = any (s)) and '11:15' = any (s), format('taken times hidden: %s', s);
  assert pg_temp.fails(format('select book(%L,%L,%L,%L,%L,%L)', 'haizel-luxe-studio', pg_temp.svc('app-short'),
         array[pg_temp.opt('shape','square')], pg_temp.at('10:30'), 'Esi', '0201234567')) = 'slot_taken', 'overlap refused';
  raise notice 'ok 7: a taken time disappears and cannot be booked again';
end $$;

-- 8 ------------------------------------------------------------------------
update businesses set buffer_minutes = 15 where slug = 'haizel-luxe-studio';
do $$ declare r record; s text[]; begin
  select * into r from book('haizel-luxe-studio', pg_temp.svc('app-short'), array[pg_temp.opt('shape','square')],
                            pg_temp.at('12:00'), 'Efua Owusu', '0209876543');   -- ends 13:30, held to 13:45
  s := pg_temp.slots('so-short', array[pg_temp.opt('shape','square')]);
  assert not ('13:30' = any (s)) and '14:15' = any (s), format('buffer respected: %s', s);
  raise notice 'ok 8: the clean-up buffer keeps the next slot free';
end $$;
update businesses set buffer_minutes = 0 where slug = 'haizel-luxe-studio';

-- 9 ------------------------------------------------------------------------
do $$ declare bid uuid := (select id from businesses where slug = 'haizel-luxe-studio'); s text[]; begin
  insert into external_busy (business_id, starts_at, ends_at) values (bid, pg_temp.at('15:00'), pg_temp.at('15:30'));
  s := pg_temp.slots('so-short', array[pg_temp.opt('shape','square')]);
  assert not ('15:00' = any (s)) and '14:15' = any (s) and '15:45' = any (s), format('calendar busy time hidden: %s', s);
  insert into blocked_times (business_id, starts_at, ends_at, reason) values (bid, pg_temp.at('00:00'), pg_temp.at('23:59'), 'day off');
  assert cardinality(pg_temp.slots('so-short', array[pg_temp.opt('shape','square')])) = 0, 'blocked day';
  delete from blocked_times where reason = 'day off';
  delete from external_busy where business_id = bid;
  raise notice 'ok 9: the owner''s calendar and days off block slots';
end $$;

-- 10 -----------------------------------------------------------------------
do $$ declare r record; begin
  select * into r from t_book;
  assert pg_temp.fails(format('select manage_act(%L, %L)', r.client_token, 'confirm')) = 'not_allowed', 'client cannot confirm';
  assert manage_act(r.owner_token, 'confirm') = 'confirmed', 'owner confirms';
  assert (manage_view(r.client_token)->>'status') = 'confirmed' and (manage_view(r.client_token)->'clientPhone') = 'null'::jsonb, 'client view';
  assert (manage_view(r.owner_token)->>'clientPhone') = '233245551234', 'owner sees the phone';
  assert (select count(*) from outbox o join bookings k on k.id = o.booking_id where k.code = r.code) = 2, 'calendar updated';
  assert pg_temp.fails(format('select manage_view(%L)', 'not-a-real-token')) = 'link_invalid', 'unknown token';
  raise notice 'ok 10: owner and client links can only do their own actions';
end $$;

-- 11 -----------------------------------------------------------------------
do $$ declare r record; k bookings; begin
  select * into r from t_book;
  perform manage_reschedule(r.client_token, pg_temp.at('16:00'));
  select * into k from bookings where code = r.code;
  assert k.starts_at = pg_temp.at('16:00') and k.ends_at = pg_temp.at('17:45') and k.status = 'confirmed', 'moved, same code';
  assert '09:00' = any (pg_temp.slots('app-short', array[pg_temp.opt('shape','square')])), 'old time freed';
  assert pg_temp.fails(format('select manage_reschedule(%L, %L)', r.client_token, pg_temp.at('12:45'))) = 'slot_taken', 'cannot move onto another booking';
  assert exists (select 1 from booking_events where booking_id = k.id and kind = 'rescheduled' and actor = 'client'), 'audit';
  raise notice 'ok 11: rescheduling keeps the booking and checks the new time';
end $$;

-- 12 -----------------------------------------------------------------------
do $$ declare r record; begin
  select * into r from t_book;
  assert manage_act(r.client_token, 'cancel') = 'cancelled', 'client cancels';
  assert pg_temp.fails(format('select manage_act(%L, %L)', r.client_token, 'cancel')) = 'not_allowed', 'only once';
  assert exists (select 1 from outbox o join bookings k on k.id = o.booking_id where k.code = r.code and o.kind = 'calendar_delete'), 'event removed';
  update manage_tokens set revoked_at = now() where booking_id = (select id from bookings where code = r.code) and role = 'owner';
  assert pg_temp.fails(format('select manage_view(%L)', r.owner_token)) = 'link_invalid', 'revoked link';
  raise notice 'ok 12: cancelling frees the time and removes the calendar event';
end $$;

-- 13 -----------------------------------------------------------------------
do $$ declare j outbox; i int; begin
  update outbox set status = 'done';
  insert into outbox (business_id, kind, dedupe_key) select id, 'calendar_upsert', 'test-job' from businesses where slug = 'haizel-luxe-studio';
  select * into j from outbox_claim(10);
  assert j.dedupe_key = 'test-job' and j.attempts = 1 and (select count(*) from outbox_claim(10)) = 0, 'claimed once';
  perform outbox_done(j.id, false, 'Google said 503');
  select * into j from outbox where id = j.id;
  assert j.status = 'queued' and j.next_attempt_at > now() and j.last_error = 'Google said 503', 'retried later';
  for i in 1..7 loop
    update outbox set next_attempt_at = now() where id = j.id;
    perform outbox_claim(10);
    perform outbox_done(j.id, false, 'still down');
  end loop;
  assert (select status from outbox where id = j.id) = 'failed', 'gives up after 8 tries';
  assert exists (select 1 from outbox where kind = 'operator_alert' and dedupe_key = 'alert:' || j.id), 'operator alerted';
  insert into outbox (business_id, kind, dedupe_key) select id, 'calendar_upsert', 'test-job' from businesses where slug = 'haizel-luxe-studio'
    on conflict (dedupe_key) do nothing;
  assert (select count(*) from outbox where dedupe_key = 'test-job') = 1, 'no duplicates';
  raise notice 'ok 13: failed calendar writes are retried, then flagged to the operator';
end $$;

-- 14 -----------------------------------------------------------------------
do $$ begin
  assert hit_rate_limit('ip:1', '1 minute', 2) and hit_rate_limit('ip:1', '1 minute', 2) and not hit_rate_limit('ip:1', '1 minute', 2), 'limit';
  assert hit_rate_limit('ip:2', '1 minute', 2), 'per key';
  perform book('haizel-luxe-studio', pg_temp.svc('so-toes'), array[pg_temp.opt('shape','square')], pg_temp.at('09:00') + interval '1 day', 'Kofi', '0241112222');
  perform book('haizel-luxe-studio', pg_temp.svc('so-toes'), array[pg_temp.opt('shape','square')], pg_temp.at('10:30') + interval '1 day', 'Kofi', '0241112222');
  perform book('haizel-luxe-studio', pg_temp.svc('so-toes'), array[pg_temp.opt('shape','square')], pg_temp.at('12:00') + interval '1 day', 'Kofi', '0241112222');
  assert pg_temp.fails(format('select book(%L,%L,%L,%L,%L,%L)', 'haizel-luxe-studio', pg_temp.svc('so-toes'),
         array[pg_temp.opt('shape','square')], pg_temp.at('14:15') + interval '1 day', 'Kofi', '233241112222')) = 'too_many_bookings', 'three per phone';
  assert pg_temp.fails(format('select book(%L,%L,%L,%L,%L,%L)', 'haizel-luxe-studio', pg_temp.svc('so-toes'),
         array[pg_temp.opt('shape','square')], now() + interval '30 minutes', 'Yaw', '0241113333')) = 'too_soon', 'minimum notice';
  raise notice 'ok 14: rate limits, three upcoming bookings per phone, minimum notice';
end $$;

-- 15 -----------------------------------------------------------------------
select apply_tenant('{"slug":"other-studio","name":"Other Studio","live":true,"services":[{"key":"cut","name":"Cut","minutes":30,"price":40}],
                      "hours":[{"weekday":2,"opens":"09:00","closes":"17:00"}]}'::jsonb);
do $$ declare bid uuid := (select id from businesses where slug = 'other-studio'); begin
  assert pg_temp.fails(format('select quote(%L, %L, %L)', bid, (select id from services where business_id = bid),
         array[pg_temp.opt('design','chrome')])) = 'options_invalid', 'another business''s option';
  assert pg_temp.fails(format('select quote(%L, %L, %L)', bid, pg_temp.svc('app-short'), '{}'::uuid[])) = 'service_not_found', 'another business''s service';
  assert (select count(*) from get_slots('other-studio', (select day from t_day), (select day from t_day), (select id from services where business_id = bid))) = 16,
         'its own slots (30 min steps, 9:00–16:30)';
  update businesses set is_live = false where id = bid;
  assert get_business_public('other-studio') is null, 'not live';
  raise notice 'ok 15: businesses are kept apart, and an unpublished one is hidden';
end $$;

-- 16 -----------------------------------------------------------------------
select set_config('t.code', code, false) from t_book;
set role anon;
do $$ begin
  assert get_business_public('haizel-luxe-studio') is not null, 'anon reads the profile';
  assert get_ticket(current_setting('t.code'))->>'clientName' = 'Ama Mensah' and get_ticket(current_setting('t.code'))::text not like '%2332455%', 'anon reads a ticket, without the phone';
  assert pg_temp.fails('select 1 from bookings limit 1') like 'permission denied%', 'no bookings table';
  assert pg_temp.fails('select 1 from businesses limit 1') like 'permission denied%', 'no businesses table';
  assert pg_temp.fails('select 1 from manage_tokens limit 1') like 'permission denied%', 'no tokens table';
  assert pg_temp.fails($q$select book('haizel-luxe-studio', null, null, now(), 'x', 'y')$q$) like 'permission denied%', 'no direct booking';
  assert pg_temp.fails($q$select manage_act('x', 'cancel')$q$) like 'permission denied%', 'no direct manage';
  assert pg_temp.fails($q$select apply_tenant('{}')$q$) like 'permission denied%', 'no tenant changes';
  raise notice 'ok 16: anonymous visitors can only read the profile, slots and tickets';
end $$;
reset role;

\echo 'All managed-platform checks passed.'
