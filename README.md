# Haizel Luxe Studio — booking demo

Branch `client/haizel-luxe-studio`. A pitch demo for Haizel Luxe Studio, a nail studio in Accra, built on Slotted. This branch carries only her business. The Slotted template, with its landing page and sample businesses, lives on `main`.

It runs on sample data in the browser (localStorage): no accounts, no payments, no real WhatsApp number.

## Run it

```bash
npm install
npm run build                    # bundles src/ into dist/index.html (one file)
node tests/usability-tasks.mjs   # scripted user tasks (needs Playwright)
```

## Routes (hash-based in the demo)
| Demo | What it is |
|---|---|
| (plain link) or `#haizel-luxe-studio` | Her welcome page: one photo, her name, Book now |
| `#book` | The booking flow (skips the welcome page) |
| `#dashboard` (or `#dashboard-haizel-luxe-studio`) | Her dashboard |
| `#t-CODE` | A booking ticket: view, message, cancel |

Any other address opens her welcome page.

## Her booking page
- The welcome page photo is set in `src/welcome.ts`. It is empty for now (a dark backdrop in her colour) until she sends a photo or one is picked; any photo that isn't hers gets a credit line.
- A step-by-step flow on white (`src/pages/BookingFlow.tsx`). The studio page comes first, then the service and its options, then the time, then review and send. The browser back button goes back a step.
- Clients add a shape and design add-ons. The running total and the extra time feed into the free times.
- The six booking policies and the deposit note show before sending, with a required "I've read the policies" tick box.
- Loading: skeletons shaped like the studio page and the time pills. They appear only after 300 ms, and a failed load shows an error with a retry. Free times load per day.

## Her dashboard
Calendar (day, week, month, team), requests, share link and settings. There is no top bar: her name, the demo button, her booking page and the white or dark mode switch sit in the side menu (on phones, under More), and search sits in the calendar toolbar. The menu and filters fold away for a wider calendar, and phones can pinch to zoom.

## Sample values
Main service prices come from her price list. **Durations, opening hours, area, shapes and add-on prices are sample values** (see `src/data.ts`). She can change hours and services in the dashboard Settings.

## Logo
Add her file unchanged with `node scripts/logo-to-ts.mjs haizel-luxe-studio <file>`. Until then the name stands alone.

## Where things are
- `src/data.ts`: types, her business, seeded sample bookings
- `src/pages/BookingFlow.tsx`: the booking flow; `src/pages/Booking.tsx`: the details form, ticket and ticket page
- `src/pages/Dashboard.tsx`, `src/pages/Schedule.tsx`, `src/components/FullCal.tsx`: the dashboard and calendars
- `src/lib/time.ts`: slot engine (`slotsFor`), formatting, WhatsApp and Google Calendar links
- `src/lib/store.ts`: demo store (localStorage). **This is the only file to swap for Supabase.**
- `src/lib/load.ts`, `src/components/Skeleton.tsx`: loading states and skeletons
- `src/styles.css`: tokens, layouts and motion (respects reduced motion)
