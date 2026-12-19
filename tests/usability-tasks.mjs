// Scripted usability tasks. Each task is something a real client or owner does;
// the checks are the feedback, error-prevention and recovery behaviour the
// HCI review asks for. Run after every change:  node tests/usability-tasks.mjs
//
// The clock is frozen to a weekday morning in Accra so results are repeatable.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
// Serve the built page over http like a real site. (Opened straight from disk,
// Chromium does not reliably keep localStorage across reloads or share it between tabs.)
const dist = path.join(here, '..', 'dist');
const html = readFileSync(path.join(dist, 'index.html'));
const adminHtml = readFileSync(path.join(dist, 'admin', 'index.html'));
const types = { '.avif': 'image/avif', '.webp': 'image/webp', '.mp4': 'video/mp4' };
// The booking site, Rose's admin at /admin/, and the studio's photos and film beside them.
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new globalThis.URL(req.url, 'http://x').pathname);
  const file = path.join(dist, pathname);
  const type = types[path.extname(file)];
  if (type && file.startsWith(dist) && existsSync(file)) { res.writeHead(200, { 'content-type': type }); res.end(readFileSync(file)); return; }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(pathname.startsWith('/admin/') ? adminHtml : html);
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
    results.push(["FAIL", name, e.message.split("\n").slice(0,6).join(" | ")]);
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
  await page.click('.welcome-menu');
  await page.click('dialog.site-nav button:has-text("Book an appointment")');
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
const saved = (page, client) => page.evaluate((c) => JSON.parse(localStorage.getItem('slotted-demo-v5')).bookings.find((b) => b.client === c), client);

await task('C1 Client books from the welcome page; the request reaches her admin', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await startBooking(page);
  await page.click('form.form button[type=submit]');
  expect(await page.locator('h1:has-text("Request sent")').count() === 0, 'sent without a name, phone and the policies tick');
  await send(page, 'Adzo Testa', '024 555 1234');
  await page.waitForSelector('h1:has-text("Request sent")');
  const code = (await page.textContent('.ticket .tracking-widest')).trim();
  const b = await saved(page, 'Adzo Testa');
  expect(b && b.code === code && b.status === 'pending', `booking was not saved to her store: ${JSON.stringify(b && { c: b.code, s: b.status })} vs ${code}`);
  await page.goto(URL + 'admin/');
  await page.waitForSelector('.mine-list > li:has-text("Adzo Testa")');
  await ctx.close();
});

