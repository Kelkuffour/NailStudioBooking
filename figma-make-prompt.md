Design a mobile-first booking website and a simple owner dashboard for **Haizel Luxe Studio**, a luxury nail studio in Accra, Ghana. Clients book appointments; Haizel manages them. Build it as a clickable prototype.

## Look and feel
- Lightweight and minimal. Lots of white space, nothing decorative that doesn't help someone book.
- Background: warm off-white (#FAF8F6) with pure white cards. No gradients, glows or heavy shadows; use thin hairline borders (#ECE7E4) and at most a very soft shadow.
- One accent colour, her brand berry #B5135F, used only for the main button, selected states and small highlights. Text in near-black #1A1416, secondary text in warm grey #6F6669.
- Type: an elegant serif for her name and page headings (e.g. Cormorant Garamond), a clean sans for everything else (e.g. Inter). Sentence case everywhere, no all-caps labels.
- Photography does the work: large, clean, well-lit close-ups of manicured hands and nail art on neutral backgrounds (cream, beige, soft stone). Rounded corners (16px) on images and cards.
- Short, plain descriptions: one sentence per service, written like a person would say it.
- Calm motion only: soft fades and slides between steps.

## Client side (phone first, also works on desktop)

**1. Welcome page.** Full-screen photo of her nail work with a soft dark overlay. Her name "Haizel Luxe Studio" in large serif, the line "Luxury nails, by appointment.", and one outlined "Book now" button. No navbar. Small "View our work" text link under the button that opens the gallery.

**2. Studio page.** Her name, "Open today until 7pm" with a green dot, "Accra" with a pin, and an "Ask on WhatsApp" pill. Then a horizontal strip of 6 gallery photos with "See all" (opens the gallery). Then the services, grouped, each as a clean row: name, one-line description, length, price, and a small "+" to choose it.
- Application: Short 1 hr 30 · GH₵130, Medium 1 hr 45 · GH₵150, Long 2 hr · GH₵170, XL 2 hr 15 · GH₵190, 2XL 2 hr 30 · GH₵220, Toes with French 1 hr 15 · GH₵120
- Stick-ons: Short 45 min · GH₵80, Medium 1 hr · GH₵100, Long 1 hr 15 · GH₵120, Plain stick-on toes 30 min · GH₵50, Stick-on with French 1 hr · GH₵75

**3. Options sheet** (slides up after choosing a service). Shape as chips: Square, Round, Coffin, Almond (+GH₵10), Stiletto (+GH₵10). Add-ons as a checklist with prices: French tips +30, 3D gel +40, 3D flower +40, Polka dot or cheetah print +30, Blooming gel +30, Line art +20, Airbrush +40, Cat eye +30, Chrome +30, Nail pigment +25, Polish +20, Charms (GH₵3–15 each, priced on the day). Running total and "Add to booking" button at the bottom.

**4. Pick a time.** A horizontal strip of the next 14 days (day name, date, small dot if free). Below, free times as rounded pills grouped Morning / Afternoon / Evening. Fully booked days are greyed with "Join the waitlist". A summary bar stays at the bottom: service, total, length, "Continue".

**5. Review and send.** Summary card (service, shape, add-ons, date and time, total). Deposit note: "A GH₵50 deposit secures your appointment. It comes off your total." Name and phone fields, the six policies in a collapsible list, a required "I've read the policies" checkbox, and "Send request".
Policies: GH₵50 non-refundable deposit, comes off the total · Cancel or reschedule at least 24 hours before · More than 20 minutes late: GH₵50 fee or cancelled without refund · Please come alone unless you need an escort · No reductions once the appointment starts · Press-on orders take 3–7 days, express at extra cost.

**6. Request sent.** A clean ticket: big date and time, service, total, booking code (e.g. K7M2QX), status "Waiting for Haizel to confirm", buttons "Add to calendar" and "Message on WhatsApp", and a quiet "Cancel booking" link.

**7. Gallery: "Luxe work" (the special part).** A beautiful, editorial gallery of her work.
- Filter chips at the top: All, Application, Stick-ons, French, 3D & charms, Chrome & cat eye, Toes.
- A masonry grid of photos with generous gaps, mixed portrait and square sizes.
- Tapping a photo opens a full-screen viewer: swipe between photos, a short caption ("Long almond, milky pink with chrome"), the service and shape tags, and a button "Book this look" that starts booking with that service, shape and add-ons already chosen.
- Reachable from the welcome page, the studio page strip, and a small "Gallery" link in the booking flow.

## Owner dashboard (desktop first, also phone)
Same light style. A slim left side menu with her initial, name and "Hi Haizel. 4 booked today.", a "Hide menu" button at the top, then Schedule, Requests (with count), Gallery, Share link, Settings; at the bottom a light/dark switch. No top bar.
- Schedule: week calendar with soft berry booking blocks (dashed outline for unconfirmed requests), Today / arrows / date range, search, Day-Week-Month switch, "Add booking" button. Optional left filter column.
- Requests: a list of cards with client, service, time and Confirm / Decline buttons.
- Gallery manager: upload photos, add a caption and tags, drag to reorder, mark up to 6 as "featured" for the studio page strip.
- Phone: bottom tab bar instead of the side menu, with a "More" tab.

Use placeholder nail photography (close-ups of manicured hands on cream or beige backgrounds). Prices are in Ghana cedis (GH₵). Make every button in the booking flow clickable so the whole journey from the welcome page to "Request sent" can be walked through.
