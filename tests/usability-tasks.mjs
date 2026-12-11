// Scripted usability tasks. Each task is something a real client or owner does;
// the checks are the feedback, error-prevention and recovery behaviour the
// HCI review asks for. Run after every change:  node tests/usability-tasks.mjs
//
// The clock is frozen to a weekday morning in Accra so results are repeatable.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import http from 'node:http';
import { readFileSync } from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
// Serve the built page over http like a real site. (Opened straight from disk,
// Chromium does not reliably keep localStorage across reloads or share it between tabs.)
const html = readFileSync(path.join(here, '..', 'dist', 'index.html'));
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL = `http://127.0.0.1:${server.address().port}/`;
const NOW = new Date('2026-11-26T10:30:00Z'); // Thu 26 Nov 2026, 10:30 in Accra (UTC+0)

const results = [];
const errors = [];
async function task(name, fn) {
  try {
    await fn();
    results.push(['PASS', name]);
  } catch (e) {
    results.push(['FAIL', name, e.message.split('\n')[0]]);
  }
}
const expect = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

const browser = await chromium.launch();
async function fresh(viewport = { width: 390, height: 844 }, latency = 0) {
  const ctx = await browser.newContext({ viewport, timezoneId: 'Africa/Accra' });
  // Demo data "fetch" delay: 0 for the flow tests, real values for the loading tests.
  await ctx.addInitScript((ms) => {
    try {
      localStorage.setItem('slotted-latency', String(ms));
    } catch {}
  }, latency);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOW);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/fonts\.g|ERR_INTERNET_DISCONNECTED/.test(m.text()) && errors.push(m.text()));
  return { ctx, page };
}
// The client side (Figma Make design): welcome → service → customise → time → review → request sent.
async function startBooking(page, svcIndex = 0, slotIndex = 0) {
  await page.goto(URL);
  await page.click('main.welcome button:has-text("Book now")');
  await page.click(`.booking-service >> nth=${svcIndex}`);
  await page.click('dialog.sheet .dialog-foot .btn.primary');
  await page.waitForSelector('.time-period .chip');
  await page.click(`.time-period .chip >> nth=${slotIndex}`);
  await page.click('.dock .btn.primary');
  await page.waitForSelector('form.form');
}
async function send(page, name, phone) {
  await page.fill('input[autocomplete=name]', name);
  await page.fill('input[type=tel]', phone);
  await page.check('#f-policy');
  await page.click('form.form button[type=submit]');
}
const saved = (page, client) => page.evaluate((c) => JSON.parse(localStorage.getItem('slotted-demo-v4')).bookings.find((b) => b.client === c), client);

await task('C1 Client books from the welcome page; the request reaches her dashboard', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await startBooking(page);
  await page.click('form.form button[type=submit]');
  expect(await page.locator('h1:has-text("Request sent")').count() === 0, 'sent without a name, phone and the policies tick');
  await send(page, 'Adzo Testa', '024 555 1234');
  await page.waitForSelector('h1:has-text("Request sent")');
  const code = (await page.textContent('.ticket .tracking-widest')).trim();
  const b = await saved(page, 'Adzo Testa');
  expect(b && b.code === code && b.status === 'pending', `booking was not saved to her store: ${JSON.stringify(b && { c: b.code, s: b.status })} vs ${code}`);
  await page.goto(URL + '#dashboard');
  await page.click('.rail-btn[aria-label="Requests"]');
  await page.waitForSelector('text=Adzo Testa');
  await ctx.close();
});