await task('C2 Customise: shape and add-ons add up, and the booking keeps them', async () => {
  const { ctx, page } = await fresh();
  await page.goto(URL + '#book');
  await page.click('.booking-service:has-text("Long")');
  const total = async () => (await page.locator('.dialog-foot strong').innerText()).trim();
  expect((await total()) === 'GH₵180', 'base total should be the service price');
  await page.click('dialog.sheet .shape-tile:has-text("Stiletto")');
  await page.waitForSelector('dialog.sheet .shape-view img'); // the photo pops up over the sheet
  await page.click('dialog.sheet .shape-view'); // tap anywhere to close it
  await page.waitForSelector('dialog.sheet .shape-view', { state: 'detached' });
  await page.check('label.addon:has-text("Chrome") input');
  await page.check('label.addon:has-text("French tips") input');
  expect((await total()) === 'GH₵265', `total should be 180 + 10 + 25 + 50, got ${await total()}`);
  await page.uncheck('label.addon:has-text("French tips") input');
  expect((await total()) === 'GH₵215', 'removing an add-on should take its price off');
  await page.check('label.addon:has-text("Cat-eye") input');
  expect((await total()) === 'GH₵220', 'Cat-eye on one finger should add GH₵5');
  await page.click('button[aria-label="More nails for Cat-eye"]');
  await page.click('button[aria-label="More nails for Cat-eye"]');
  expect((await total()) === 'GH₵230', `Cat-eye on three fingers should add GH₵15, got ${await total()}`);
  await page.check('label.addon:has-text("3D flower") input');
  expect((await total()) === 'GH₵250', '3D flower is GH₵20 for 2 fingers');
  await page.click('button[aria-label="More nails for 3D flower"]');
  expect((await total()) === 'GH₵270', `3D flower on four fingers should add GH₵40, got ${await total()}`);
  await page.click('dialog.sheet .dialog-foot .btn.primary');
  await page.waitForSelector('.time-period .chip');
  expect(await page.locator('.dock .btn.primary').isDisabled(), 'could continue without a time');
  await page.click('.time-period .chip >> nth=0');
  await page.click('.dock .btn.primary');
  await send(page, 'Elikem Testa', '0241234567');
  await page.waitForSelector('h1:has-text("Request sent")');
  const b = await saved(page, 'Elikem Testa');
  expect(b.total === 270 && b.extras === 'Stiletto shape, Chrome, Cat-eye (3 nails), 3D flower (4 nails)', `booking did not keep the extras: ${b.total} ${b.extras}`);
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

await task('C4 Ticket: a #t- link opens it, and cancelling takes it off her requests', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  await startBooking(page);
  await send(page, 'Abla Testa', '0551112222');
  await page.waitForSelector('h1:has-text("Request sent")');
  const code = (await page.textContent('.ticket .tracking-widest')).trim();
  await page.goto(URL + '#t-' + code);
  await page.waitForSelector(`.ticket:has-text("${code}")`);
  await page.click('button.quiet:has-text("Cancel booking")');
  await page.click('dialog button:has-text("Yes, cancel")');
  await page.waitForSelector('h1:has-text("Booking cancelled")');
  expect((await saved(page, 'Abla Testa')).status === 'cancelled', 'cancel did not reach her store');
  await page.goto(URL + 'admin/');
  await page.waitForSelector('.mine-tabs');
  expect(await page.locator('.mine-list > li:has-text("Abla Testa")').count() === 0, 'a cancelled request still shows in her admin');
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
  // The waitlist is kept and reaches her admin, under Requests.
  const w = await page.evaluate(() => JSON.parse(localStorage.getItem('slotted-demo-v5')).waitlist);
  expect(w.length === 1 && w[0].client === 'Esi Testa' && w[0].phone === '233240000000', 'waitlist entry was not saved');
  await page.goto(URL + 'admin/');
  const card = page.locator('.mine-section:has(#wait-h) .mine-card:has-text("Esi Testa")');
  await card.waitFor();
  expect((await card.locator('a.mine-btn').getAttribute('href')).includes('wa.me/233240000000'), 'Offer a time should open WhatsApp to the client');
  await ctx.close();
});

await task('C6 Book a look and the gallery are hidden for now: no looks on the booking page, and #gallery opens the welcome page', async () => {
  const { ctx, page } = await fresh();
  await page.goto(URL + '#book');
  await page.waitForSelector('.booking-service-list');
  expect(await page.locator('.looks, .look-card').count() === 0, 'the looks section should be hidden');
  await page.goto(URL + '#gallery');
  await page.waitForTimeout(300);
  expect(await page.locator('.gallery-grid').count() === 0, 'the gallery page should be hidden');
  await ctx.close();
});

await task('C6b How booking works: after the menu, with no deposit, and the transport policy one tap away', async () => {
  const { ctx, page } = await fresh();
  await page.goto(URL + '#book');
  await page.waitForSelector('.booking-service-list');
  expect(await page.locator('nav.tabbar').count() === 0, 'there should be no bottom bar');
  expect(await page.locator('.before-book').count() === 0, 'Before you book should be gone from the menu');
  const order = await page.evaluate(() => ['.home-how', '.booking-service-list'].map((q) => document.querySelector(q).getBoundingClientRect().top));
  expect(order[1] < order[0], 'How booking works should come after the services');
  expect(!(await page.textContent('.home-how')).includes('deposit'), 'the old deposit step should be gone');
  expect((await page.textContent('.home-how')).includes('Transport'), 'the transport step should be there');
  expect(await page.locator('.menu-note').count() === 0, 'the note under the menu should be gone');
  expect(await page.locator('.home-how button:has-text("Studio policies")').count() === 0, 'the Studio policies button should be gone');
  expect((await page.textContent('.home-how')).includes('Bubuashie, Accents and Arts'), 'the transport step should name the starting point');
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
  await page.waitForSelector('.after-steps');
  expect((await page.evaluate(() => location.hash)).startsWith('#t-'), 'the address should be the ticket link');
  expect((await page.textContent('.ticket')).includes('Shape'), 'the ticket should show the shape and add-ons');
  expect((await page.textContent('.after-steps')).includes('Transport') && !(await page.textContent('.after-steps')).includes('deposit'), 'next steps should explain transport, with no deposit');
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

await task('C7 Client and admin are separate pages: the old #mine forwards, and neither carries the other', async () => {
  const { ctx, page } = await fresh({ width: 390, height: 844 });
  expect(!/signin-card|mine-tabs|Welcome back/.test(html.toString()), 'the booking page still carries the admin');
  expect(!/booking-service|welcome-hero/.test(adminHtml.toString()), 'the admin carries the booking site');
  expect(adminHtml.toString().includes('name="robots" content="noindex'), 'the admin should not be indexed by search engines');
  expect(/og:image" content="https:\/\/[^"]+\/og\.jpg/.test(html.toString()) && html.toString().includes('href="/favicon-32.png"'), 'the booking page should have its icon and link preview');
  expect(adminHtml.toString().includes('href="/admin/favicon-32.png"') && !adminHtml.toString().includes('og:image'), 'the admin should have its own icon and no link preview');
  await page.goto(URL + '#mine');
  await page.waitForURL('**/admin/');
  await page.waitForSelector('.mine-tabs');
  await page.goto(URL + '#mine-upcoming');
  await page.waitForURL('**/admin/#upcoming');
  expect(await page.getAttribute('.mine-tabs button:has-text("Upcoming")', 'aria-selected') === 'true', 'the Upcoming tab should open');
  await page.click('.mine-avatar');
  await page.click('[role=menuitem]:has-text("View booking page")');
  await page.waitForSelector('main.welcome');
  expect(new globalThis.URL(page.url()).pathname === '/', 'Booking page should go back to the site');
  // Clients see no way into the admin: no footer sign-in, no menu link. Rose opens /admin/ directly.
  expect(await page.locator('.foot-owner').count() === 0, 'the footer should not show Owner sign-in');
  await page.click('.welcome-menu');
  expect(await page.locator('.site-nav button:has-text("Owner")').count() === 0, 'the menu should not link to the admin');
  await ctx.close();
});

await task('C8 Only Haizel Luxe Studio: every other address opens her welcome page', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  for (const h of ['', '#haizel-luxe-studio', '#home', '#kofi-cuts', '#anything']) {
    await page.goto(URL + h);
    await page.waitForSelector('main.welcome .welcome-discover');
  }
  // The welcome photo: one Book now that opens the menu; Discover scrolls to the recent sets; the menu closes with Escape;
  // her base is a map link in the transport note and the footer, not on the photo.
  await page.goto(URL);
  expect(!(await page.textContent('.welcome-copy')).includes('Across Accra'), 'the place line was removed at Rose\'s request');
  expect(await page.locator('.welcome-hero a').count() === 0, 'no map link on the photo');
  const maps = await page.locator('a[href*="google.com/maps"]').evaluateAll(as => as.map(a => a.target));
  expect(maps.length === 2 && maps.every(t => t === '_blank'), `map links in the transport note and footer, got ${maps.length}`);
  await page.click('.welcome-book');
  await page.waitForSelector('.home-menu .booking-service');
  await page.goto(URL);
  await page.click('.welcome-discover');
  await page.waitForFunction(() => Math.abs(document.getElementById('work').getBoundingClientRect().top) < 4);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('.welcome-menu');
  await page.waitForSelector('dialog.site-nav[open]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog.site-nav', { state: 'detached' });
  await ctx.close();
});

await task('A1 Admin: Rose confirms a request, gets the WhatsApp message, and can undo a decline', async () => {
  const { ctx, page } = await fresh({ width: 390, height: 844 });
  await startBooking(page);
  await send(page, 'Akos Testa', '0241112222');
  await page.waitForSelector('h1:has-text("Request sent")');
  await page.goto(URL + '#book');
  await page.goto(URL);
  await startBooking(page, 0, 1);
  await send(page, 'Efua Testa', '0243334444');
  await page.waitForSelector('h1:has-text("Request sent")');
  await page.goto(URL + 'admin/');
  const akos = page.locator('.mine-list > li:has-text("Akos Testa")');
  await akos.locator('button[aria-label^="Confirm"]').click();
  await akos.locator('text=Confirmed.').waitFor();
  expect((await akos.locator('a.mine-btn.primary').getAttribute('href')).includes('wa.me/233241112222'), 'the WhatsApp follow-up should go to the client');
  expect((await saved(page, 'Akos Testa')).status === 'confirmed', 'confirm did not save');
  const efua = page.locator('.mine-list > li:has-text("Efua Testa")');
  await efua.locator('button[aria-label^="Decline"]').click();
  await efua.locator('button:has-text("Undo")').click();
  await efua.locator('button[aria-label^="Confirm"]').waitFor();
  expect((await saved(page, 'Efua Testa')).status === 'pending', 'undo did not put the request back');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the admin scrolls sideways on a phone');
  await ctx.close();
});

await task('A2 Admin: status cards, a request arriving, the profile menu and client search', async () => {
  const { ctx, page } = await fresh({ width: 390, height: 844 });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await startBooking(page);
  await send(page, 'Akos Testa', '0241112222');
  await page.waitForSelector('h1:has-text("Request sent")');
  await page.goto(URL + 'admin/');
  const wait = page.locator('.mine-banner.has-wait');
  await wait.locator('text=Oldest sent').waitFor();
  const count = async () => Number((await wait.locator('strong').innerText()).match(/\d+/)[0]);
  const before = await count();
  expect(!(await page.locator('.mine-new').count()), 'nothing is new when the page opens');
  // A second request sent from another tab shows up as new without a reload.
  const other = await ctx.newPage();
  await other.clock.setFixedTime(NOW);
  await other.goto(URL);
  await startBooking(other, 0, 1);
  await send(other, 'Efua Testa', '0243334444');
  await other.waitForSelector('h1:has-text("Request sent")');
  await other.close();
  await wait.locator('.mine-new:has-text("1 new")').waitFor();
  expect((await count()) === before + 1, 'the new request should add to the count');
  expect(await page.locator('.mine-req:has-text("Efua Testa") .mine-new').count() === 1, 'the new request should be marked in the list');
  await page.click('.mine-tabs button:has-text("Upcoming")');
  expect(!(await page.locator('.mine-banner').count()), 'the summary banner shows on Requests only');
  await page.click('.mine-tabs button:has-text("Requests")');
  await wait.waitFor();
  expect(await page.getAttribute('.mine-tabs button:has-text("Requests")', 'aria-selected') === 'true', 'the Requests tab should open');
  expect(!(await page.locator('.mine-banner .mine-new').count()), 'opening Requests should clear the new tag');
  // Profile menu: opens, closes with Escape, copies the booking link.
  await page.click('.mine-avatar');
  await page.waitForSelector('[role=menu]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('[role=menu]', { state: 'detached' });
  expect(await page.evaluate(() => document.activeElement?.classList.contains('mine-avatar')), 'focus should go back to the avatar');
  await page.click('.mine-avatar');
  await page.click('[role=menuitem]:has-text("Copy booking link")');
  await page.waitForSelector('text=Paste it in WhatsApp or your bio.');
  expect((await page.evaluate(() => navigator.clipboard.readText())) === URL, 'the copied link should be the booking page');
  await page.click('.mine-scrim', { position: { x: 20, y: 600 } });
  await page.waitForSelector('[role=menu]', { state: 'detached' });
  // Search by name, by phone in another format, and with no match.
  const search = page.getByRole('searchbox', { name: 'Search clients by name or phone' });
  await search.fill('akos tes');
  await page.locator('.mine-client:has-text("Akos Testa")').waitFor();
  expect(await page.locator('.mine-client').count() === 1, 'one client should match "akos tes"');
  expect(await page.locator('.mine-client mark').innerText() === 'Akos Tes', 'the match should be marked');
  await search.fill('+233 24 333');
  await page.locator('.mine-client:has-text("Efua Testa")').waitFor();
  await search.fill('zzz');
  await page.waitForSelector('text=No clients match');
  await page.click('button[aria-label="Clear search"]');
  await page.locator('.mine-banner.has-wait').waitFor();
  await page.keyboard.press('/');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('type') === 'search'), '"/" should focus search');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the admin scrolls sideways on a phone');
  await ctx.close();
});

await browser.close();
server.close();
const w = Math.max(...results.map((r) => r[1].length));
for (const r of results) console.log(`${r[0]}  ${r[1].padEnd(w)}  ${r[2] || ''}`);
console.log(`\n${results.filter((r) => r[0] === 'PASS').length}/${results.length} tasks passed. Console errors: ${errors.length}`);
if (errors.length) console.log(errors.slice(0, 5).join('\n'));
process.exit(results.some((r) => r[0] === 'FAIL') || errors.length ? 1 : 0);
