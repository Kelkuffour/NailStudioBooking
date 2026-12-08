# HCI review: Slotted booking demo

Review date: 30 Nov 2026. Covers the landing page, client booking page, ticket page and owner dashboard.
Every fix below is checked by `node tests/usability-tasks.mjs` (11 scripted tasks, clock frozen to a weekday morning in Accra).

## 1. Who the screens are for

| User | Where they are | Main goal | What gets in the way |
|---|---|---|---|
| **Client** | Phone, often a budget Android, one hand, came from Instagram or a WhatsApp chat, patchy data | Get a time with this person, fast | Typing on a small screen, slow loads, not knowing if it worked |
| **Owner** | Phone between clients, or a laptop at the counter; interrupted constantly | See who is next, deal with new requests | Mis-taps, losing track of requests, too many options |
| **Prospect** (landing) | Any device, deciding if this is worth it | Understand the product in seconds and try it | Long pages, unclear next step |

## 2. Nielsen's 10 heuristics: violations found and fixed

Severity: **3** major (blocks or misleads), **2** moderate, **1** minor.

| # | Heuristic | Violation found | Sev | Fix | Verified by |
|---|---|---|---|---|---|
| H1 | Visibility of system status | Pressing "Confirm booking" gave no sign anything was happening | 3 | Button shows a spinner and "Booking…" while it saves | T1 |
| H1 | | No sign of being offline; booking would silently fail in the real app | 3 | Offline bar on booking page and dashboard; Book button disabled and says "Offline" until the connection returns | T9 |
| H1 | | Settings saved with no confirmation | 2 | "Saved" appears next to the page intro after each change | T8 |
| H1 | | Client couldn't tell where they were in the flow | 2 | Numbered steps 1–3; each number turns green when done | screenshot |
| H2 | Match the real world | Day strip said "Full" for today after closing time | 2 | Shows "Closed" after hours, "Full" only when booked out | screenshot |
| H2 | | "Send confirmation" vs "Confirm" read like the same action | 2 | One "Confirm" button; the follow-up toast offers "Tell Ama on WhatsApp" | T6 |
| H3 | User control and freedom | Decline, cancel, no-show, mark done and removing a service could not be undone | 3 | Every one shows a toast with **Undo** for 6 seconds | T4, T5, T8 |
| H3 | | Closing the ticket lost it; no way back to your booking | 3 | "You're booked Thu 10:45 · View ticket" banner on the business page for bookings made on this phone | T1 |
| H4 | Consistency and standards | The same thing was "Requests", "Waiting for you", "Needs confirming" and "New requests" | 2 | "Requests" everywhere; status label "New request"; the grid tag stays "New" | grep |
| H4 | | Landing page in black/Anton, rest of app in navy/Unbounded/Figtree (4 fonts) | 2 | One type system on every screen: Anton for display, Inter for text | screenshot |
| H5 | Error prevention | Phone field accepted anything; pasted `+233…` numbers failed validation | 3 | Field formats as you type (`024 555 1234`) and accepts `0…`, `233…`, `+233…` | T1 |
| H5 | | Two clients could pick the same time; the second got a double booking | 3 | Slot is re-checked on submit; if taken, a clear message and "Choose another time" | T3 |
| H5 | | Business name could be emptied, blanking the public page | 2 | Empty name is flagged and not saved | T8 |
| H5 | | Add booking started with no time chosen | 1 | Earliest free time is preselected | manual |
| H6 | Recognition rather than recall | Dashboard nav was icon-only, with labels only on hover (none on touch) | 2 | Labels always visible under icons | screenshot |
| H6 | | Returning clients retyped name and number every time | 2 | "Remember my details on this phone" (on by default, can be turned off) | T2 |
| H7 | Flexibility and efficiency | Same as H6: repeat booking now takes three taps plus confirm | 2 | | T2 |
| H8 | Aesthetic and minimalist design | Landing had a trades strip, tick list and three mock-ups competing with the message | 2 | Removed in the Squire-style rebuild; one CTA per screen | screenshot |
| H9 | Recognise, diagnose, recover from errors | Errors only appeared after submit, and focus stayed on the button | 2 | Fields validate when you leave them; on submit, focus jumps to the first problem; messages say how to fix it | T1 |
| H9 | | Search with no matches showed an empty grid | 2 | "No bookings this week match 'x'" with **Clear search** | T7 |
| H9 | | Copy failure toast said "blocked" | 1 | Explains what to do instead | manual |
| H10 | Help and documentation | No guidance on first visit to the dashboard | 2 | One-time quick tour banner, dismissible, remembered | screenshot |