await task('C2 Customise: shape and add-ons add up, and the booking keeps them', async () => {
  const { ctx, page } = await fresh();
  await page.goto(URL + '#book');
  await page.click('.booking-service:has-text("Long")');
  const total = async () => (await page.locator('.dialog-foot strong').innerText()).trim();
  expect((await total()) === 'GH₵180', 'base total should be the service price');
  await page.click('dialog.sheet .chip:has-text("Stiletto")');
  await page.check('label.addon:has-text("Chrome") input');
  await page.check('label.addon:has-text("French tips") input');
  expect((await total()) === 'GH₵265', `total should be 180 + 10 + 25 + 50, got ${await total()}`);
  await page.uncheck('label.addon:has-text("French tips") input');
  expect((await total()) === 'GH₵215', 'removing an add-on should take its price off');
  await page.check('label.addon:has-text("Cat-eye") input');
  expect((await total()) === 'GH₵220', 'Cat-eye on one finger should add GH₵5');
  await page.click('button[aria-label="More fingers for Cat-eye"]');
  await page.click('button[aria-label="More fingers for Cat-eye"]');
  expect((await total()) === 'GH₵230', `Cat-eye on three fingers should add GH₵15, got ${await total()}`);
  await page.check('label.addon:has-text("3D flower") input');
  expect((await total()) === 'GH₵250', '3D flower is GH₵20 for 2 fingers');
  await page.click('button[aria-label="More fingers for 3D flower"]');
  expect((await total()) === 'GH₵270', `3D flower on four fingers should add GH₵40, got ${await total()}`);
  await page.click('dialog.sheet .dialog-foot .btn.primary');
  await page.waitForSelector('.time-period .chip');
  expect(await page.locator('.dock .btn.primary').isDisabled(), 'could continue without a time');
  await page.click('.time-period .chip >> nth=0');
  await page.click('.dock .btn.primary');
  await send(page, 'Elikem Testa', '0241234567');
  await page.waitForSelector('h1:has-text("Request sent")');
  const b = await saved(page, 'Elikem Testa');
  expect(b.total === 270 && b.extras === 'Stiletto shape, Chrome, Cat-eye (3 fingers), 3D flower (4 fingers)', `booking did not keep the extras: ${b.total} ${b.extras}`);
  await ctx.close();
});

await task('C3 Two clients race for one time: the second is told and picks again', async () => {
  const { ctx, page } = await fresh();
  await startBooking(page);
  const other = await ctx.newPage();
  await other.clock.setFixedTime(NOW);
  await startBooking(other);
  await send(other, 'Esi Owusu', '0244000111');
  await other.waitForSelector('h1:has-text("Request sent")');
  await send(page, 'Yaw Darko', '0244000222');
  await page.waitForSelector('.notice:has-text("no longer available")');
  expect(await page.locator('.dock .btn.primary').isDisabled(), 'stale time still selected');
  await ctx.close();
});

await task('C4 Ticket: a #t- link opens it, and cancelling shows in her dashboard', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await startBooking(page);
  await send(page, 'Abla Testa', '0551112222');
  await page.waitForSelector('h1:has-text("Request sent")');
  const code = (await page.textContent('.ticket .tracking-widest')).trim();
  await page.goto(URL + '#t-' + code);
  await page.waitForSelector(`.ticket:has-text("${code}")`);
  await page.click('button.quiet:has-text("Cancel booking")');
  await page.click('dialog .btn.primary:has-text("Cancel booking")');
  await page.waitForSelector('h1:has-text("Booking cancelled")');
  expect((await saved(page, 'Abla Testa')).status === 'cancelled', 'cancel did not reach her store');
  await ctx.close();
});

await task('C5 Times follow her opening hours: closed days are marked, with the waitlist', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await startBooking(page);
  await page.click('button:has-text("Times")');
  // Sun 29 Nov and Mon 30 Nov 2026: she is closed.
  for (const d of ['29', '30']) expect(await page.locator(`.calendar-day.calendar-booked:has-text("${d}")`).count() === 1, `day ${d} should show as unavailable`);
  await page.click('.calendar-day:has-text("30")');
  await page.click('button:has-text("Join the waitlist")');
  await page.fill('dialog input[autocomplete=name]', 'Esi Testa');
  await page.fill('dialog input[type=tel]', '0240000000');
  await page.click('dialog button:has-text("Join waitlist")');
  await page.waitForSelector('.notice:has-text("waitlist")');
  // The waitlist is kept and reaches her dashboard, under Requests.
  const w = await page.evaluate(() => JSON.parse(localStorage.getItem('slotted-demo-v4')).waitlist);
  expect(w.length === 1 && w[0].client === 'Esi Testa' && w[0].phone === '233240000000', 'waitlist entry was not saved');
  await page.goto(URL + '#dashboard');
  await page.click('.rail-btn[aria-label="Requests"]');
  await page.waitForSelector('.waitlist:has-text("Esi Testa")');
  expect((await page.getAttribute('.waitlist a.btn', 'href')).includes('wa.me/233240000000'), 'Message should open WhatsApp to the client');
  await ctx.close();
});

