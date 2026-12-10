# Dashboardless booking platform: audit, architecture and plan

Status: **approved 10 Dec 2026, in progress.** Phase 0 and phase 1 are done (see §10). Notifications follow the WhatsApp-only model in §6, which replaced email.

> Your customers book online. Appointments appear directly on your phone. We handle the technology while you focus on your business.

---

## 1. Audit of what exists

Two lines of work live in `Kelkuffour/Slotted`:

| Branch | What it is |
|---|---|
| `main` | The original multi-business demo: marketing landing page, an older client booking page (`pages/Booking.tsx`), owner sign-in mock, owner dashboard. Three sample businesses. Deployed to GitHub Pages. |
| `client/haizel-luxe-studio` | Haizel's version: the **Figma-designed client side** (`src/client/`), the owner dashboard, Haizel-only data. Deployed to Vercel. 35 commits ahead of `main`. |

**Stack (both):** React 19, TypeScript, esbuild bundling everything into one `index.html` (`scripts/build.mjs`), Tailwind v4 for the client side, plain CSS for the dashboard. Two runtime dependencies (`react`, `react-dom`). No server. All data lives in the browser (`src/lib/store.ts` → `localStorage`) and is seeded from `src/data.ts`.

**Client side (`src/client/App.tsx`, 370 lines + `index.css`)**, the part to preserve:
- Welcome page, services with categories, an options sheet (shape: pick one, add-ons: pick many), Book a look carousel and Luxe work gallery, a calendar with time slots, review with name, phone and policies, and a ticket page with cancel. Also waitlist, "my bookings" on this phone, remembered details, Ghana phone formatting, Back and Forward history, field errors, and reduced-motion support.
- **Hardcoded to Haizel:** the services, shapes, add-ons, prices, policies, photos, "looks", copy ("Haizel confirms…", "Luxury nails in Accra") and the booking slug are constants in the file. Time slots are a fixed list (9:00, 9:45 …). These must become per-business configuration.
- Availability, double-booking checks and totals are worked out **in the browser**. They must move to the server.

**Owner dashboard (to retire)**, about 2,900 lines in total:

| File | Lines | Used by the client side? |
|---|---|---|
| `src/pages/Dashboard.tsx` | 1,052 | No |
| `src/pages/Schedule.tsx` | 254 | No |
| `src/components/FullCal.tsx` + `vendor/fullcalendar/` | 252 + vendored lib | No |
| `src/styles.css` (dashboard stylesheet) | 1,077 | No |
| `src/components/Skeleton.tsx`, `lib/load.ts`, `lib/pinch.ts`, `lib/color.ts` | ~400 | No |
| `src/lib/qr/` (QR codes for the share page) | ~1,100 | No (could move to an operator script) |
| `src/components/UI.tsx` | 239 | **Yes**: `formatPhone`, `nationalDigits` |
| `src/lib/store.ts`, `src/data.ts` | 308 | **Yes**: the client side reads and writes bookings through them |
| `src/lib/time.ts` | 107 | Dashboard only, but `slotsFor`, `waLink`, `prettyPhone` are worth keeping |

