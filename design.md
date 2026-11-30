# Booking site template: design.md

Working name: **Slotted** (rename freely). It's a white-label booking site for small service businesses (barbers, hairdressers, braiders, nail techs, plumbers, electricians, mechanics). The owner shares one link (`slotted.app/kofi-cuts`) in their IG bio, WhatsApp auto-reply or status. Clients book in under a minute with no account and no payment. The owner manages everything from a phone-first dashboard.

This version is also the **advertisement**, so it ships with three demo businesses already filled in, so prospects can tap through a real booking and see the owner side.

---

## 1. Who it's for and what each screen has to do

| Surface | User | Primary job | Success = |
|---|---|---|---|
| Landing page `/` | Business owner (prospect) | "I can see my business on this" | Taps *Try the demo* or *Get your link* |
| Booking page `/[slug]` | Client, on a phone, arriving from IG/WhatsApp | Pick a service and a time, done | Booked in ≤ 4 taps + name/phone |
| Booking ticket `/t/[code]` | Client | Proof of booking, add to calendar, reschedule/cancel | Ticket saved or shared |
| Dashboard `/dashboard` | Owner, between clients, one hand | "Who's next, and is anything new?" | Confirms/handles a booking in 1 tap |

Ground rules from the research:
- **No app download, no client login.** The 2026 shift is toward frictionless "no-app" booking where every extra click loses a client. Mangomint makes the same point: no client logins.
- **Booking sits on top, on-site.** After reviewing 100+ barbershop sites, one reviewer's main takeaway was to put booking at the top of every page and keep the whole flow on-site.
- **WhatsApp is the notification layer** (Ghana/West Africa first). We use `wa.me` click-to-chat links with prefilled text, so there's no API cost. Email is optional.

---

## 2. Design direction: "the appointment card"

Every barber, salon and clinic has handed someone a small printed appointment card with a name, a date, a time and a stamp. That card is the visual idea. The booking ends with a card **coming out of a slot**, and the dashboard reads like a rack of those cards. The name "Slotted" carries the pun: time slot and card slot.

Why this and not the defaults: competitors split into two camps. One is generic SaaS blue (Setmore, Square), which reviewers call clean but generic. The other is salon-feminine luxury (GlossGenius), which reviewers flag as leaning salon/feminine and not fitting barbers. A plumber and a braider both hand out cards, so the card is neutral across trades and still has character.

### Color
| Token | Hex | Use |
|---|---|---|
| `ink` | `#16203A` | Text, primary buttons, dashboard chrome. A deep navy, not near-black |
| `paper` | `#F3F5F8` | App background. Cool, not cream |
| `card` | `#FFFFFF` | Ticket and booking cards |
| `stamp` | `#FFB81C` | **The one accent.** Selected slot, "new" booking, the stamp on the ticket |
| `go` | `#13915F` | Confirmed state, WhatsApp actions |
| `line` | `#D9DEE7` | Perforations, dividers, empty slots |
| `brand` | *owner-set* | Each business picks one color. It replaces `stamp` on their public page only |

Status colors stay fixed across all businesses: pending = stamp, confirmed = go, cancelled = `#C2412D`, no-show = `#7A8294`.

### Type
- **Display: Unbounded** (600/700). A wide, rounded, shop-sign face, used for the business name, the time on the ticket and large dashboard numbers. Wide letterforms read like signage and suit the trades.
- **Text/UI: Figtree** (400/500/600). Friendly, very legible at 14–16px on cheap Android screens.
- Scale (1.25): 13 / 16 / 20 / 25 / 31 / 39 / 49. Body line-height 1.5, display 1.05. Sentence case everywhere. No all-caps labels, no monospace "data" labels.
- Times are always set big: `10:30` in Unbounded is the hero of every card.

### Shape and depth
- Hierarchy through radius: the ticket is 20px with **perforated notches** (radial-gradient cutouts), slots are 12px pills, inputs 10px. No single radius on everything.
- One shadow, used only on things that "lift" (the ticket, a dragged booking). Everything else is flat with `line` borders.
- Texture: a faint paper grain on the ticket only.

