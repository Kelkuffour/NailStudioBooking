-- Least privilege and database advisor fixes from the production readiness audit.
-- Runs after 0004_hardening.sql. Safe to run again. Changes no data.
--
-- 1. Visitors can no longer call book() directly. It is the inner step of request_booking(),
--    which adds the time-off check, the price check and the 30-an-hour flood guard. Called
--    directly (it was open to anyone through /rest/v1/rpc/book), it skipped all three.
--    request_booking() still works: it runs as the database owner, who keeps the right to call book().
-- 2. The leftover sign-up helpers from the original multi-shop product (create_business,
--    slug_available) are closed. This site has one business and sign-ups are off.
-- 3. touch_updated_at() gets a fixed search_path (Supabase advisor: function_search_path_mutable).
-- 4. Indexes for the three foreign keys the advisor found without one.
-- 5. The members policies read auth.uid() once per query instead of once per row (auth_rls_initplan).

-- 1, 2 ----------------------------------------------------------------------
revoke execute on function public.book(text, uuid, timestamptz, text, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.create_business(text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.slug_available(text) from public, anon, authenticated;

-- 3 -------------------------------------------------------------------------
alter function public.touch_updated_at() set search_path = public;

-- 4 -------------------------------------------------------------------------
create index if not exists bookings_business_service_idx on public.bookings (business_id, service_id);
create index if not exists bookings_business_staff_idx on public.bookings (business_id, staff_id);
create index if not exists waitlist_business_service_idx on public.waitlist (business_id, service_id);

-- 5 -------------------------------------------------------------------------
drop policy if exists members_read on public.members;
create policy members_read on public.members for select
  using (user_id = (select auth.uid()) or public.is_member(business_id));
drop policy if exists members_remove on public.members;
create policy members_remove on public.members for delete
  using (public.is_owner(business_id) and user_id <> (select auth.uid()));