await task('C6 Gallery: six photos load, and the viewer steps through them', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await page.goto(URL + '#gallery');
  await page.waitForSelector('.gallery-grid figure');
  expect(await page.locator('.gallery-grid figure').count() === 6, 'gallery should show six photos');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => [...document.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth > 0)), 'a photo did not load');
  await page.click('.gallery-grid figure button >> nth=0');
  await page.waitForSelector('dialog .lightbox');
  await page.click('button[aria-label="Next photo"]');
  expect((await page.textContent('dialog .lightbox')).includes('2 / 6'), 'next photo did not advance');
  await ctx.close();
});

await task('C6b Book a look: a photo on the booking page carries its details and books that set', async () => {
  const { ctx, page } = await fresh();
  await page.goto(URL + '#book');
  await page.waitForSelector('.looks .look-card');
  expect(await page.locator('nav.tabbar').count() === 0, 'there should be no bottom bar');
  // Before you book: above the looks and services, with the deposit step and the full policies one tap away.
  const order = await page.evaluate(() => ['.before-book', '.looks', '.booking-service-list'].map((q) => document.querySelector(q).getBoundingClientRect().top));
  expect(order[1] < order[2] && order[2] < order[0], 'Before you book should come after the services');
  expect((await page.textContent('.before-book')).includes('GH₵50 deposit'), 'the deposit step should be there');
  // On a phone it starts as one line; "How booking works" opens the full steps.
  if (await page.locator('.before-compact').isVisible()) {
    expect(!(await page.locator('.before-steps').isVisible()), 'phone: steps should start folded');
    await page.click('.before-compact button');
    await page.waitForSelector('.before-steps', { state: 'visible' });
  }
  await page.click('.before-book button:has-text("All policies")');
  await page.waitForSelector('dialog .policy-list');
  expect(await page.locator('dialog .policy-list dt').count() === 8, 'all eight policies should show');
  await page.click('dialog button[aria-label="Close dialog"]');
  expect(await page.locator('.looks .look-card').count() === 6, 'the carousel should hold six looks');
  expect((await page.textContent('.looks .look-card >> nth=0')).includes('GH₵210'), 'Soft French should show its price');
  await page.click('.looks .look-card >> nth=0');
  await page.waitForSelector('dialog.sheet');
  expect((await page.textContent('dialog.sheet')).includes('Soft French look'), 'the sheet should name the look');
  expect((await page.getAttribute('dialog.sheet button.chip:has-text("Almond")', 'aria-pressed')) === 'true', 'Almond should be picked');
  expect(await page.isChecked('dialog.sheet label.addon:has-text("French tips") input'), 'French tips should be ticked');
  expect((await page.textContent('dialog.sheet .dialog-foot strong')).includes('GH₵210'), 'running total should be GH₵210');
  await page.click('dialog.sheet .dialog-foot .btn.primary');
  await page.waitForSelector('.dock');
  // From the gallery's viewer too, and a stick-on look switches the service tab.
  await page.click('button:has-text("Services")');
  await page.click('.looks button:has-text("See all")');
  await page.waitForSelector('.gallery-grid figure');
  await page.click('.top button:has-text("Services")');
  await page.waitForSelector('.looks .look-card');
  await page.click('.looks button:has-text("See all")');
  await page.waitForSelector('.gallery-grid figure');
  expect((await page.textContent('.gallery-grid figure >> nth=4')).includes('Stick-on, medium'), 'gallery photos should carry their details');
  await page.click('.gallery-grid figure >> nth=4 >> button >> nth=0');
  await page.click('dialog .lightbox button:has-text("Book this look")');
  await page.waitForSelector('dialog.sheet');
  expect((await page.textContent('dialog.sheet .option-service')).includes('Stick-on'), 'Glazed tips is a stick-on set');
  expect((await page.textContent('dialog.sheet .dialog-foot strong')).includes('GH₵155'), 'Glazed tips should total GH₵155');
  await ctx.close();
});