### Layout
Booking page, mobile (the 90% case), one column with sticky progress:
```
┌───────────────────────────┐
│ [logo] Kofi Cuts          │  cover photo, name in Unbounded, "Open today till 8pm"
│ Osu, Accra · ★ hours      │
├───────────────────────────┤
│ Pick a service            │  list rows, not cards: name, duration, price (GH₵ shown, not charged)
│  Skin fade      45m  ₵80  │
│  Beard trim     20m  ₵40  │
├───────────────────────────┤
│ ◀  Wed 26 Nov  ▶          │  horizontal day strip, swipeable
│ [10:00][10:45][11:30]...  │  slot pills grouped Morning / Afternoon / Evening
├───────────────────────────┤
│ [ Book 10:45 → ]          │  sticky bottom bar, always shows the current choice
└───────────────────────────┘
```
On desktop it becomes two columns: business info on the left (sticky) and the flow on the right, like Cal.com's booker.

Dashboard, mobile-first:
```
┌───────────────────────────┐
│ Today · 7 booked · 2 new  │
│ ── now ─────────────────  │  live "now" line moving down a vertical timeline
│ 10:45 Ama K.  Skin fade ✓ │  each booking = small appointment card
│ 11:30 Yaw  Beard  [new]   │  new = stamp yellow, Confirm / Message buttons inline
├───────────────────────────┤
│ Today | Upcoming | Calendar | Share | Settings   (bottom tab bar)
└───────────────────────────┘
```
On desktop: a left sidebar, then a week calendar plus a side panel for the selected booking (Mangomint-style single screen).

**Desktop dashboard, based on the user's reference (dental week view):**
```
┌──┬──────────────┬──────────────────────────────────────────────┐
│▣ │ Team ☑ ■Kofi │ ◀ 23–29 Nov ▶  47 this week  [Schedule|Board] [+ Add booking] │
│📅│      ☑ ■Elikem├────┬─────┬─────┬─────┬─────┬─────┬─────┬─────┤
│📥│ Services ☑ … │GMT │ Mon │ Tue │(Wed)│ Thu │ Fri │ Sat │ Sun │
│🔗│              │9 am│[Ama ]│     │[Esi]│     │     │     │░░░░░│
│⚙ │ Waiting for  │    │      │[Yaw]│     │ ┌─ popover ─────────┐ │
│  │ you (2)  ✓   │●───┼─ now line, time pill ─│ client, phone, trail, actions │
└──┴──────────────┴────┴─────┴─────┴─────┴─┴───────────────────┘
```
- Staff filters with colour swatches; each staff member's colour tints their blocks (soft pastel fill, darker ink)
- A booking block shows initials, first name, service and time range. Pending bookings get a dashed border and a "New" tag.
- Tapping a block opens a popover: client, phone, service, staff, status, a dotted timeline (booked, confirmed, appointment) and context actions. On phones it becomes a bottom sheet.
- Schedule/Board switch. The board has columns for New requests, Confirmed, Done and No-shows.
- Out-of-hours and closed days are hatched. Past days are slightly washed out.
- On phones: a 7-day mini week with counts, then a single-day timeline.

Alignment: left-aligned everywhere. The only centered element is the ticket.

---

## 3. Motion

The user asked for motion, so the plan is **one signature moment plus responsive motion** rather than everything animating.

**Signature: the ticket prints.** When the client taps *Book*, the button compresses into a slot line, and the appointment card slides up out of it (translateY plus a clip-path reveal, ~700ms). Then the `stamp` lands with a small scale-overshoot (1.15 → 1) and a 2px shake. This is the moment people screen-record, so it's also the ad.

**Responsive motion** (answers an action, shows what changed):
- Service picked: that row expands and the others collapse up; the day strip slides in beneath (shared layout animation).
- Slot picked: the pill fills with `stamp` and the sticky bar text morphs from "Pick a time" to "Book 10:45".
- Day change: slots crossfade with direction (swipe left means content enters from the right).
- Dashboard, new booking arrives (realtime): the card drops into its place on the timeline and the others shift (layout animation), with a one-time yellow pulse.
- Confirm: a checkmark draws and the card's edge turns `go`.
- Cancel: the card tears along the perforation and fades. Undo is available for 5s.
- "Now" line moves continuously; past bookings dim.

**Landing page:** one orchestrated hero. A phone mockup auto-plays the real booking flow (service, then slot, then the ticket printing) on a loop. It's the actual component in demo mode, not a video. Nothing else on the landing page animates on scroll.

**Tokens:**
| Token | Value |
|---|---|
| `ease-out` | `cubic-bezier(.2,.8,.2,1)` |
| `spring-ui` | stiffness 400, damping 32 |
| `spring-ticket` | stiffness 180, damping 18 |
| durations | 150ms (press), 250ms (state), 450ms (layout), 700ms (ticket) |

