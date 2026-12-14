// Numbers for Rose's Insights tab, worked out from the bookings the page already has.
// Pure: same bookings, period and clock in, same numbers out. Accra runs on UTC, so days are UTC days.
import { BUSINESSES, type Booking, type WaitEntry } from '../data';
import { nationalDigits } from '../lib/phone';

export const BIZ = BUSINESSES[0];
const DAY = 86400000;

export const priceOf = (b: Booking) => b.total ?? BIZ.services.find((s) => s.id === b.serviceId)?.price;
const money = (b: Booking) => priceOf(b) ?? 0;
const phoneKey = (b: Booking) => b.phone.replace(/\D/g, '') || b.client.trim().toLowerCase();

// One colour per service group, always the same one (never by rank). Validated for colour blindness;
// the lighter hues always sit beside a text label.
export const GROUP_COLOURS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#ec4647'];
const groupOrder = [...new Set(BIZ.services.map((s) => s.group ?? 'Other'))];
export const groupColour = (g: string) => GROUP_COLOURS[groupOrder.indexOf(g)] ?? '#8a9099';

export type Period = 'week' | 'month' | 'quarter';
// Whole weeks, so every bar on the chart covers the same length of time.
export const PERIODS: Record<Period, { days: number; label: string; prev: string }> = {
  week: { days: 7, label: 'Last 7 days', prev: 'the 7 days before' },
  month: { days: 28, label: 'Last 4 weeks', prev: 'the 4 weeks before' },
  quarter: { days: 84, label: 'Last 12 weeks', prev: 'the 12 weeks before' },
};

export type Bar = { from: number; to: number; earned: number; visits: number; prevEarned: number };
export type Row = { label: string; count: number; earned: number };
export type Summary = {
  from: number;
  to: number;
  earned: number;
  prevEarned: number;
  done: number;
  prevDone: number;
  noshow: number;
  noshowRate: number | null; // of visits that were due, how many didn't show
  cancelled: number;
  aheadValue: number;
  aheadCount: number;
  bars: Bar[];
  services: Row[];
  weekdays: Row[];
  newClients: number;
  returning: number;
  regulars: { client: string; phone: string; visits: number; earned: number }[];
  requests: number;
  accepted: number;
  turnedDown: number;
};

export function summarise(all: Booking[], period: Period, now = Date.now()): Summary {
  const days = PERIODS[period].days;
  const to = Math.floor(now / DAY) * DAY + DAY; // end of today
  const from = to - days * DAY;
  const prevFrom = from - days * DAY;
  const inRange = (b: Booking, a: number, z: number) => b.start >= a && b.start < z && b.start < now;
  const cur = all.filter((b) => inRange(b, from, to));
  const prev = all.filter((b) => inRange(b, prevFrom, from));
  const done = cur.filter((b) => b.status === 'done');
  const prevDone = prev.filter((b) => b.status === 'done');
  const noshow = cur.filter((b) => b.status === 'noshow').length;
  const sum = (l: Booking[]) => l.reduce((n, b) => n + money(b), 0);

  // One bar a day for a week, one bar a week otherwise.
  const step = days === 7 ? DAY : 7 * DAY;
  const bars: Bar[] = [];
  for (let t = from; t < to; t += step) bars.push({ from: t, to: t + step, earned: 0, visits: 0, prevEarned: 0 });
  for (const b of done) {
    const bar = bars[Math.floor((b.start - from) / step)];
    if (bar) {
      bar.earned += money(b);
      bar.visits++;
    }
  }
  // The same slot one period earlier, for the paler bar beside each one.
  for (const b of prevDone) {
    const bar = bars[Math.floor((b.start - prevFrom) / step)];
    if (bar) bar.prevEarned += money(b);
  }

  const groups = new Map<string, Row>();
  for (const b of done) {
    const label = BIZ.services.find((s) => s.id === b.serviceId)?.group ?? 'Other';
    const g = groups.get(label) ?? { label, count: 0, earned: 0 };
    g.count++;
    g.earned += money(b);
    groups.set(label, g);
  }

  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weekdays: Row[] = [];
  for (let d = 0; d < 7; d++) if (BIZ.hours[d]) weekdays.push({ label: names[d], count: 0, earned: 0 });
  for (const b of done) {
    const w = weekdays.find((x) => x.label === names[new Date(b.start).getUTCDay()]);
    if (w) {
      w.count++;
      w.earned += money(b);
    }
  }

  // A client is new if their first completed visit falls in this period.
  const firstVisit = new Map<string, number>();
  for (const b of all) if (b.status === 'done') firstVisit.set(phoneKey(b), Math.min(firstVisit.get(phoneKey(b)) ?? Infinity, b.start));
  const people = new Map<string, { client: string; phone: string; visits: number; earned: number }>();
  for (const b of done) {
    const p = people.get(phoneKey(b)) ?? { client: b.client, phone: b.phone, visits: 0, earned: 0 };
    p.visits++;
    p.earned += money(b);
    people.set(phoneKey(b), p);
  }
  let newClients = 0;
  for (const k of people.keys()) if ((firstVisit.get(k) ?? 0) >= from) newClients++;

  // Requests that came in online during the period, and what became of them.
  const asked = all.filter((b) => b.source === 'online' && b.createdAt >= from && b.createdAt < to && b.status !== 'pending');
  const turnedDown = asked.filter((b) => b.status === 'cancelled').length;

  const ahead = all.filter((b) => b.status === 'confirmed' && b.start >= now);
  return {
    from,
    to,
    earned: sum(done),
    prevEarned: sum(prevDone),
    done: done.length,
    prevDone: prevDone.length,
    noshow,
    noshowRate: done.length + noshow ? noshow / (done.length + noshow) : null,
    cancelled: cur.filter((b) => b.status === 'cancelled').length,
    aheadValue: sum(ahead),
    aheadCount: ahead.length,
    bars,
    services: [...groups.values()].sort((a, b) => b.earned - a.earned),
    weekdays,
    newClients,
    returning: people.size - newClients,
    regulars: [...people.values()].filter((p) => p.visits > 1).sort((a, b) => b.visits - a.visits || b.earned - a.earned).slice(0, 3),
    requests: asked.length,
    accepted: asked.length - turnedDown,
    turnedDown,
  };
}