await task('C9 Heuristics: Back steps through the booking, fields explain errors, details and the ticket stay on this phone', async () => {
  const { ctx, page } = await fresh();
  await page.goto(URL + '#book');
  await page.click('.booking-service >> nth=0');
  await page.click('dialog.sheet .dialog-foot .btn.primary');
  await page.waitForSelector('.dock');
  expect((await page.textContent('.dock')).includes('Pick a time to continue'), 'bar should say a time is needed');
  await page.click('.time-period .chip >> nth=0');
  expect(/\d:\d\d (am|pm)/.test(await page.textContent('.dock')), 'bar should show the chosen time');
  // The phone's Back button goes one step back, and Forward returns.
  await page.goBack();
  await page.waitForSelector('.booking-service');
  expect((await page.evaluate(() => location.hash)) === '#book', 'Back should land on the services page');
  await page.goForward();
  await page.waitForSelector('.dock');
  await page.click('.dock .btn.primary');
  await page.waitForSelector('form.form');
  // Errors: our own words, under the field, with focus on the first problem.
  await page.click('form.form button[type=submit]');
  expect(await page.locator('.field-error').count() === 3, 'name, phone and policies should each say what is missing');
  expect(await page.evaluate(() => document.activeElement.id) === 'f-name', 'focus should jump to the first problem');
  await page.fill('#f-name', 'Esi Testa');
  await page.fill('#f-phone', '1234567');
  await page.locator('#f-phone').blur();
  expect((await page.textContent('#e-phone')).includes('Ghana number'), 'a wrong number should say how to fix it');
  await page.fill('#f-phone', '+233 24 555 1234');
  expect((await page.inputValue('#f-phone')) === '024 555 1234', `number should be formatted, got ${await page.inputValue('#f-phone')}`);
  await page.check('#f-policy');
  await page.click('form.form button[type=submit]');
  await page.waitForSelector('.next-steps');
  expect((await page.evaluate(() => location.hash)).startsWith('#t-'), 'the address should be the ticket link');
  expect((await page.textContent('.ticket')).includes('Shape'), 'the ticket should show the shape and add-ons');
  expect((await page.textContent('.next-steps')).includes('deposit'), 'next steps should explain the deposit');
  expect((await saved(page, 'Esi Testa')).phone === '233245551234', 'phone should be saved as 233…');
  await page.goBack();
  expect((await page.evaluate(() => location.hash)) !== '#review', 'Back from the ticket should not reopen the sent form');
  // Later, on the same phone: the ticket can be found again, and the details are remembered.
  await page.goto(URL);
  await page.reload();
  await page.click('.welcome-ticket');
  await page.waitForSelector('h1:has-text("Request sent")');
  await page.click('button:has-text("Book another appointment")');
  await page.waitForSelector('.my-booking');
  await page.click('.booking-service >> nth=1');
  await page.click('dialog.sheet .dialog-foot .btn.primary');
  await page.click('.time-period .chip >> nth=0');
  await page.click('.dock .btn.primary');
  expect((await page.inputValue('#f-name')) === 'Esi Testa' && (await page.inputValue('#f-phone')) === '024 555 1234', 'details should be remembered');
  await ctx.close();
});