`prefers-reduced-motion` replaces everything with 150ms opacity fades, and the ticket simply appears. Animate only transform and opacity (plus clip-path on the ticket) so it runs at 60fps on budget Androids.

Library: **Motion** (`motion/react`, formerly Framer Motion) for layout and shared-element animations. Plain CSS for presses and hovers.

---

## 4. Features (v1)

**Client booking page**
- Business header: logo, cover, location, opening hours, WhatsApp/call buttons
- Services with duration and display-only price; optional "choose a staff member"
- Availability computed from working hours, service duration, buffer time, existing bookings and blocked time
- Details: name, phone (WhatsApp number), optional note. No account.
- Ticket: add to calendar (.ics / Google link), "Send to Kofi on WhatsApp" (prefilled), save as image, reschedule/cancel link

**Owner dashboard**
- Today timeline, upcoming list, week calendar
- Booking actions: confirm, decline, mark done or no-show, reschedule, message on WhatsApp (prefilled reminder text)
- Toggle: auto-confirm vs. approve each booking
- Manual add (walk-ins and phone bookings) and block time (lunch, day off)
- Services and hours editor
- **Share kit:** copy link, QR code (PNG for the shop window), ready-made texts for the IG bio, WhatsApp auto-reply and status
- Branding: logo, cover photo, brand color (live preview)
- Simple stats: bookings this week, no-show rate, busiest day

**Landing page**
- Hero with live phone demo, "Built for" trades strip (barber, hairdresser, braider, plumber, mechanic…), how it works (3 real steps), the share kit shown in context (IG bio, WhatsApp chat mock), demo links to 3 sample businesses, and a CTA.

Out of scope for v1: payments/deposits, SMS, multi-location, reviews, marketplace.

---

## 5. Suggested stack

- **Next.js (App Router) + TypeScript + Tailwind**, with design tokens as CSS variables so `brand` can be swapped per business
- **Supabase**: Postgres, owner auth (email/phone OTP), Realtime for live dashboard updates, Storage for logos and covers
- **Motion** for animation; `qrcode` for the share kit
- Deploy on Vercel. Subdomain or path per business (`/kofi-cuts`)

Core tables: `businesses` (slug, name, brand_color, logo, hours JSON, auto_confirm), `staff`, `services` (duration, price_display, buffer), `bookings` (service, staff, starts_at, ends_at, client_name, client_phone, status, manage_token), `blocks`.
Double-booking is prevented with a Postgres exclusion constraint on (`staff_id`, `tstzrange`).

---

## 6. Build order
1. Tokens, type, and the ticket component with its motion (the signature, so get it right first)
2. Booking page with mock data, then the availability engine
3. Supabase schema, auth, real bookings, ticket page with manage link
4. Dashboard: today, upcoming, actions, realtime
5. Services/hours/branding editors, share kit and QR
6. Landing page with live demo, plus 3 seeded demo businesses
7. Pass on reduced motion, accessibility and low-end Android performance

## 7. Inspiration to inspect
- Cal.com (booker layout, short links, embed): https://cal.com/
- Cal.com booking form / bookings dashboard / confirmation (SaaSFrame): https://www.saasframe.io/examples/cal-com-booking-form , https://www.saasframe.io/examples/cal-com-bookings-dashboard , https://www.saasframe.io/examples/cal-com-booking-confirmation
- Framer "Booked Call" template (dark, calendar-centred, quiet motion): https://www.framer.com/marketplace/templates/booked-call/
- Mangomint (best-in-class owner calendar, single-screen workflow): https://www.mangomint.com/features/scheduling/
- 20 barbershop websites (2026): https://nanoglobals.com/barbershop-websites/
- Dribbble: barber app collection (booking flow + owner dashboards): https://dribbble.com/koddist/collections/5895613-Barber-app
- Dribbble: hairdresser backoffice dashboard: https://dribbble.com/BorKolar/shots
- Dribbble: Squire (barber booking platform design team): https://dribbble.com/getsquire/about
- Dribbble: Guile barbershop mobile UI: https://dribbble.com/shots/24202305-Guile-Mobile-UI-UX-for-barbershops
- Booksy / Fresha / GlossGenius: look at their public booking pages for the client-side flow conventions
