-- Nails Voyage: the business, Rose, her services and opening hours.
-- Run once in the Supabase SQL editor after migrations 0001 and 0002.
-- Before running, put Rose's WhatsApp number below (Ghana digits, e.g. 0241234567).
-- Prices and times match src/data.ts; change both together.

do $$
declare
  rose_whatsapp text := '';  -- e.g. '0241234567'
  bid uuid;
  v_phone text := regexp_replace(rose_whatsapp, '[^0-9]', '', 'g');
begin
  if v_phone ~ '^0[0-9]{9}$' then v_phone := '233' || substr(v_phone, 2); end if;

  insert into public.businesses (slug, name, trade, area, phone, brand, auto_confirm, is_live)
  values ('haizel-luxe-studio', 'Nails Voyage', 'nails', 'Bubuashie, Accra', nullif(v_phone, ''), '#612B40', false, true)
  returning id into bid;

  insert into public.staff (business_id, name, tone, sort) values (bid, 'Rose', 'rose', 0);

  insert into public.services (business_id, key, name, minutes, price_ghs, sort)
  select bid, k, n, m, p, s from (values
  ('hz-ac1', 'Acrylic, short', 90, 120, 0),
  ('hz-ac2', 'Acrylic, medium', 105, 150, 1),
  ('hz-ac3', 'Acrylic, long', 120, 180, 2),
  ('hz-ac4', 'Acrylic, extra long', 135, 200, 3),
  ('hz-bg1', 'BIAB, short', 75, 150, 4),
  ('hz-bg2', 'BIAB, medium', 90, 180, 5),
  ('hz-bg3', 'BIAB, long', 105, 200, 6),
  ('hz-gx1', 'Gel X, short', 90, 150, 7),
  ('hz-gx2', 'Gel X, medium', 105, 180, 8),
  ('hz-gx3', 'Gel X, long', 120, 200, 9),
  ('hz-pg1', 'Polygel, short', 90, 130, 10),
  ('hz-pg2', 'Polygel, medium', 105, 150, 11),
  ('hz-pg3', 'Polygel, long', 120, 180, 12),
  ('hz-so1', 'Stick-on, short', 45, 100, 13),
  ('hz-so2', 'Stick-on, medium', 60, 120, 14),
  ('hz-so3', 'Stick-on, long', 75, 150, 15),
  ('hz-so4', 'Stick-on, extra long', 90, 180, 16),
  ('hz-t1', 'Acrylic toes', 75, 100, 17),
  ('hz-t2', 'Stick-on toes', 30, 80, 18),
  ('hz-t3', 'Gel polish on toes', 30, 50, 19),
  ('hz-r1', 'Soak off', 45, 50, 20),
  ('hz-r2', 'Gel polish removal', 20, 30, 21)
  ) v(k, n, m, p, s);

  -- 0 = Sunday. Sunday and Monday are closed.
  insert into public.opening_hours (business_id, weekday, opens, closes) values
    (bid, 2, '09:00', '19:00'), (bid, 3, '09:00', '19:00'), (bid, 4, '09:00', '19:00'),
    (bid, 5, '09:00', '20:00'), (bid, 6, '08:00', '20:00');
end $$;

-- After creating Rose's login (Authentication → Users → Add user), make her the owner.
-- Replace the email and run:
--
-- insert into public.members (business_id, user_id, role)
-- select b.id, u.id, 'owner' from public.businesses b, auth.users u
-- where b.slug = 'haizel-luxe-studio' and u.email = 'rose@example.com';