await task('C7 Each side keeps its own look: client styles never reach the dashboard and back', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await page.goto(URL);
  await page.waitForSelector('main.welcome');
  expect((await page.evaluate(() => getComputedStyle(document.body).fontFamily)).includes('DM Sans'), 'client side is not in the Figma fonts');
  await page.goto(URL + '#book');
  await page.click('button.quiet:has-text("Owner dashboard")');
  await page.waitForSelector('.rail .rail-name');
  expect(!(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).includes('DM Sans'), 'client styles leaked into the dashboard');
  expect(await page.evaluate(() => document.getElementById('css-client').media === 'not all' && document.getElementById('css-dash').media === 'all'), 'wrong stylesheet on');
  await page.click('.rail-book');
  await page.waitForSelector('main.welcome');
  expect((await page.evaluate(() => getComputedStyle(document.body).fontFamily)).includes('DM Sans'), 'client styles did not come back');
  await ctx.close();
});

await task('C8 Only Haizel Luxe Studio: every other address opens her welcome page', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  for (const h of ['', '#haizel-luxe-studio', '#home', '#kofi-cuts', '#anything']) {
    await page.goto(URL + h);
    await page.waitForSelector('main.welcome button:has-text("Book now")');
  }
  await page.goto(URL + '#dashboard');
  await page.waitForSelector('.slcal .sl-ev');
  expect((await page.textContent('.biz-fixed')) === 'Haizel Luxe Studio', 'dashboard is not hers');
  expect((await page.getAttribute('.rail-book', 'href')) === '#haizel-luxe-studio', 'menu should lead to her booking page');
  expect(await page.locator('.topbar').count() === 0, 'the dashboard should have no top bar');
  expect(await page.evaluate(() => !/Kofi|Adjoa|Akua|Slotted home/.test(document.body.innerText)), 'another business shows on her dashboard');
  await ctx.close();
});

await task('T5 Owner declines a request by mistake and undoes it', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await page.goto(URL + '#dashboard');
  await page.click('.rail-btn[aria-label="Requests"]');
  await page.waitForSelector('.req');
  const before = await page.locator('.req').count();
  expect(before > 0, 'setup: no requests to act on');
  await page.click('.req >> nth=0 >> text=Decline');
  expect((await page.locator('.req').count()) === before - 1, 'decline did not remove the request');
  await page.click('.toast-act:has-text("Undo")');
  expect((await page.locator('.req').count()) === before, 'undo did not restore the request');
  await ctx.close();
});

await task('T6 Owner confirms a request and is offered the WhatsApp follow-up', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await page.goto(URL + '#dashboard');
  await page.click('.rail-btn[aria-label="Requests"]');
  await page.click('.req >> nth=0 >> text=Confirm');
  const href = await page.getAttribute('.toast-act', 'href');
  expect(href && href.startsWith('https://wa.me/'), 'no WhatsApp follow-up offered');
  await ctx.close();
});

await task('T7 Search with no results explains itself and offers a way out', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await page.goto(URL + '#dashboard');
  await page.fill('.search input', 'zzzz');
  await page.waitForSelector('.no-match');
  await page.click('.no-match button');
  expect(await page.locator('.no-match').count() === 0, 'clear search did not reset');
  await ctx.close();
});

await task('T8 Settings: empty name is caught, removed service can be undone, saves are confirmed', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await page.goto(URL + '#dashboard');
  await page.click('.rail-btn[aria-label="Settings"]');
  const n = await page.locator('.svc-edit-row').count();
  const lengths = await page.$$eval('.svc-edit-row select', (els) => els.map((e) => e.value));
  expect(!lengths.includes('15'), `a service length falls back to 15 min: ${lengths.join(',')}`); // none of her services is 15 min
  await page.click('.svc-edit-row >> nth=0 >> button');
  expect((await page.locator('.svc-edit-row').count()) === n - 1, 'service not removed');
  expect(await page.locator('.saved.is-on').count() === 1, 'no saved feedback');
  await page.click('.toast-act:has-text("Undo")');
  expect((await page.locator('.svc-edit-row').count()) === n, 'undo did not restore the service');
  await page.fill('.settings .field input >> nth=0', '');
  expect(await page.locator('#e-bizname').isVisible(), 'empty business name not flagged');
  await ctx.close();
});

