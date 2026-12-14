# Nails Voyage booking

The booking site for Nails Voyage, Rose's mobile nail service in Accra, and her admin page.
Live at nailsvoyage.vercel.app (deployed by Vercel from `main`).

## Run it

```bash
npm install
npm run build                    # builds dist/index.html (booking site) and dist/admin/index.html (admin)
node tests/usability-tasks.mjs   # scripted user tasks (needs Playwright)
npm run dev                      # build, then serve dist/ locally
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
- `src/lib/store.ts`: demo store (localStorage) and booking requests; `src/lib/remote.ts`: the Supabase connection
- `src/lib/time.ts`: slots, formatting, WhatsApp links; `src/lib/phone.ts`: Ghana phone numbers
- `public/img/`: studio photos, made by `scripts/images.mjs`
- `scripts/build.mjs`: the build; `vercel.json`: Vercel settings