## 2b. Client side again, after the Figma redesign (8 Dec 2026)

The client side was replaced with the Figma Make design, and several fixes in section 2 did not come with it. This pass reviewed the new welcome, Book a look, services, options, time, review, ticket and Luxe work pages against the same 10 heuristics. Severity as above. Checked by C5 and C9 in `tests/usability-tasks.mjs`.

| # | Heuristic | Violation found | Sev | Fix |
|---|---|---|---|---|
| 1 | H3 User control | The phone's Back button left the site: pages changed without the browser knowing | 3 | Each page has its own address (`#book`, `#time`, `#review`, `#gallery`, `#t-CODE`), so Back and Forward step through the booking. Back from the ticket skips the sent form |
| 2 | H3, H1 | The ticket was lost once the client left or reloaded | 3 | The address becomes the ticket link. Bookings made on this phone are remembered: "You have a booking · View ticket" on the welcome and services pages |
| 3 | H1 Status | "You joined the waitlist" was shown, but nothing was saved and Haizel never saw it | 3 | Kept with the bookings; listed under Requests in her dashboard with Message and Remove |
| 4 | H1, H10 Help | After sending, no next step: nothing on paying the deposit, and the shape and add-ons were missing | 3 | Ticket shows shape and add-ons, plus "What happens next": she confirms, the GH₵50 deposit (payment details come from her), late fee, 24-hour changes |
| 5 | H9 Errors | Browser messages ("Please match the requested format") | 2 | Our own message under each field saying how to fix it; focus moves to the first problem |
| 6 | H5 Error prevention | Phone accepted any 7 characters | 2 | Ghana numbers only; formats as you type (`024 555 1234`), accepts `233…` and `+233…`, saved as `233…` |
| 7 | H6, H7 | Returning clients retyped name and number | 2 | "Remember my details on this phone", ticked by default |
| 8 | H1 | Continue was greyed out with no reason; the chosen time never showed | 2 | The bar says "Pick a time to continue", then the chosen date and time |
| 9 | H4 Consistency | "Back to studio" on the ticket went to the services page | 1 | Renamed "Book another appointment" |
| 10 | H2, H7 | "Message on WhatsApp" opens a draft with no recipient | 2 | Open: needs Haizel's WhatsApp number |

Also open: how clients pay the deposit (the ticket says she sends the details), what "(30" after Toes with French means on her price list, and whether design prices are per nail.

## 3. Accessibility fixes

| Issue | WCAG | Fix |
|---|---|---|
| Dialogs let keyboard focus escape behind them | 2.4.3, 2.1.2 | Focus is trapped in every sheet, pop-up and ticket; Escape closes; focus returns to what opened it (T10) |
| Day strip used `listbox`/`option` without arrow-key support | 4.1.2 | Plain buttons with `aria-pressed` and full spoken labels ("Thu 26 Nov, 8 free") |
| Slot count changes were silent for screen readers | 4.1.3 | Polite live region announces "12 free times on Thu 26 Nov" |
| Errors not tied to their fields | 3.3.1 | `aria-invalid` + `aria-describedby` on each field |
| Error toasts were polite | 4.1.3 | Errors use an assertive alert region |
| Hero phone animated forever with no stop | 2.2.2 | Tapping the phone pauses or resumes it (labelled for screen readers); it stops by itself after three plays; reduced motion shows the finished ticket (T11) |
| Blue label on black was 4.0:1 | 1.4.3 | Text blue lightened (about 6:1); white on blue buttons is about 5:1 |
| Several targets were 36–40 px | 2.5.8 | Icon buttons, chips, checkboxes and switches are 44 px |
| Steps not announced | 1.3.1 | Headings read "Step 1 of 3: Pick a service" |