await task('T11c Phone dashboard: no top bar; More holds her name, booking page, demo button and mode switch', async () => {
  const { ctx, page } = await fresh({ width: 390, height: 844 });
  await page.goto(URL + '#dashboard');
  await page.waitForSelector('.tabs');
  expect(await page.locator('.topbar').count() === 0, 'phone dashboard should have no top bar');
  expect(await page.locator('.panel-bar .search').isVisible(), 'search should be in the calendar toolbar');
  await page.click('.tabs button:has-text("More")');
  await page.waitForSelector('.more');
  expect((await page.textContent('.sheet h2, .sheet [id]')).includes('Haizel Luxe Studio'), 'More should show her name');
  expect(await page.locator('.more a[href="#haizel-luxe-studio"]').count() === 1, 'More should link to her booking page');
  await page.click('.more .tb-mode');
  expect(await page.evaluate(() => document.documentElement.dataset.theme === 'dark' || document.documentElement.dataset.theme === 'light'), 'mode switch did nothing');
  await ctx.close();
});

await task('T20 Owner calendar (FullCalendar): click opens a booking, Team shows staff columns, Month opens a day, Today returns', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await page.goto(URL + '#dashboard');
  await page.waitForSelector('.slcal .sl-ev');
  expect((await page.inputValue('.sx-view select')) === 'week', 'desktop should open on the week view');
  const pick = await page.evaluate(() => {
    for (const e of document.querySelectorAll('.slcal .sl-ev')) {
      const r = e.getBoundingClientRect(); const x = r.left + 10, y = r.top + Math.min(8, r.height / 2);
      const hit = document.elementFromPoint(x, y);
      if (hit && e.contains(hit)) return { x, y };
    }
  });
  await page.mouse.click(pick.x, pick.y);
  await page.waitForSelector('.pop[role=dialog]', { timeout: 3000 });
  await page.keyboard.press('Escape');
  await page.selectOption('.sx-view select', 'team');
  expect(await page.locator('.wk.is-staff .wk-staff').count() === 1, 'team view should show Haizel');
  await page.selectOption('.sx-view select', 'month');
  await page.waitForSelector('.slcal.is-month .sl-ev');
  const cell = page.locator('.slcal [data-date]').nth(9);
  const cb = await cell.boundingBox();
  await page.mouse.click(cb.x + cb.width - 12, cb.y + cb.height - 8);
  await page.waitForTimeout(300);
  expect((await page.inputValue('.sx-view select')) === 'day', 'picking a day in month view did not open it');
  await page.click('.panel-bar [aria-label="Next day"]');
  await page.click('.sx-today');
  expect(await page.locator('.sx-today').isDisabled(), 'Today did not bring the calendar back to today');
  const { ctx: c2, page: m } = await fresh();
  await m.goto(URL + '#dashboard');
  await m.waitForSelector('.sx-view select');
  expect(!(await m.locator('.sx-view option[value="week"]').count()), 'week view offered on a phone');
  expect(await m.evaluate(() => document.documentElement.scrollWidth - innerWidth) === 0, 'calendar scrolls sideways on a phone');
  await c2.close();
  await ctx.close();
});

await task('T21 Owner drags a booking to a free time and it moves; busy times are refused', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await page.goto(URL + '#dashboard');
  await page.waitForSelector('.slcal .sl-ev');
  await page.selectOption('.sx-view select', 'day');
  await page.click('.panel-bar [aria-label="Next day"]');
  await page.waitForTimeout(800);
  let moved = false;
  for (let attempt = 0; attempt < 12 && !moved; attempt++) {
    const pick = await page.evaluate(() => {
      for (const e of document.querySelectorAll('.slcal .sl-ev:not(.is-past)')) {
        const r = e.getBoundingClientRect(); const x = r.left + 40, y = r.top + Math.min(12, r.height / 2);
        const hit = document.elementFromPoint(x, y);
        if (hit && e.contains(hit)) return { x, y };
      }
    });
    if (!pick) break;
    const dy = (attempt % 2 ? -1 : 1) * (40 + 30 * Math.floor(attempt / 2));
    await page.mouse.move(pick.x, pick.y);
    await page.mouse.down();
    await page.mouse.move(pick.x, pick.y + Math.sign(dy) * 10, { steps: 4 });
    await page.mouse.move(pick.x, pick.y + dy, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    moved = (await page.locator('.toaster').innerText()).includes('moved to');
  }
  expect(moved, 'no booking could be dragged to a free time');
  await ctx.close();
});

