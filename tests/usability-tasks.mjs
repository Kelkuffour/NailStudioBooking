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
// Her booking flow: studio page → service (+ options) → time → review and send.
async function startBooking(page, svcIndex = 0, slotIndex = 0) {
  await page.goto(URL); // her link opens the welcome page; Book now starts the flow
  await page.click('.wl-btn');
  await page.click('.fl-bar .fl-cta');
  await page.click(`.fl-card-btn >> nth=${svcIndex}`);
  await page.click('.opt-foot .fl-cta');
  await page.waitForSelector('.fl-bar.is-up');
  await page.click('.fl-bar.is-up .fl-cta');
  await page.waitForSelector('.slot');
  await page.click(`.slot >> nth=${slotIndex}`);
  await page.click('.fl-bar.is-up .fl-cta');
  await page.waitForSelector('#f-name');
}
async function send(page, name, phone) {
  await page.fill('#f-name', name);
  await page.fill('#f-phone', phone);
  await page.check('#f-agree');
  await page.click('.fl-form button[type=submit]');
}

await task('T1 Client books a time, with validation and a confirmation', async () => {
  const { ctx, page } = await fresh();
  await startBooking(page);
  await page.click('.fl-form button[type=submit]');
  expect(await page.locator('#e-name').isVisible(), 'name error not shown');
  expect(await page.evaluate(() => document.activeElement?.id) === 'f-name', 'focus did not move to the first invalid field');
  await page.fill('#f-name', 'Ama Mensah');
  await page.fill('#f-phone', '+233 24 555 1234');
  expect((await page.inputValue('#f-phone')) === '024 555 1234', 'pasted international number was not normalised');
  await page.check('#f-agree');
  await page.click('.fl-form button[type=submit]');
  expect(await page.locator('.fl-form button[aria-busy=true]').count() === 1, 'no loading state on submit');
  await page.waitForSelector('.print-scrim', { timeout: 3000 });
  expect((await page.textContent('.print-lead')).includes('Request sent'), 'no confirmation message');
  await page.click('.print-actions .btn-ghost');
  await page.waitForSelector('.upcoming');
  await ctx.close();
});

await task('T2 Returning client finds their details filled in', async () => {
  const { ctx, page } = await fresh();
  await startBooking(page);
  await send(page, 'Kojo Addo', '0201234567');
  await page.waitForSelector('.print-scrim');
  await page.click('.print-actions .btn-ghost');
  await startBooking(page, 1, 1);
  expect((await page.inputValue('#f-name')) === 'Kojo Addo', 'name not remembered');
  expect((await page.inputValue('#f-phone')) === '020 123 4567', 'phone not remembered');
  await ctx.close();
});

await task('T3 Two clients race for one slot: the second is told and recovers', async () => {
  const { ctx, page } = await fresh();
  await startBooking(page);
  const chosen = await page.textContent('.fl-sum-when');
  const other = await ctx.newPage();
  await other.clock.setFixedTime(NOW);
  await startBooking(other);
  expect((await other.textContent('.fl-sum-when')) === chosen, 'setup: both pages should pick the same time');
  await send(other, 'Esi Owusu', '0244000111');
  await other.waitForSelector('.print-scrim');
  // The demo's re-check reads the latest saved bookings; the real app's database transaction is the guarantee.
  await send(page, 'Yaw Darko', '0244000222');
  await page.waitForSelector('.alert', { timeout: 3000 });
  await page.click('.alert .btn');
  await page.waitForSelector('.fl-title:has-text("Select a time")', { timeout: 2000 });
  expect(await page.locator('.slot.is-on').count() === 0, 'stale slot still selected');
  expect(await page.locator('.fl-bar.is-up .fl-cta').isDisabled(), 'could continue without a new time');
  await ctx.close();
});

