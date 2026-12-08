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
| (plain link) or `#haizel-luxe-studio` | Her welcome page: one photo and Book now |
| `#book` | Choose your service (skips the welcome page) |
| `#gallery` | Luxe work, the gallery: each photo shows its set (service, shape, add-ons, price) with Book this look. The same looks sit in a swipeable "Book a look" row on the booking page. The details are sample data. |
| `#dashboard` (or `#dashboard-haizel-luxe-studio`) | Her dashboard |
| `#t-CODE` | A booking's ticket: view, add to calendar, message, cancel |

Any other address opens her welcome page.

## Her booking page (client side)
Designed in Figma Make (repo `Kelkuffour/NailStudioBooking`) and used as it is: its code (`src/client/App.tsx`), its Tailwind styles (`src/client/index.css`) and its photos (`src/client/nails/`). The design is not restyled. Only the wiring underneath differs:
- Free times come from her opening hours and the bookings in the store, and a sent request is saved there, so it shows in her dashboard. Cancelling from the ticket updates it there too.
- The photos are bundled into the page, and `#t-CODE` opens a booking's ticket.
- One fix: the name field's pattern stopped any name from passing, so no booking could be sent. It now asks for at least one letter.

The photos came with the Figma Make project and are **placeholders, not Haizel's work**. Swap in her own photos in `src/client/nails/` (same file names).

The client side and the dashboard each have their own stylesheet, and only the one on screen is switched on, so neither restyles the other. The dashboard's colour and preview in Settings don't change the client side.

## Her dashboard
Calendar (day, week, month, team), requests, share link and settings. There is no top bar: her name, the demo button, her booking page and the white or dark mode switch sit in the side menu (on phones, under More), and search sits in the calendar toolbar. The menu and filters fold away for a wider calendar, and phones can pinch to zoom.

## Sample values
Main service prices come from her price list. **Durations, opening hours, area, shapes and add-on prices are sample values** (see `src/data.ts`). She can change hours and services in the dashboard Settings.

## Logo
Add her file unchanged with `node scripts/logo-to-ts.mjs haizel-luxe-studio <file>`. Until then the name stands alone.

## Where things are
- `src/data.ts`: types, her business, seeded sample bookings
- `src/client/`: the client side from Figma Make (page, Tailwind CSS, photos)
- `src/pages/Dashboard.tsx`, `src/pages/Schedule.tsx`, `src/components/FullCal.tsx`: the dashboard and calendars
- `src/lib/time.ts`: slot engine (`slotsFor`), formatting, WhatsApp and Google Calendar links
- `src/lib/store.ts`: demo store (localStorage). **This is the only file to swap for Supabase.**
- `src/lib/load.ts`, `src/components/Skeleton.tsx`: the dashboard's loading states and skeletons
- `src/styles.css`: the dashboard's styles