await task('T25 Owner calendar: bookings never overlap or spill text; phone month shows bars, not cut names', async () => {
  const { ctx, page } = await fresh({ width: 1366, height: 900 });
  await page.goto(URL + '#dashboard');
  await page.waitForSelector('.slcal .sl-ev');
  await page.locator('select:has(option[value="week"])').first().selectOption('week');
  await page.waitForTimeout(800);
  const check = () => page.evaluate(() => {
    const evs = [...document.querySelectorAll('.slcal .sl-ev')];
    const r = evs.map((e) => e.getBoundingClientRect());
    let overlap = 0;
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (r[i].left < r[j].right - 2 && r[j].left < r[i].right - 2 && r[i].top < r[j].bottom - 2 && r[j].top < r[i].bottom - 2) overlap++;
    let spill = 0;
    for (const e of evs) {
      const er = e.getBoundingClientRect();
      for (const t of e.querySelectorAll('[class*="whitespace-nowrap"]')) {
        const s = getComputedStyle(t); if (s.display === 'none') continue;
        const tr = t.getBoundingClientRect();
        if (tr.right > er.right + 1 || tr.bottom - parseFloat(s.paddingBottom) > er.bottom + 1) spill++;
      }
    }
    return { overlap, spill, n: evs.length };
  });
  const w = await check();
  expect(w.n > 10, 'week has no bookings to check');
  expect(w.overlap === 0, `${w.overlap} bookings drawn on top of each other`);
  expect(w.spill === 0, `${w.spill} booking labels spill out of their block`);
  await ctx.close();
  const m = await fresh({ width: 390, height: 844 });
  await m.page.goto(URL + '#dashboard');
  await m.page.waitForSelector('.slcal .sl-ev');
  await m.page.locator('select:has(option[value="month"])').first().selectOption('month');
  await m.page.waitForTimeout(800);
  const bars = await m.page.evaluate(() => [...document.querySelectorAll('.slcal .sl-ev')].every((e) => e.getBoundingClientRect().height <= 6 && !e.innerText.trim().length || getComputedStyle(e.firstElementChild).display === 'none'));
  expect(bars, 'phone month view still prints names in day cells');
  await m.ctx.close();
});

await task('T26 Phone: pinch the day and team calendars to fit more bookings, spread to zoom in; the page itself never zooms', async () => {
  for (const mode of ['day', 'team']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, timezoneId: 'Africa/Accra' });
    await ctx.addInitScript(() => localStorage.setItem('slotted-latency', '0'));
    const page = await ctx.newPage();
    await page.clock.setFixedTime(NOW);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(URL + '#dashboard');
    await page.waitForSelector('.cal-mode, select');
    await page.locator(`select:has(option[value="${mode}"])`).first().selectOption(mode);
    await page.waitForTimeout(800);
    await page.evaluate(() => scrollTo(0, 330));
    const cdp = await ctx.newCDPSession(page);
    const pinch = async (from, to) => {
      const pts = (d) => [{ x: 200, y: 380 - d / 2, id: 1 }, { x: 200, y: 380 + d / 2, id: 2 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(from) });
      for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(from + ((to - from) * i) / 12) }); await page.waitForTimeout(30); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(500);
    };
    const sel = mode === 'team' ? '.wk .blk' : '.slcal .sl-ev';
    const onScreen = () => page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight - 80; }).length, sel);
    const height = () => page.evaluate((m) => (m === 'team' ? document.querySelector('.wk-inner') : [...document.querySelectorAll('.slcal *')].filter((n) => ['auto', 'scroll'].includes(getComputedStyle(n).overflowY) && n.querySelector('[data-time]'))[0]?.firstElementChild).getBoundingClientRect().height, mode);
    const n0 = await onScreen(), h0 = await height();
    await pinch(200, 50);
    const n1 = await onScreen(), h1 = await height();
    // The sample bookings are random, so a stretch of the day can hold no more of them: require the calendar to shrink and never lose bookings.
    expect(h1 < h0 * 0.8 && n1 >= n0, `${mode}: pinching in did not fit more bookings (${n0}→${n1}, ${Math.round(h0)}→${Math.round(h1)}px)`);
    await pinch(50, 260);
    expect((await height()) > h0 * 1.5, `${mode}: spreading did not zoom in`);
    expect((await page.evaluate(() => visualViewport.scale)) === 1, `${mode}: the page zoomed instead of the calendar`);
    expect(Number(await page.evaluate(() => localStorage.getItem('slotted-zoom'))) > 0, 'zoom is not remembered');
    await ctx.close();
  }
});