await task('T4 Client cancels from the ticket and can undo', async () => {
  const { ctx, page } = await fresh();
  await startBooking(page);
  await send(page, 'Abena Badu', '0551112222');
  await page.waitForSelector('.print-scrim');
  await page.click('.print-actions .btn-ghost');
  await page.click('.upcoming');
  await page.click('text=Cancel this booking');
  await page.click('text=Yes, cancel it');
  await page.waitForSelector('.stamp-cancelled');
  await page.click('.toast-act:has-text("Undo")');
  await page.waitForSelector('.stamp-pending');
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

await task('T9 Offline: client is told, and sending is held back', async () => {
  const { ctx, page } = await fresh();
  await startBooking(page);
  await ctx.setOffline(true);
  await page.waitForSelector('.offline');
  expect(await page.locator('.fl-form button[type=submit]').isDisabled(), 'send button still active offline');
  await ctx.setOffline(false);
  await page.waitForSelector('.offline', { state: 'detached' });
  expect(!(await page.locator('.fl-form button[type=submit]').isDisabled()), 'send button did not recover');
  await ctx.close();
});

await task('T10 Keyboard: the options panel keeps focus inside, Escape closes it and returns focus', async () => {
  const { ctx, page } = await fresh();
  await page.goto(URL + '#book');
  await page.click('.fl-bar .fl-cta');
  await page.focus('.fl-card-btn >> nth=0');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.opt-foot');
  for (let i = 0; i < 30; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('.sheet')), 'focus escaped the panel');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.sheet', { state: 'detached' });
  expect(await page.evaluate(() => document.activeElement?.classList.contains('fl-card-btn')), 'focus did not return to the service');
  await ctx.close();
});

await task('T11 Only Haizel Luxe Studio: other addresses open her page; her dashboard has no business switcher', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 });
  for (const h of ['', '#haizel-luxe-studio', '#home', '#kofi-cuts', '#adjoa-braids', '#anything']) {
    await page.goto(URL + h);
    await page.waitForSelector('.wl-name');
    expect((await page.textContent('.wl-name')) === 'Haizel Luxe Studio', `${h || 'the plain link'} did not open her page`);
  }
  await page.goto(URL + '#dashboard');
  await page.waitForSelector('.slcal .sl-ev');
  expect(await page.locator('#biz-pick, select.biz-pick').count() === 0, 'dashboard still offers other businesses');
  expect((await page.textContent('.biz-fixed')) === 'Haizel Luxe Studio', 'dashboard is not hers');
  expect((await page.getAttribute('.rail-book', 'href')) === '#haizel-luxe-studio', 'menu should lead to her booking page');
  expect(await page.locator('.topbar').count() === 0, 'the dashboard should have no top bar');
  expect(await page.locator('.rail .tb-mode').count() === 1 && await page.locator('.rail .rail-sim').count() === 1, 'mode switch and demo button should be in the side menu');
  expect(await page.evaluate(() => !/Kofi|Adjoa|Akua|Slotted home/.test(document.body.innerText)), 'another business shows on her dashboard');
  await ctx.close();
});

