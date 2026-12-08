# Slotted — booking demo

A working demo of a white-label booking site for small service businesses. It has a landing page, a client booking page per business, a printable ticket, and an owner dashboard. Everything runs in the browser, and the sample data lives in localStorage.

## Run it

```bash
node build.mjs        # bundles src/ into dist/index.html (one file)
open dist/index.html
node tests/usability-tasks.mjs   # scripted user tasks; needs `npm i playwright`
```
See `HCI-REVIEW.md` for the usability review, the open issues and the real-user test plan.
`build.mjs` uses esbuild and the React from this machine's global tools. In your own setup, run `npm i react react-dom esbuild` and change the two paths at the top of `build.mjs`.

## Routes (hash-based in the demo)
| Demo | Next.js equivalent | What it is |
|---|---|---|
| `#home` | `/` | Landing page with the looping phone demo |
| `#kofi-cuts`, `#adjoa-braids`, `#akua-nails` | `/[slug]` | Client booking page |
| `#t-CODE` | `/t/[code]` | Ticket: view, message, cancel |
| `#dashboard` | `/dashboard` | Owner dashboard |

## Client demo: Haizel Luxe Studio (branch `client/haizel-luxe-studio`)
A pitch demo for a nail studio in Ghana. It runs on sample data only: no accounts, no payments, no real WhatsApp number.
- Booking page `#haizel-luxe-studio`, her dashboard `#dashboard-haizel-luxe-studio`. It's not listed on the Slotted landing page.
- Her booking page is a step-by-step flow on white (`src/pages/BookingFlow.tsx`): the studio page, then service and its options, then time, then review and send. The browser back button goes back a step. Sample businesses use the flow; the others keep the one-page booking.
- `SLOTTED_HOME=haizel-luxe-studio npm run build` makes the page open straight on her booking page (for the link you send her).
- Main service prices come from her price list. **Durations, opening hours, area, shapes and add-on prices are sample values** (see `src/data.ts`). She can change hours and services in the dashboard Settings.
- Clients add a shape and design add-ons. The running total and the extra time feed into the free times. The six booking policies and the deposit note show before confirming, with a required "I've read the policies" tick box.
- Logo: add her file unchanged with `node scripts/logo-to-ts.mjs haizel-luxe-studio <file>`. Until then the name stands alone.

## Where things are
- `src/data.ts`: types, the 3 sample businesses, seeded bookings
- `src/lib/time.ts`: slot engine (`slotsFor`), formatting, WhatsApp and Google Calendar links
- `src/lib/store.ts`: demo store (localStorage, plus cross-tab updates). **This is the only file to swap for Supabase.**
- `src/lib/color.ts`: readable text colour on any brand colour
- `src/lib/qr*`: QR encoder (MIT, Kazuhiko Arase)
- `src/components/Ticket.tsx`: the appointment card and its print animation
- `src/pages/*`: Landing, Booking (+ TicketPage), Dashboard, Schedule (week grid)
- `src/styles.css`: tokens, layouts and all motion (CSS only; respects reduced motion)
- `src/config.ts`: set `SALES_WHATSAPP` to your number so the landing page CTA opens a chat with you

## Moving to Next.js + Supabase
1. `npx create-next-app`, copy `src/` in, and turn each page into a route (table above). Mark interactive components with `'use client'`.
2. Create tables `businesses`, `staff`, `services`, `bookings` matching the types in `data.ts`. Add an exclusion constraint on `bookings (staff_id, tstzrange(start, end))` to block double booking.
3. Replace `store.ts` functions with Supabase calls. `useStore` becomes a query plus a Realtime subscription on `bookings`; `addBooking` becomes an insert (via an RPC that re-checks availability).
4. Owner auth with Supabase phone/email OTP. Clients never log in; the ticket page is keyed by the random booking code.
5. Optional: swap the CSS keyframes for `motion/react` layout animations on the board and timeline.