/** "+18%", "−5%", or null when there is nothing to compare with. */
export function change(now: number, before: number) {
  if (!before) return null;
  const p = Math.round(((now - before) / before) * 100);
  return p === 0 ? 'Same as' : `${p > 0 ? '+' : '−'}${Math.abs(p)}% on`;
}

export type ClientHit = {
  key: string;
  client: string;
  phone: string;
  visits: number; // completed visits
  next?: Booking; // the next request or booking ahead
  last?: Booking; // the last completed visit
  waiting?: WaitEntry; // on the waitlist for a day ahead
};

/** Rose's clients matching a name or a phone number in any format (0555…, 555…, +233 55…), one entry per phone. */
export function searchClients(bookings: Booking[], waitlist: WaitEntry[], query: string, now = Date.now()): ClientHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const digits = /^[\d\s+()-]+$/.test(q) ? nationalDigits(q) : '';
  const people = new Map<string, ClientHit & { seen: number }>();
  const person = (client: string, phone: string, at: number) => {
    const key = nationalDigits(phone) || client.trim().toLowerCase();
    let p = people.get(key);
    if (!p) people.set(key, (p = { key, client, phone, visits: 0, seen: at }));
    if (at >= p.seen) Object.assign(p, { client, phone: phone || p.phone, seen: at }); // the name they gave last
    return p;
  };
  for (const b of bookings) {
    const p = person(b.client, b.phone, b.createdAt || b.start);
    if (b.status === 'done') {
      p.visits++;
      if (!p.last || b.start > p.last.start) p.last = b;
    }
    if ((b.status === 'pending' || b.status === 'confirmed') && b.end > now && (!p.next || b.start < p.next.start)) p.next = b;
  }
  for (const w of waitlist) if (w.day + DAY > now) person(w.client, w.phone, w.createdAt).waiting ??= w;
  const hits = [...people.values()].filter((p) => (digits ? nationalDigits(p.phone).includes(digits) : p.client.toLowerCase().includes(q)));
  const when = (p: ClientHit) => p.next?.start ?? (p.waiting ? p.waiting.day : Infinity);
  return hits
    .sort((a, b) => when(a) - when(b) || (b.last?.start ?? 0) - (a.last?.start ?? 0) || a.client.localeCompare(b.client))
    .slice(0, 20)
    .map(({ seen: _, ...p }) => p);
}
