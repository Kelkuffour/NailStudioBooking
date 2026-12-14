# Slotted database (Supabase)

The real product's data and rules. Owners sign in with email and manage their own shop; clients book on the public page without an account.

## What's in it

| Table | Holds |
|---|---|
| `businesses` | One row per shop: link (`slug`), name, trade, area, phone, brand colour, whether the booking page is live |
| `members` | Which signed-in users run which shop (`owner` or `staff`) |
| `staff`, `services`, `opening_hours` | What clients can choose from. A missing weekday means closed |
| `bookings` | Appointments, with a 6-character ticket code |

## Rules the database enforces

- **No double bookings.** An exclusion constraint stops two active bookings for the same staff member from overlapping, even if two clients press Book at the same moment.
- **Owners only see their own shop.** Row-level security is on for every table.
- **Clients never read the bookings table.** They use four functions that return only what a client may see:
  - `public_busy(slug, from, to)` gives taken times with no names or numbers.
  - `book(slug, service, start, name, phone, staff?)` checks opening hours, past times and a limit of three upcoming bookings per phone. If no staff member is chosen, it picks the free one with the fewest bookings that day.
  - `get_ticket(code)` returns what the ticket page shows.
  - `cancel_ticket(code)` lets a client cancel their own upcoming booking.
- **Self-serve sign-up.** `create_business(slug, name, …)` creates the shop, makes the caller its owner and adds Mon–Sat 9am–7pm hours to edit later. Links must be lowercase letters, numbers and dashes, and can't use reserved words like `dashboard` or `login`.
- Times are stored in UTC and checked against the shop's timezone (default `Africa/Accra`).

## Nails Voyage: switch on real bookings

Until these steps are done, the site runs as a demo: bookings stay on each visitor's phone and Rose's admin (`/admin`) shows sample data.

1. Create a free project at supabase.com (region: closest to Ghana, e.g. Europe West).
2. In **SQL Editor**, run these files in order, each pasted in full:
   - `migrations/0001_init.sql`
   - `migrations/0002_nails_voyage.sql`
   - `seed_nails_voyage.sql`: first put Rose's WhatsApp number on the `rose_whatsapp` line.
3. **Authentication → Users → Add user**: Rose's email and a password (tick "Auto confirm").
4. Make that login the owner: run the `insert into public.members …` lines at the bottom of `seed_nails_voyage.sql`, with her email.
5. **Project Settings → API**: copy the Project URL and the `anon` public key.
6. In Vercel → the nailsvoyage project → **Settings → Environment Variables**, add `SUPABASE_URL` and `SUPABASE_ANON_KEY` (Production and Preview), then redeploy.
7. On her phone, Rose opens `nailsvoyage.vercel.app/admin`, signs in once, and adds it to her home screen (Share → Add to Home Screen).

The anon key is meant to be public. The database's rules decide what it can do: visitors can only send requests, see taken times (no names or numbers) and look up their own ticket by code.

## Set up a Supabase project (general)

1. Create a project at supabase.com.
2. In the SQL editor, run `migrations/0001_init.sql`. Or use the Supabase CLI: `supabase db push`.
3. Under Authentication → Providers, keep **Email** on (magic link).
4. Put the project URL and anon key in Vercel's environment settings. Never commit keys.

Don't run `tests/00_supabase_stub.sql` on a real project. It only imitates Supabase's `auth` schema and roles for local testing.

## Run the checks locally

Needs a throwaway Postgres 15+ with `btree_gist`:

```sh
PGHOST=/tmp PGPORT=5544 PGUSER=postgres sh supabase/tests/run.sh
```

17 checks cover sign-up, link rules, owner isolation, client booking, double-booking, opening hours, tickets, cancelling, shape and add-ons on requests, time off, the waitlist and keeping bookings private.

## Still to add in the app

- Rate limiting on `book`, `get_ticket` and `cancel_ticket` (e.g. per IP in a Vercel edge function), so codes can't be guessed.
- A captcha or phone check on booking, if spam appears.
