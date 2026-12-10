# Booking platform database (Supabase)

One database for every business. It is the single source of truth: a booking and the jobs that follow from it (calendar writes, alerts) are saved in one transaction, and the jobs are retried until they succeed. Businesses don't sign in; the operator configures each one from `tenants/<slug>.json`. The full design is in [`docs/PLATFORM-PLAN.md`](../docs/PLATFORM-PLAN.md).

Migrations run in order: `0001_init.sql` is the original schema, and `0002_managed.sql` turns it into the managed platform (it removes owner sign-in).

## What's in it

| Table | Holds |
|---|---|
| `businesses` | One row per business: link (`slug`), name, tagline, WhatsApp, deposit, policies, theme, copy, booking rules (buffer, notice, days ahead, slot times), calendar connection |
| `staff`, `services`, `opening_hours` | Who works, what can be booked, and when. Several intervals a day are allowed |
| `option_groups`, `options` | Choices on top of a service, such as Shape (pick one) and Design (pick many), each with a price and extra minutes |
| `gallery_items` | Photos with a ready-made selection, for "Book this look" |
| `blocked_times`, `external_busy` | Days off set by the operator, and the owner's own busy times copied from their calendar |
| `bookings` | Appointments with a 6-character ticket code, a snapshot of the options, total and deposit |
| `booking_events` | Who created, confirmed, rescheduled or cancelled each booking |
| `manage_tokens` | Private manage links: only a SHA-256 hash is stored, one booking and one role each, with an expiry |
| `outbox` | Jobs to run after a booking changes, with retries and a key that stops duplicates |
| `waitlist`, `rate_limits` | Waitlist requests; per-key request counts for spam limits |

## Rules the database enforces

- **No double bookings,** including the clean-up buffer. Bookings for one business are serialised, and an exclusion constraint is the final guard. Six simultaneous requests for one slot give exactly one booking.
- **Prices and lengths come from the server.** `quote()` checks the options (one shape, required groups, options of this business only) and works out the total.
- **Anonymous visitors read nothing directly.** They can call only:
  - `get_business_public(slug)`: everything the booking page shows, nothing private.
  - `get_slots(slug, from, to, service, options)`: free start times, after opening hours, buffers, days off, the owner's calendar, minimum notice and the booking window.
  - `get_ticket(code)`: what the ticket page shows, without the phone number.
- **Everything else is for the server only** (Edge Functions with the service role): `book`, `manage_view`, `manage_act` (cancel, confirm, decline), `manage_reschedule`, `join_waitlist`, `outbox_claim` and `outbox_done`, `hit_rate_limit`, `apply_tenant`.
- `book` also limits each phone to three upcoming bookings, and returns two private links: one for the client and one for the owner's calendar event.
- Times are stored in UTC and checked in the business's time zone (default `Africa/Accra`).

## Configure a business

```sh
npm run tenant:check haizel-luxe-studio     # validates the file, no database needed
DATABASE_URL='postgresql://…' npm run tenant:apply haizel-luxe-studio
```

Applying again updates in place. A service removed from the file is switched off, not deleted, so old bookings keep their history.

## Set up a Supabase project

1. Create a project at supabase.com (region: London is closest to Accra).
2. Run the migrations in order with the Supabase CLI (`supabase db push`) or in the SQL editor.
3. Apply each business with `npm run tenant:apply <slug>`.
4. Keep the service role key and the database URL out of the repo: they go in the Edge Functions' secrets and your local environment.

Don't run `tests/00_supabase_stub.sql` on a real project. It only imitates Supabase's roles for local testing.

## Run the checks locally

Needs a throwaway Postgres 15+ with `btree_gist` and `pgcrypto`:

```sh
PGHOST=/tmp PGPORT=5544 PGUSER=postgres npm run test:db
```

It runs 0001's 13 checks, upgrades that same database with 0002, then runs 0002's 16 checks.