**Database (`supabase/migrations/0001_init.sql`, 354 lines, 13 SQL checks)**, written for the original self-serve SaaS:
- Tables: `businesses`, `members` (owner logins), `staff`, `services`, `opening_hours`, `bookings`.
- **Worth keeping:** the exclusion constraint that makes double bookings impossible even under simultaneous requests, the `book()` transaction (validation, opening hours in the business's time zone, phone normalisation, a cap of 3 upcoming bookings per phone, tries each staff member in turn), `public_busy()`, `get_ticket()`, `cancel_ticket()`, short ticket codes without look-alike characters, RLS on every table, and UTC storage with a per-business time zone.
- **No longer needed:** owner accounts (`members`, `create_business`, `is_member` policies, owner sign-up).
- **Missing for the new model:** option groups (shapes, add-ons), totals and price snapshots, deposits, policies, branding, buffers and blocked dates, client email, calendar connection, notifications, secure management links, waitlist, audit history.

**Hosting today:** Vercel **Hobby**, which Vercel's terms limit to personal, non-commercial use. A paid booking service is commercial, so this has to move or be upgraded.

---

## 2. What to keep, change and retire

| Keep as is | Change | Retire (safely, see §9) |
|---|---|---|
| Client-side design, components, CSS and booking steps | Read services, options, prices, hours, policies, photos and copy from the database instead of constants | Owner dashboard, schedule, FullCalendar, skeletons, dashboard CSS |
| Exclusion constraint, `book()` transaction, ticket codes, phone rules, time-zone handling | `book()` takes options, computes the total itself, applies buffers and blocked times, writes notification jobs | Owner sign-up, `members`, `create_business` |
| Tailwind + esbuild single-page build | Hash routes (`#book`) → path routes `/book/<slug>`, `/t/<code>`, `/m/<token>` | Demo seeding (`seedBookings`), "Simulate a booking", "Reset demo" |
| `formatPhone`, `nationalDigits`, `waLink`, `prettyPhone` | `store.ts` → small API client for the database; keep a local demo mode for the shareable artifact | Landing page on `main` (separate marketing decision) |

---

## 3. Proposed architecture (the simplest one that meets the requirements)

```
Customer's phone                     Cloudflare Pages (static, free, commercial use allowed)
  /book/<slug>  ───────────────▶   the existing React client side (one bundle, per-business config from the API)
  /t/<code>      ticket
  /m/<token>     manage link (cancel / reschedule / confirm)

        │ HTTPS (Supabase anon key + Cloudflare Turnstile token)
        ▼
Supabase (one project, all businesses)
  Postgres  ── the source of truth: businesses, services, bookings, outbox, tokens, audit log
            ── RLS on every table; the public can only call a few functions
  Edge Functions (Deno)
     book            validate → Turnstile → rate limit → live Google free/busy check → book() → outbox
     manage          cancel / reschedule / confirm via a hashed one-time-scoped token
     worker          drains the outbox: calendar writes (Google) and operator alerts, with retries
     ics             read-only calendar feed per business (for Apple Calendar)
  pg_cron + pg_net  every minute: call worker; every 15 min: queue reminders, refresh Google busy times
        │                              │
        ▼                              ▼
                               Google Calendar API (service account)
```

Why this shape:
- **One database is authoritative.** A booking is committed in a single transaction together with its notification jobs (the **outbox** pattern). Calendar writes happen afterwards and are retried. If Google is down, the booking still exists and the job keeps retrying, and the operator is alerted after repeated failures. Nothing is silently lost.
- **No owner logins.** The owner's inbox and calendar are the interface. The operator manages configuration with SQL, versioned config files and scripts.
- **Two external services, both with free tiers that allow commercial use:** static hosting and Supabase, plus the Google Calendar API, which is free. No queues, servers or microservices. The scheduler is `pg_cron` inside the database.
- **The client stack stays the same:** React, Tailwind, esbuild. The only new runtime dependency on the client is the Turnstile widget script. `@supabase/supabase-js` is not required: plain `fetch` to the RPC and function endpoints keeps the bundle small.

---

## 4. Database changes (migration `0002_managed.sql`)

All of these are additive or narrowing. Haizel becomes the first tenant through a config file, not hand edits.

**Businesses, extended.**
- Contact and copy: `owner_name`, `whatsapp`, `tagline`, `area`, `copy jsonb`.
- Theme: `theme jsonb` (accent colours, hero image, font choice).
- Money: `currency`, `deposit_amount`, `policies jsonb`.
- Booking rules: `buffer_minutes`, `min_notice_minutes`, `max_days_ahead`, `slot_step_minutes`, `auto_confirm`.
- Calendar: `calendar_id`, `calendar_status` (`not_connected` | `ok` | `broken`), `calendar_checked_at`.
- Apple feed: `ics_token_hash`.
- `is_live` stays.

**Catalogue.**
- `services`: add `category`, `description`, `sort`, `price` with currency, and `active`.
- `option_groups` (per business: name, `pick` = `one` | `many`, required, sort) and `options` (name, price, extra minutes). Haizel gets Shape (pick one: Almond and Stiletto at +GH₵10) and Design (pick many).
- `gallery_items`: image, title, and an optional pre-filled service with options, for "Book this look".

**Availability.**
- `opening_hours` allows several intervals per day, so lunch breaks work.
- New `blocked_times` table for holidays, days off and one-off blocks.
- New `external_busy` table holding the owner's Google busy times, refreshed every 15 minutes, so slot lists don't call Google.
- The double-booking constraint covers the appointment **plus its buffer**.

**Bookings.**
- New columns: `options jsonb` (a snapshot of names and prices at booking time), `total`, `deposit`, `calendar_event_id`, `calendar_synced_at`.
- Reschedule keeps the same row and code. A `booking_events` audit table records created, confirmed, cancelled and rescheduled, with who did it (client, owner or operator).

**Automation and security.**
- `outbox`: kind, payload, a `dedupe_key` (unique) to stop duplicates, `attempts`, `next_attempt_at`, `last_error`, status.
- `manage_tokens`: SHA-256 hash only, the booking, a role (`client` | `owner`), `expires_at` (appointment end + 1 day) and `revoked_at`. The raw token exists only in the link given to the client and in the owner's calendar event.
- `rate_limits`: key, window and count, for per-IP and per-phone throttling inside the functions.

**Removed or locked:** `members` and `create_business`. No owner sign-in means no authenticated-user policies, which is a smaller attack surface. Anonymous visitors can **only** execute `get_business_public(slug)`, `get_slots(slug, from, to, service, options)` and `get_ticket(code)`. Booking, managing and joining the waitlist go through Edge Functions (Turnstile + rate limits), which call the database with the service role. No table is readable directly by the public.

---

## 5. Calendar integration

### Google Calendar (primary)

**Recommended: a service account, which the owner shares their calendar with.**
- The platform has one Google service account (an email address such as `bookings@<project>.iam.gserviceaccount.com`).
- **Onboarding (with the operator, about 2 minutes):** the owner opens Google Calendar on the web, goes to Settings → their calendar → *Share with specific people* → adds that address → **"Make changes to events"**. The operator records the calendar ID and runs `npm run tenant:check-calendar <slug>`, which writes and deletes a test event.
- **Why this instead of "Sign in with Google" (OAuth):** reading and writing calendar events is a *sensitive* Google scope. Publishing an OAuth app with it requires Google's app verification (privacy policy, domain, review: days to weeks). Until then, an app in testing mode is capped at 100 users and **its refresh tokens expire after 7 days**, which would break every owner's calendar weekly. The service-account route needs no consent screen, no verification and no expiring tokens, and the only secret is one key stored in Supabase's secret store. OAuth can be added later as a self-serve option if the business grows.
- **Events:**
  - Created for confirmed bookings. With manual confirmation, a "Request: …" placeholder appears while the booking is pending.
  - Title: "Medium · Application – Ama K."
  - Details: options, total, deposit, phone, a WhatsApp chat link and the owner's manage link.
  - Duration includes the service plus options. Event IDs are stored, so rescheduling updates the same event and cancelling deletes it (or marks it "Cancelled", whichever the owner prefers).
- **Conflicts:**
  - Every 15 minutes a job pulls the owner's busy times (Google free/busy) for the booking window into `external_busy`, so slot lists already hide personal appointments.
  - At the moment of booking, `book` makes one live free/busy call for that exact slot. If Google doesn't answer within about 2 seconds, the booking proceeds on database data, and the calendar event notes "calendar couldn't be checked".
  - The database constraint remains the final guard against double bookings.
- **Failures:**
  - A 401, 403 or 404 from Google (sharing removed, calendar deleted) sets `calendar_status = broken`, keeps retrying the event jobs with backoff, and alerts the operator, who sends the owner the reconnection steps.
  - Bookings keep working; the WhatsApp hand-off still reaches the owner.
  - When sharing is restored, queued events are written.

### Apple Calendar (evaluated separately)

- **There's no free, supported API to write into someone's iCloud calendar.** CalDAV with app-specific passwords works but means storing an iCloud password, which isn't acceptable.
- **A subscription feed (`webcal://…/ics/<secret>`) is read-only, and iPhone refreshes it on its own schedule.** Reports range from hourly to many hours, with no push. It's fine as a "view my bookings" calendar, but **not** for immediate notification or two-way sync.
- **Recommendation for iPhone owners:**
  1. Use a Google calendar as the booking calendar and add that Google account in iOS Settings → Calendar → Accounts. Bookings then appear in Apple's own Calendar app within its fetch interval, and the owner never opens Google's app.
  2. The client's ticket page has "Add to calendar" (`.ics`) for their own phone.
  3. The subscription feed is offered as an optional extra view.

---

## 6. Notifications (WhatsApp-only, no email to businesses or clients)

Decided 10 Dec 2026: no emails to owners or clients. Email is kept only for **operator alerts** (calendar disconnected, jobs still failing after retries). That's a few emails a month on a free plan, or none if alerts go to a monitoring channel instead.

WhatsApp click-to-chat (`wa.me` links with the message filled in) is free, but **a person has to tap Send**. It is never described as an automatic notification.

| Who | How they hear | Guaranteed? |
|---|---|---|
| Owner, new booking | The **Google Calendar event**, created by the worker, holds everything: client, phone, service, options, total, deposit, the owner's manage link (Confirm, Decline, Reschedule, Cancel), a "Message the client on WhatsApp" link and a "Send reminder on WhatsApp" link | Yes. The event is written from the outbox and retried until it succeeds |
| Owner, new booking | The last booking step: **"Send to Haizel on WhatsApp"**, with code, service, date, time and total filled in | No. The client can skip it |
| Client | The ticket page (`/t/<code>`) and their private manage link (`/m/<token>`), shown after booking and kept on the phone ("my bookings") | Yes, on the device they booked on |
| Client, reminder | The owner taps "Send reminder on WhatsApp" in the calendar event | No (manual) |
| Operator | Alert email or digest when a calendar breaks or jobs fail | Yes |

- **Auto-confirm** defaults to **on** for new businesses: without email, a client would otherwise wait until the owner opens the event. Haizel's file keeps it **off**, because her process is "Haizel confirms on WhatsApp" after the deposit.
- **Optional later, still free:** web push. The owner adds the booking site to their home screen once and gets a phone notification per booking. The outbox already has a `kind` column, so this (or a paid WhatsApp API sender) is one more job type.

**Secure manage links (`/m/<token>`):**
- 32 random bytes, base64url. Only the SHA-256 hash is stored.
- Scoped to **one booking and one role.** The client token can cancel or reschedule. The owner token can also confirm or decline.
- Expires a day after the appointment, can be revoked, and lookups are rate-limited.
- Every action is logged in `booking_events`. The page states plainly what the action will do and asks for one confirmation tap.
- Tickets keep their short code (`/t/<code>`) for viewing only. Changing a booking always needs the long token.

---

## 7. Operator tooling (no admin dashboard)

- `tenants/<slug>.json`, one file per business in the repo: name, copy, theme, hours, blocked dates, services, option groups, gallery, policies, deposit, WhatsApp number, calendar ID. It's versioned and reviewable, and lives next to the photos in `public/tenants/<slug>/`.
- `npm run tenant:apply <slug>` validates the file and upserts it into the database in one transaction. A dry run shows the differences first.
- Done: `npm run tenant:check <slug>` and `npm run tenant:apply <slug>`. Planned: `tenant:check-calendar <slug>`, `tenant:block <slug> <from> <to>`.
- Day-to-day lookups ("what's booked tomorrow?") use the Supabase table editor and saved SQL snippets.
- A **daily operator digest** lists jobs still failing after retries, broken calendars, and bookings that couldn't be checked against the calendar.

---

## 8. Costs

Prices below are from vendors' current pages and recent write-ups. **Check each pricing page before committing**, since several figures come from secondary sources.

| Service | Free tier (relevant parts) | First paid step |
|---|---|---|
| Cloudflare Pages | Unlimited static requests; commercial use allowed | Not needed |
| Supabase | 500 MB database, 500k Edge Function calls/month (reported), 2 projects. **Pauses after about 1 week of low activity; no automatic backups** | Pro, about $25/month: daily backups (7 days), no pausing |
| Resend (operator alerts only) | 3,000 emails/month, 100/day | Not needed at this volume |
| Google Calendar API | Free (per-project quotas far above this scale) | n/a |
| Cloudflare Turnstile | Free | n/a |
| Domain (for email and links) | n/a | about $10–15/year |

With no emails to owners or clients, booking volume no longer drives any messaging cost.

| Stage | Example | Monthly cost |
|---|---|---|
| Pilot | 1–5 businesses | **About $1** (domain only). Supabase free with our own nightly backup (below) |
| Early paying | 5–30 businesses | **About $25**: Supabase Pro |
| Growing | 30–200 businesses | **About $25–80**: Supabase Pro, plus a larger compute size if needed |

I'd move to Supabase Pro as soon as **one paying business** is live. Automatic backups and no pausing are part of "production-ready". Until then, a free GitHub Actions job takes a nightly `pg_dump` and stores it encrypted in a private location, and a weekday booking load usually keeps the project active.

---

## 9. Limits, risks and how they're handled

| Risk | Mitigation |
|---|---|
| Supabase free project pauses; no backups | Pro once paying; until then, nightly encrypted `pg_dump` plus a documented, tested restore procedure |
| Owner misses a booking (WhatsApp hand-off skipped) | The calendar event is always written; auto-confirm on by default; web push as a later free option |
| Owner removes calendar sharing | Detected on the next write or sync; owner and operator emailed; jobs held and replayed |
| Google API outage | Bookings continue on database data; events are written later |
| Spam or fake bookings | Turnstile, per-IP and per-phone limits, max 3 upcoming bookings per phone, and server-side validation of every field |
| Manage links forwarded or leaked | Single booking and role, expiry, revocation, rate-limited lookup, actions logged |
| Simultaneous bookings for one slot | Exclusion constraint in a transaction; the second request gets "slot taken" and the page offers other times |
| Time zones | Store UTC; each business has an IANA time zone; slots are computed in that zone (Ghana has no daylight saving, but the logic handles it) |
| Personal data (Ghana Data Protection Act) | Collect only name, phone and optional email; privacy notice on the booking page; delete client details 12 months after the appointment unless the owner needs them longer; service key only on the server |
| Bundle size (1.2 MB today, photos inlined) | Move photos to static files on Cloudflare, served by width; the page loads faster on mobile data |
| Accessibility | Keep the existing standards (44px targets, focus handling, errors tied to fields, reduced motion); add the manage pages to the test suite |

---

## 10. Phased plan

Each phase ends with passing tests and a working site. The current demo stays online until phase 5.

| Phase | Work | Result |
|---|---|---|
| **0. Prepare** ✅ | New `platform` branch from Haizel's branch (or a new repo); tag `dashboard-final`; move hosting to Cloudflare Pages; path routing with SPA fallback | Same site, commercial-safe hosting, `/book/haizel-luxe-studio` works |
| **1. Database** ✅ | `0002_managed.sql` + SQL tests (run against a local Postgres here); `tenants/haizel-luxe-studio.json` + `tenant:apply` | Haizel's whole configuration in the database; double-booking, buffer, blocked-time and isolation tests pass |
| **2. Config-driven client** | Client side reads `get_business_public` and `get_slots`; constants removed; per-business theme and photos; demo mode kept for the artifact | Any business renders from its config with the same design |
| **3. Booking pipeline** | `book` and `manage` Edge Functions, Turnstile, rate limits, WhatsApp hand-off step, `/m/<token>` pages (cancel, reschedule, confirm, decline) | Book → ticket and manage link → WhatsApp hand-off, end to end |
| **4. Google Calendar** | Service account, `tenant:check-calendar`, event create/update/delete, free/busy sync, broken-calendar alerts | Bookings appear in the owner's calendar; their own busy time blocks slots |
| **5. Reliability** | Reminder links in events, operator alerts, nightly backups + a restore drill, ICS feed, privacy notice | Production-ready; switch Haizel's link to the platform |
| **6. Clean-up** | Remove the dashboard code and its CSS, FullCalendar, skeletons and demo seeding (still in git history at `dashboard-final`); operator runbook in `README` | Smaller codebase, one way to do everything |

**Safe removal of the dashboard:** nothing is deleted until phase 6. By then the client side no longer imports `store.ts` or `UI.tsx`: the two phone helpers move into `src/client/`. Removal is a single commit, and the build and tests must pass before and after it.

---

## 11. Decisions I need from you

1. **Where the platform lives:** a new repo (for example `Kelkuffour/booking-platform`), or a `platform` branch in Slotted.
2. **Accounts to create** (all free): Cloudflare, Supabase (region London), Resend, and a Google Cloud project (for the service account). Keys are entered through secure forms, never in chat.
3. **A domain** for links and email, for example `<name>.com` with `book.<name>.com`.
4. **Defaults:** auto-confirm on or off for new businesses? Client email optional (my recommendation) or required?
5. **Haizel's real details** for her config: WhatsApp number, deposit payment instructions, appointment lengths, and her calendar email.

Sources for pricing and limits: [Supabase pricing](https://supabase.com/pricing), [Supabase free-tier limits 2026](https://greenlightmyapp.com/blog/supabase-pricing), [Resend pricing 2026](https://email-sdk.dev/blog/resend-pricing), [Cloudflare vs Vercel terms and limits](https://slashcloudbill.com/blog/free-hosting-limits/), [Google OAuth testing mode: 7-day tokens](https://mathman1111.github.io/articles/2026-09-17-oauth-testing-mode-expires-in-7-days.html), [Google OAuth 100-user cap](https://www.unipile.com/google-oauth-100-user-limit/), [Why subscribed calendars don't update instantly](https://nocal.app/help/ics-and-subscriptions/why-subscribed-calendars-dont-update-instantly).