await task('T11b Welcome page: her link opens a photo page with Book now, which leads into the flow; back returns', async () => {
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const { ctx, page } = await fresh(vp);
    await page.goto(URL);
    await page.waitForSelector('.wl-btn');
    expect(await page.locator('nav, .nav, .fl-top').count() === 0, 'welcome page should have no navbar');
    expect((await page.textContent('h1')) === 'Haizel Luxe Studio', 'welcome page should name her');
    const b = await page.locator('.wl-btn').boundingBox();
    expect(b && b.y + b.height <= vp.height && b.height >= 44, 'Book now should be on screen and easy to tap');
    await page.click('.wl-btn');
    await page.waitForSelector('.fl-name');
    expect((await page.evaluate(() => location.hash)) === '#book', 'Book now should open the flow');
    await page.goBack();
    await page.waitForSelector('.wl-btn');
    await page.goto(URL + '#t-NOPE');
    expect(await page.locator('.wl').count() === 0, 'ticket links should skip the welcome page');
    await ctx.close();
  }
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

await task('T15 Loading: skeleton waits 300 ms, is announced, matches layout, then never shows again for cached data', async () => {
  const { ctx, page } = await fresh({ width: 390, height: 844 }, 1500);
  // Timed inside the page: when the skeleton is laid out, and when it becomes visible.
  await ctx.addInitScript(() => {
    const w = (window.__sk = {});
    new MutationObserver(() => {
      const f = document.querySelector('.sk-frame');
      if (f && w.attached === undefined) w.attached = performance.now();
      if (f && f.classList.contains('is-visible') && w.shown === undefined) w.shown = performance.now();
    }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  await page.goto(URL + '#book');
  await page.waitForSelector('.sk-frame.is-visible', { state: 'attached' });
  const gap = await page.evaluate(() => window.__sk.shown - window.__sk.attached);
  expect(gap >= 290, `skeleton flashed before 300 ms (after ${Math.round(gap)} ms)`);
  expect((await page.evaluate(() => getComputedStyle(document.querySelector('.sk-frame')).visibility)) === 'visible', 'skeleton not shown for a slow load');
  expect(await page.locator('[aria-busy="true"]').count() === 1, 'loading container not marked busy');
  expect((await page.locator('[aria-busy="true"] [role=status]').textContent()) === 'Loading booking page', 'no loading announcement');
  expect(await page.evaluate(() => [...document.querySelectorAll('.sk, .sk-text')].every((e) => e.closest('[aria-hidden="true"]'))), 'skeleton shapes not hidden from screen readers');
  const skTop = await page.evaluate(() => document.querySelector('.fl-h2').getBoundingClientRect().top);
  await page.waitForSelector('.fl-card-name:not(:has(.sk-text))', { timeout: 3000 });
  const realTop = await page.evaluate(() => document.querySelector('.fl-h2').getBoundingClientRect().top);
  expect(Math.abs(skTop - realTop) <= 2, `content jumped ${Math.round(realTop - skTop)}px when data arrived`);
  expect(await page.locator('[aria-busy="true"]').count() === 0, 'still marked busy after loading');
  await page.evaluate(() => (location.hash = 'dashboard'));
  await page.waitForTimeout(100);
  await page.evaluate(() => (location.hash = 'book'));
  await page.waitForSelector('.fl-name');
  expect(await page.locator('.sk-frame').count() === 0, 'skeleton shown again for cached data');
  await ctx.close();
});

await task('T15b Free times load per day: skeleton pills, Continue held back, then the times; a loaded day is instant', async () => {
  const { ctx, page } = await fresh({ width: 390, height: 844 }, 1200);
  await page.goto(URL + '#book');
  await page.waitForSelector('.fl-card-name:not(:has(.sk-text))', { timeout: 4000 });
  await page.click('.fl-bar .fl-cta');
  await page.click('.fl-card-btn >> nth=0');
  await page.click('.opt-foot .fl-cta');
  await page.waitForSelector('.fl-bar.is-up');
  await page.click('.fl-bar.is-up .fl-cta');
  await page.waitForSelector('.slot', { timeout: 4000 });
  const first = await page.getAttribute('.day.is-on', 'aria-label');
  await page.click('.day:not([disabled]):not(.is-on) >> nth=1');
  await page.waitForTimeout(500);
  expect(await page.locator('.fl-slots .sk-slot').count() > 0, 'no skeleton while a new day loads');
  expect((await page.locator('.fl-slots [role=status]').textContent()).startsWith('Loading free times'), 'loading not announced');
  expect(await page.locator('.fl-bar.is-up .fl-cta').isDisabled(), 'Continue active while times load');
  await page.waitForSelector('.slot', { timeout: 4000 });
  await page.click(`.day[aria-label="${first}"]`);
  await page.waitForTimeout(50);
  expect(await page.locator('.slot').count() > 0 && (await page.locator('.fl-slots .sk-slot').count()) === 0, 'a day already loaded showed a skeleton again');
  await ctx.close();
});

await task('T16 Loading fails offline: clear error with retry, then recovers', async () => {
  const { ctx, page } = await fresh({ width: 1440, height: 900 }, 600);
  await page.goto(URL + '#book');
  await page.waitForSelector('.fl-card-name:not(:has(.sk-text))', { timeout: 3000 });
  await ctx.setOffline(true);
  await page.evaluate(() => (location.hash = 'dashboard')); // in-app navigation while offline
  await page.waitForSelector('.load-error', { timeout: 3000 });
  expect(await page.locator('.sk-frame').count() === 0, 'skeleton left on screen after failure');
  await ctx.setOffline(false);
  await page.click('.load-error button');
  await page.waitForSelector('.slcal .sl-ev', { timeout: 3000 });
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

await task('T22 Her booking flow: shape and designs add up; must tick the policies; booking keeps the extras', async () => {
  const { ctx, page } = await fresh();
  await page.goto(URL + '#book');
  expect(await page.locator('.demo-bar').isVisible(), 'demo notice is missing');
  expect((await page.locator('.fl-home .fl-h3').allInnerTexts()).map((t) => t.toLowerCase()).join('|') === 'application|stick-ons', 'services are not grouped as on her price list');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.fl')).backgroundColor) === 'rgb(255, 255, 255)', 'page should be white');
  await page.click('.fl-bar .fl-cta');
  await page.waitForSelector('.fl-title:has-text("Select a service")');
  await page.click('.fl-card-btn:has-text("Long") >> nth=0');
  await page.waitForSelector('.opt-foot');
  const total = async () => (await page.locator('.opt-total b').innerText()).trim();
  expect((await total()) === 'GH₵170', 'base total should be the service price');
  await page.click('.opt-row:has-text("Stiletto")');
  await page.click('.opt-row:has-text("Chrome")');
  await page.click('.opt-row:has-text("French tips")');
  expect((await total()) === 'GH₵240', `total should be 170 + 10 + 30 + 30, got ${await total()}`);
  await page.click('.opt-row:has-text("French tips")');
  expect((await total()) === 'GH₵210', 'removing an add-on should take its price off');
  await page.click('.opt-foot .fl-cta');
  await page.waitForTimeout(400);
  expect((await page.locator('.fl-bar.is-up').innerText()).includes('GH₵210'), 'running total is not in the bottom bar');
  await page.click('.fl-bar.is-up .fl-cta');
  await page.waitForSelector('.slot');
  expect(await page.locator('.fl-bar.is-up .fl-cta').isDisabled(), 'could continue without a time');
  await page.click('.slot >> nth=0');
  await page.goBack();
  await page.waitForSelector('.fl-title:has-text("Select a service")');
  await page.goForward();
  await page.waitForSelector('.fl-title:has-text("Select a time")');
  await page.click('.slot >> nth=0');
  await page.click('.fl-bar.is-up .fl-cta');
  await page.waitForSelector('#f-name');
  const sum = await page.locator('.fl-sum').innerText();
  expect(sum.includes('GH₵50') && sum.includes('GH₵160'), 'deposit split is missing');
  await page.fill('#f-name', 'Esi Ofori');
  await page.fill('#f-phone', '0241234567');
  expect((await page.locator('.policies li').count()) === 6, 'all six policies should show before confirming');
  await page.click('.fl-form button[type=submit]');
  await page.waitForTimeout(200);
  expect(await page.locator('#e-agree').isVisible(), 'booking went ahead without the policies tick');
  expect(await page.evaluate(() => document.activeElement?.id) === 'f-agree', 'focus did not move to the tick box');
  await page.check('#f-agree');
  await page.click('.fl-form button[type=submit]');
  await page.waitForSelector('.print-lead');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('slotted-demo-v4')).bookings.find((b) => b.client === 'Esi Ofori'));
  expect(saved && saved.total === 210 && saved.extras === 'stiletto shape, chrome', `booking did not keep the extras: ${JSON.stringify(saved && { t: saved.total, e: saved.extras })}`);
  expect(saved.end - saved.start === (120 + 10) * 60000, 'designs should add their time to the appointment');
  expect((await page.locator('.print-actions a[href*="wa.me"]').count()) === 0, 'demo opened a real WhatsApp link');
  await page.click('.print-actions .btn-ghost');
  await page.waitForSelector('.fl-hero');
  await ctx.close();
});

await task('T24 Booking day strip: the chosen day is never under the faded edge, and picking a day does not scroll the page', async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 860 }]) {
    const { ctx, page } = await fresh(viewport);
    await page.goto(URL + '#book');
    await page.click('.fl-bar .fl-cta');
    await page.click('.fl-card-btn >> nth=2');
    await page.click('.opt-foot .fl-cta');
    await page.waitForTimeout(300);
    await page.click('.fl-bar.is-up .fl-cta');
    await page.waitForSelector('.slot');
    const faded = () => page.evaluate(() => {
      const s = document.querySelector('.day-strip'); const d = s.querySelector('.day.is-on');
      const sr = s.getBoundingClientRect(), dr = d.getBoundingClientRect();
      return (s.classList.contains('fade-l') && dr.left < sr.left + 48) || (s.classList.contains('fade-r') && dr.right > sr.right - 48);
    });
    expect(!(await faded()), `first day is faded at ${viewport.width}px`);
    await page.click('.day-strip-wrap .icon-btn >> nth=1');
    await page.waitForTimeout(500);
    const y = await page.evaluate(() => scrollY);
    for (const i of [5, 0]) {
      await page.click(`.day:not([disabled]) >> nth=${i}`);
      await page.waitForTimeout(600);
      expect(!(await faded()), `chosen day ${i} is faded at ${viewport.width}px`);
    }
    expect(Math.abs((await page.evaluate(() => scrollY)) - y) < 2, 'picking a day scrolled the page');
    await ctx.close();
  }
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
    expect(h1 < h0 * 0.8 && n1 > n0, `${mode}: pinching in did not fit more bookings (${n0}→${n1}, ${Math.round(h0)}→${Math.round(h1)}px)`);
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