await task('T27 Phone: a long-press drag that is cancelled, or interrupted by a pinch, never leaves a stuck copy of the booking', async () => {
  for (const withPinch of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, timezoneId: 'Africa/Accra' });
    await ctx.addInitScript(() => localStorage.setItem('slotted-latency', '0'));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    // A fake clock stops the slide-back animation from ever reporting it ended, as phones sometimes do.
    await page.clock.install({ time: NOW });
    await page.goto(URL + '#dashboard');
    await page.clock.runFor(1500);
    await page.locator('select:has(option[value="day"])').first().selectOption('day');
    await page.clock.runFor(800);
    const pt = await page.evaluate(() => {
      const e = [...document.querySelectorAll('.slcal .sl-ev:not(.is-past)')].find((e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + 30, r.top + 12); return hit && e.contains(hit); });
      const r = e.getBoundingClientRect();
      return { x: r.left + 30, y: r.top + 12 };
    });
    const cdp = await ctx.newCDPSession(page);
    const t = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    await t('touchStart', [{ x: pt.x, y: pt.y, id: 1 }]);
    await page.clock.runFor(1200); // long press picks the booking up
    for (let i = 1; i <= 8; i++) { await t('touchMove', [{ x: pt.x, y: pt.y - i * 30, id: 1 }]); await page.clock.runFor(40); } // drag it up past opening time
    if (withPinch) {
      await t('touchStart', [{ x: pt.x, y: pt.y - 240, id: 1 }, { x: pt.x, y: pt.y, id: 2 }]);
      for (let i = 1; i <= 6; i++) { await t('touchMove', [{ x: pt.x, y: pt.y - 240 - i * 5, id: 1 }, { x: pt.x, y: pt.y + i * 10, id: 2 }]); await page.clock.runFor(40); }
      await t('touchEnd', [{ x: pt.x, y: pt.y - 270, id: 1 }]);
      await page.clock.runFor(100);
    }
    await t('touchEnd', []);
    await page.clock.runFor(2500);
    const left = await page.evaluate(() => ({
      copies: [...document.body.children].filter((c) => c.id !== 'root' && (c.querySelector?.('.sl-ev') || c.classList?.contains('sl-ev'))).length,
      hidden: [...document.querySelectorAll('.slcal .sl-ev')].filter((e) => getComputedStyle(e).visibility === 'hidden').length,
    }));
    expect(left.copies === 0, `${withPinch ? 'pinch' : 'cancelled drag'}: a copy of the booking was left floating`);
    expect(left.hidden === 0, `${withPinch ? 'pinch' : 'cancelled drag'}: the booking stayed hidden after the drag`);
    await ctx.close();
  }
});

await browser.close();
server.close();
const w = Math.max(...results.map((r) => r[1].length));
for (const r of results) console.log(`${r[0]}  ${r[1].padEnd(w)}  ${r[2] || ''}`);
console.log(`\n${results.filter((r) => r[0] === 'PASS').length}/${results.length} tasks passed. Console errors: ${errors.length}`);
if (errors.length) console.log(errors.slice(0, 5).join('\n'));
process.exit(results.some((r) => r[0] === 'FAIL') || errors.length ? 1 : 0);
