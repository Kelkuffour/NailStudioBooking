import type { Booking, Business, Service } from '../data';
import { dayStart } from '../data';

export const DAY = 86400000;
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function clock(mins: number) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const h12 = ((h + 11) % 12) + 1;
  return { hm: `${h12}:${String(m).padStart(2, '0')}`, ap: h < 12 ? 'am' : 'pm' };
}
export const clockStr = (mins: number) => {
  const c = clock(mins);
  return `${c.hm} ${c.ap}`;
};
export const minsOf = (ts: number) => {
  const d = new Date(ts);
  return d.getHours() * 60 + d.getMinutes();
};
export const timeStr = (ts: number) => clockStr(minsOf(ts));
export const dateLong = (ts: number) => {
  const d = new Date(ts);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
export const sameDay = (a: number, b: number) => dayStart(a).getTime() === dayStart(b).getTime();
export const addDays = (ts: number, n: number) => {
  const d = new Date(ts);
  d.setDate(d.getDate() + n);
  return d.getTime();
};
export const weekStart = (ts: number) => {
  const d = dayStart(ts);
  const shift = (d.getDay() + 6) % 7; // Monday start
  d.setDate(d.getDate() - shift);
  return d.getTime();
};
export function relDay(ts: number, now = Date.now()) {
  const diff = Math.round((dayStart(ts).getTime() - dayStart(now).getTime()) / DAY);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return WEEKDAYS[new Date(ts).getDay()];
}

export const durStr = (mins: number) => {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
};

export const LIVE: Booking['status'][] = ['pending', 'confirmed', 'done'];
const blocking = (b: Booking) => b.status === 'pending' || b.status === 'confirmed' || b.status === 'done';

export type Slot = { start: number; staffId: string };

// Every start time (15 min grid) where the service fits before closing
// and at least one chosen staff member has nothing overlapping.
export function slotsFor(biz: Business, svc: Service, staffId: string | 'any', day: number, bookings: Booking[], now = Date.now()): Slot[] {
  const d = dayStart(day);
  const hrs = biz.hours[d.getDay()];
  if (!hrs) return [];
  const team = staffId === 'any' ? biz.staff : biz.staff.filter((s) => s.id === staffId);
  const mine = bookings.filter((b) => b.biz === biz.slug && blocking(b) && sameDay(b.start, d.getTime()));
  const out: Slot[] = [];
  for (let t = hrs[0]; t + svc.mins <= hrs[1]; t += 15) {
    const start = d.getTime() + t * 60000;
    const end = start + svc.mins * 60000;
    if (start < now + 20 * 60000) continue;
    // Prefer whoever has the fewest bookings that day so work spreads out.
    const free = team
      .filter((s) => !mine.some((b) => b.staffId === s.id && b.start < end && b.end > start))
      .sort((a, b) => mine.filter((x) => x.staffId === a.id).length - mine.filter((x) => x.staffId === b.id).length);
    if (free.length) out.push({ start, staffId: free[0].id });
  }
  return out;
}

export function openState(biz: Business, now = Date.now()) {
  const d = new Date(now);
  const m = d.getHours() * 60 + d.getMinutes();
  const h = biz.hours[d.getDay()];
  if (h && m >= h[0] && m < h[1]) return { open: true, text: `Open today until ${clockStr(h[1])}` };
  if (h && m < h[0]) return { open: false, text: `Opens today at ${clockStr(h[0])}` };
  for (let i = 1; i <= 7; i++) {
    const nd = addDays(now, i);
    const nh = biz.hours[new Date(nd).getDay()];
    if (nh) return { open: false, text: `Closed now, opens ${i === 1 ? 'tomorrow' : WEEKDAYS[new Date(nd).getDay()]} at ${clockStr(nh[0])}` };
  }
  return { open: false, text: 'Closed' };
}

export function waLink(phone: string, text: string) {
  return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}
export const prettyPhone = (p: string) => {
  const d = p.replace(/\D/g, '');
  if (d.startsWith('233') && d.length === 12) return `+233 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8)}`;
  return `+${d}`;
};

export function gcalLink(title: string, start: number, end: number, details: string, location: string) {
  const f = (t: number) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${f(start)}/${f(end)}`, details, location });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
