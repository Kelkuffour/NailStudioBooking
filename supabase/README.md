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

## Email Rose about new requests

When a client sends a request, cancels, or joins the waitlist, the database calls the site's `/api/notify`, which emails Rose through Resend (free for this volume). Do these once:

1. **Resend:** sign up at resend.com **with Rose's Gmail** (without your own domain, Resend only sends to the account's own address). Go to **API Keys → Create API key** and copy it.
2. **Vercel** → the nailsvoyage project → **Settings → Environment Variables** (Production), add:
   - `RESEND_API_KEY`: the key from step 1
   - `NOTIFY_EMAIL`: Rose's Gmail, the same address as the Resend account
3. **Supabase → SQL Editor:** run `migrations/0003_notify.sql`, then run this and copy the value it returns:
   ```sql
   insert into private.notify_settings (url, secret)
   values ('https://nailsvoyage.vercel.app/api/notify', gen_random_uuid()::text)
   returning secret;
   ```
4. **Vercel:** add `NOTIFY_SECRET` with that value, then **Deployments → ⋯ → Redeploy**.
5. Send a test booking from the booking page. If the first email lands in Spam or Promotions, mark it "Not spam" or move it to Primary so the next ones arrive as alerts.

If no email arrives:
- Supabase SQL Editor: `select status_code, content, created from net._http_response order by created desc limit 5;`
  - `401`: `NOTIFY_SECRET` in Vercel doesn't match the one in `private.notify_settings` (or Vercel wasn't redeployed).
  - `500`: `RESEND_API_KEY` or `NOTIFY_EMAIL` is missing in Vercel.
  - `502`: Resend refused it; most often `NOTIFY_EMAIL` isn't the Resend account's own address.
- Vercel → **Logs**, filtered to `/api/notify`.

To stop the emails: `delete from private.notify_settings;`. Bookings are never held up by email problems.

## Security update (do once)

**Supabase → SQL Editor:** run `migrations/0004_hardening.sql`, pasted in full. It is safe to run more than once and doesn't change or delete any booking. It:
- makes new booking codes with a secure random generator;
- refuses a request whose price is below the service's price, or whose choices aren't sent properly;
- pauses online requests and waitlist joins for a while once 30 arrive within an hour, so a script can't flood Rose's list (clients see "Lots of requests are coming in right now" and the WhatsApp option);
- counts the waitlist's per-phone limit by the day in Accra.

**Supabase → Authentication → Sign In / Providers:** turn off **Allow new users to sign up**. Rose's login already exists; without this, anyone could create an account (it can't see her bookings, but there's no reason to allow it).

## Least-privilege update (do once, after 0004)

**Supabase → SQL Editor:** run `migrations/0005_least_privilege.sql`, pasted in full. It is safe to run more than once and doesn't change or delete any booking. It:
- stops visitors calling `book()` directly. It was open through `/rest/v1/rpc/book`, and called that way it skipped the time-off check, the price check and the 30-an-hour flood limit. The booking page uses `request_booking()`, which keeps working;
- closes the old multi-shop sign-up helpers (`create_business`, `slug_available`), which this site doesn't use;
- fixes the Supabase advisor warnings: a fixed `search_path` on `touch_updated_at`, indexes for three foreign keys, and `auth.uid()` read once per query in the members rules.

**Supabase → Authentication → Attack Protection:** turn on **leaked password protection** if your plan offers it (it may need the Pro plan).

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

26 checks cover sign-up, link rules, owner isolation, client booking, double-booking, opening hours, tickets, cancelling, shape and add-ons on requests, time off, the waitlist, keeping bookings private, the emails to the owner, secure codes, price checks, the flood limits, and that visitors can only reach the booking page's own functions.

## Still to add in the app

- Rate limiting on `get_ticket` and `cancel_ticket` per visitor (e.g. per IP in a Vercel edge function). Codes are 6 characters from 31 (about 887 million), so guessing one is slow but not impossible.
- Deleting or anonymising old bookings (names and phone numbers) after a set time, e.g. a year.
- A captcha or phone check on booking, if spam appears.