## 3b. Loading states (skeletons)

| Rule | How it's built | Verified by |
|---|---|---|
| Skeletons only for real fetches | `useResource` in `src/lib/load.ts`: first visit to a business page, ticket, owner dashboard (per business) and the examples grid. Cached data renders instantly | T15 |
| No flash under 300 ms | Skeleton is laid out but invisible for 300 ms, then appears | T15 |
| Same size as the real thing | Skeletons reuse the real layout classes; text bars are exactly one line tall (`1lh`). Measured layout shift on load: 0 | T15 (≤2 px) |
| Subtle, motion-safe | Low-contrast pulse; off with reduced motion | CSS |
| Screen readers | `aria-busy` on the container, a polite "Loading…" message, shapes `aria-hidden` | T15 |
| Failure | Skeleton is replaced by an error with **Try again**; empty states unchanged | T16 |
| Submits are not skeletons | Disabled button with spinner and status text: "Confirming booking…", "Sending request…", "Adding booking…" | T1 |

Demo latency is `DEMO_LATENCY_MS` in `src/config.ts` (set 0 to switch off).

## 3c. Motion

- **Opening section:** timed demo (WhatsApp chat → booking on the phone → ticket prints → booking lands in the owner's week). It plays three times then stops, and tapping the phone pauses it (WCAG 2.2.2). Reduced motion shows the finished state (T11, T12, T12b).
- **Headings and feature lines:** masked line reveal: each line rises from behind a clip edge, one after another, the first time it scrolls into view, and stays put after that. The words remain real text. Nothing moves with reduced motion (T18).
- **Rest of the landing page:** scroll parallax: giant outlined words, picture panels that float up and straighten, staggered feature lines. One passive scroll loop (`src/lib/parallax.ts`); fully off with reduced motion (T17).



- **One-handed:** the Book button stays in a sticky bottom bar; sheets open from the bottom on phones.
- **Slow data:** four web fonts cut to two; system fonts show first while they load (`display=swap`).
- **Offline:** clear state and disabled actions (see H1).
- **Interruptions (owner):** undo on every change, requests counted on the nav, and the tour banner only once.

## 5. Still open (not fixed in this pass)

| Item | Sev | Why it's open |
|---|---|---|
| Real offline queueing (save a booking and send it when back online) | 2 | Needs the backend; the demo blocks booking instead |
| Week grid is hard to read on Mondays with many overlapping bookings | 2 | Needs a design decision: per-staff columns or a "+3 more" overflow |
| Reschedule (move a booking) for clients and owners | 2 | New feature; today the path is cancel and rebook |
| Twi or Ga language option | 2 | Needs translations and a language switcher |
| The "Simulate a booking" demo button in the owner top bar | 1 | Useful for ads; hide it behind a demo flag for real owners |
| Automated contrast audit (axe) in CI | 1 | Add `@axe-core/playwright` to the task suite when packages can be installed |

## 6. Testing with real people

Run this with **5 clients and 5 owners** (Nielsen: five users find most problems). Watch, don't help.

**Client tasks** (on their own phone, from a WhatsApp link):
1. Book a skin fade tomorrow afternoon with Elikem.
2. You need to cancel. Find your booking and cancel it.
3. Book again next week.

**Owner tasks** (on their phone, then a laptop):
1. A new request came in. Confirm it and let the client know.
2. Ama didn't show up at 10:45. Record that.
3. A walk-in wants a beard trim now. Add them.
4. Change your Saturday hours to close at 6 pm.

**Measure per task:** completion (yes / with help / no), time, wrong taps, and the user's own words on a 1–5 "how easy" scale. After all tasks: SUS questionnaire.

**Targets for launch:** at least 90% complete client task 1 unaided in under 60 s; at least 80% of owners complete every task unaided; SUS ≥ 75.

## 7. How to iterate

1. Change one thing.
2. `node build.mjs && node tests/usability-tasks.mjs`. All tasks must pass with zero console errors.
3. Check the changed screen at 390 px and 1440 px, with reduced motion on.
4. Add a task to `tests/usability-tasks.mjs` for any new flow before you build it.
5. After each real-user round, log the problems in section 5 with a severity and repeat.
