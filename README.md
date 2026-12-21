# Nails Voyage booking

The booking site for Nails Voyage, Rose's mobile nail service in Accra, and her admin page.
Live at nailsvoyage.vercel.app (deployed by Vercel from `main`).

## Run it

```bash
npm ci                           # installs exactly what package-lock.json lists (Vercel does the same)
npm run build                    # builds dist/index.html (booking site) and dist/admin/index.html (admin)
npm run dev                      # build, then serve dist/ locally
```

Checks:

```bash
npm run check                    # TypeScript type check of src/
node tests/usability-tasks.mjs   # 12 scripted user tasks in a real browser, on a demo build (needs Playwright)
node tests/notify.test.cjs       # the email function: secret check, bad input, Resend failures
PGHOST=/tmp PGPORT=5544 PGUSER=postgres sh supabase/tests/run.sh   # 26 database checks on a throwaway Postgres
```

Without `SUPABASE_URL` and `SUPABASE_ANON_KEY` the build runs as a demo on the browser's own storage.
With them (Vercel's environment settings) it uses the real database; see `supabase/README.md`.

## Two pages
| Address | What it is |
|---|---|
| `/` | The booking site: welcome, menu, Customize your set, times, review, request sent |
| `/#book` | Opens straight at the menu |
| `/#t-CODE` | A booking's ticket: view, add to calendar, message, cancel |
| `/admin/` | Rose's admin: sign-in and password reset, Requests, Upcoming, Time off, Insights (`#upcoming`, `#insights` open a tab) |

Each page is one self-contained file with its own bundle and stylesheet, so clients never download the admin.
The old address `/#mine` (and `/#mine-upcoming`, etc.) forwards to `/admin/`. The admin is marked `noindex`.

## Where things are
- `src/main.tsx`: the booking site's entry; `src/client/`: its page, Tailwind CSS and photos
- `src/admin.tsx`: the admin's entry; `src/owner/`: its pages (`MyBookings.tsx`, `Insights.tsx`), data (`useOwner.ts`), password-reset link (`reset.ts`) and styles (`admin.css`, `mine.css`)
- `src/data.ts`: services, prices, the business and demo sample bookings
- `src/lib/store.ts`: demo store (localStorage) and booking requests
- `src/lib/db.ts`: the booking page's light database client and shared helpers; `src/lib/remote.ts`: the full Supabase SDK, for the admin's sign-in and live updates
- `api/notify.js`: emails Rose about new requests (see `supabase/README.md`)
- `src/lib/time.ts`: slots, formatting, WhatsApp links; `src/lib/phone.ts`: Ghana phone numbers
- `public/img/`: studio photos, made by `scripts/images.mjs`
- `scripts/build.mjs`: the build. Each page carries a Content Security Policy: only its own inline script (by hash) and same-site scripts may run, and it may only talk to this site and Supabase. If you add a script or service from another site, add it there.
- `vercel.json`: Vercel settings, including security headers (no framing, no sniffing, admin kept out of search) and caching for photos

## Before each deploy
1. `npm ci && npm run check && npm run build`, then the three checks above.
2. New database files in `supabase/migrations/` are run by hand in Supabase's SQL editor, in number order (see `supabase/README.md`). Run them before the code that needs them goes live.
3. After Vercel deploys, open the site on a phone, pick a time, and check the admin's Requests tab loads. To roll back, use Vercel → Deployments → the last good one → **Promote to Production**.
