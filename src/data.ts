// Demo data for Haizel Luxe Studio's booking page and dashboard (sample times and prices).
// In the real app these come from Supabase tables:
// businesses, staff, services, bookings, blocks.

export type Tone = 'sky' | 'lilac' | 'mint' | 'peach' | 'rose' | 'sand';
export type Staff = { id: string; name: string; tone: Tone };
export type Service = { id: string; name: string; mins: number; price: number; note?: string; group?: string; short?: string };
// Optional extras a client adds to a main service (nail designs, shapes).
export type Extra = { id: string; name: string; price: number; mins: number; note?: string };
export type Hours = Record<number, [number, number] | null>; // weekday 0=Sun -> [open, close] in minutes
export type Trade = 'barber' | 'braids' | 'nails';

export type Business = {
  slug: string;
  name: string;
  owner: string;
  trade: Trade;
  tradeLabel: string;
  area: string;
  phone: string; // international digits, used for wa.me
  brand: string;
  autoConfirm: boolean;
  hours: Hours;
  staff: Staff[];
  services: Service[];
  // Client demos (a pitch for one business) use these extras.
  sample?: boolean; // runs on sample data: no real WhatsApp number, shown with a demo notice
  shapes?: Extra[]; // pick one; the first is the default
  addons?: Extra[]; // pick any
  deposit?: number; // non-refundable deposit, taken off the total
  policies?: string[]; // shown before the client confirms, with an "I've read the policies" tick box
  tagline?: string;
};

export type Status = 'pending' | 'confirmed' | 'done' | 'noshow' | 'cancelled';
// A client waiting for a time to open on a full day. day is that day's UTC midnight.
export type WaitEntry = { id: string; biz: string; day: number; serviceId: string; client: string; phone: string; createdAt: number };

export type Booking = {
  id: string;
  code: string;
  biz: string;
  serviceId: string;
  staffId: string;
  start: number; // epoch ms
  end: number;
  client: string;
  phone: string;
  note?: string;
  status: Status;
  createdAt: number;
  source: 'online' | 'walkin';
  extras?: string; // shape and add-ons the client chose, e.g. "Almond shape, chrome"
  total?: number; // service plus extras, in GH₵
  sel?: { shape: number; extras: number[]; qty?: Record<number, number> }; // the client page's own record of shape and add-ons
};

const H = (h: number, m = 0) => h * 60 + m;

export const BUSINESSES: Business[] = [
  {
    slug: 'haizel-luxe-studio',
    name: 'Nails Voyage',
    owner: 'Rose',
    trade: 'nails',
    tradeLabel: 'Nail studio',
    tagline: 'Luxury nails, by appointment.',
    area: 'Accra',
    phone: '233260186832', // Rose's WhatsApp
    brand: '#B5135F',
    autoConfirm: false,
    sample: true,
    hours: { 0: null, 1: null, 2: [H(9), H(19)], 3: [H(9), H(19)], 4: [H(9), H(19)], 5: [H(9), H(20)], 6: [H(8), H(20)] },
    staff: [{ id: 'h1', name: 'Rose', tone: 'rose' }],
    // Prices from the studio's price list; durations are estimates.
    services: [
      { id: 'hz-ac1', group: 'Acrylic', short: 'Short', name: 'Acrylic, short', mins: 90, price: 120 },
      { id: 'hz-ac2', group: 'Acrylic', short: 'Medium', name: 'Acrylic, medium', mins: 105, price: 150 },
      { id: 'hz-ac3', group: 'Acrylic', short: 'Long', name: 'Acrylic, long', mins: 120, price: 180 },
      { id: 'hz-ac4', group: 'Acrylic', short: 'Extra long', name: 'Acrylic, extra long', mins: 135, price: 200 },
      { id: 'hz-bg1', group: 'BIAB', short: 'Short', name: 'BIAB, short', mins: 75, price: 150 },
      { id: 'hz-bg2', group: 'BIAB', short: 'Medium', name: 'BIAB, medium', mins: 90, price: 180 },
      { id: 'hz-bg3', group: 'BIAB', short: 'Long', name: 'BIAB, long', mins: 105, price: 200 },
      { id: 'hz-gx1', group: 'Gel X', short: 'Short', name: 'Gel X, short', mins: 90, price: 150 },
      { id: 'hz-gx2', group: 'Gel X', short: 'Medium', name: 'Gel X, medium', mins: 105, price: 180 },
      { id: 'hz-gx3', group: 'Gel X', short: 'Long', name: 'Gel X, long', mins: 120, price: 200 },
      { id: 'hz-pg1', group: 'Polygel', short: 'Short', name: 'Polygel, short', mins: 90, price: 130 },
      { id: 'hz-pg2', group: 'Polygel', short: 'Medium', name: 'Polygel, medium', mins: 105, price: 150 },
      { id: 'hz-pg3', group: 'Polygel', short: 'Long', name: 'Polygel, long', mins: 120, price: 180 },
      { id: 'hz-so1', group: 'Stick-on', short: 'Short', name: 'Stick-on, short', mins: 45, price: 100 },
      { id: 'hz-so2', group: 'Stick-on', short: 'Medium', name: 'Stick-on, medium', mins: 60, price: 120 },
      { id: 'hz-so3', group: 'Stick-on', short: 'Long', name: 'Stick-on, long', mins: 75, price: 150 },
      { id: 'hz-so4', group: 'Stick-on', short: 'Extra long', name: 'Stick-on, extra long', mins: 90, price: 180 },
      { id: 'hz-t1', group: 'Toes', short: 'Acrylic toes', name: 'Acrylic toes', mins: 75, price: 100 },
      { id: 'hz-t2', group: 'Toes', short: 'Stick-on toes', name: 'Stick-on toes', mins: 30, price: 80 },
      { id: 'hz-t3', group: 'Toes', short: 'Gel polish on toes', name: 'Gel polish on toes', mins: 30, price: 50 },
      { id: 'hz-r1', group: 'Removal', short: 'Soak off', name: 'Soak off', mins: 45, price: 50 },
      { id: 'hz-r2', group: 'Removal', short: 'Gel polish removal', name: 'Gel polish removal', mins: 20, price: 30 },
    ],
    shapes: [
      { id: 'square', name: 'Square', price: 0, mins: 0 },
      { id: 'round', name: 'Round', price: 0, mins: 0 },
      { id: 'coffin', name: 'Coffin', price: 0, mins: 0 },
      { id: 'almond', name: 'Almond', price: 10, mins: 0 },
      { id: 'stiletto', name: 'Stiletto', price: 10, mins: 0 },
    ],
    addons: [
      { id: 'french', name: 'French tips + mini designs', price: 50, mins: 30, note: 'full set' },
      { id: 'chrome', name: 'Chrome', price: 25, mins: 15, note: 'full set' },
      { id: 'cateye', name: 'Cat-eye', price: 5, mins: 5, note: 'per finger' },
      { id: '3dflower', name: '3D flower', price: 20, mins: 15, note: 'per 2 fingers' },
      { id: 'lace', name: 'Lace design', price: 20, mins: 15, note: 'per 2 fingers' },
      { id: 'stones', name: 'Stones', price: 5, mins: 5, note: 'per 2 fingers' },
      { id: 'ombre', name: 'Ombré', price: 20, mins: 15, note: 'per 2 fingers' },
      { id: 'encap', name: 'Encapsulation', price: 20, mins: 15, note: 'per 2 fingers' },
      { id: 'marble', name: 'Marble', price: 5, mins: 5, note: 'per finger' },
      { id: 'charms', name: 'Charms', price: 5, mins: 5, note: 'per 2 fingers' },
      { id: 'foils', name: 'Foils', price: 5, mins: 5, note: 'per 2 fingers' },
    ],
    policies: [
      'Transportation is charged separately from your nail service. Transport is calculated using the prevailing round-trip Uber fare from our starting location at Bubuashie, Accents and Arts.',
    ],
  },
];

const FIRST = ['Ama', 'Kwame', 'Yaw', 'Efua', 'Kojo', 'Akosua', 'Nana', 'Abena', 'Kwesi', 'Esi', 'Selorm', 'Dela', 'Fiifi', 'Adwoa', 'Kweku', 'Mawuli', 'Afia', 'Edem', 'Naa', 'Yoofi', 'Aseye', 'Kekeli', 'Ekow', 'Dzifa'];
const LAST = ['Mensah', 'Owusu', 'Boateng', 'Asante', 'Agyeman', 'Darko', 'Quaye', 'Tetteh', 'Addo', 'Ofori', 'Amoah', 'Lartey', 'Nyarko', 'Badu'];

export function randomName(r: () => number = Math.random) {
  return `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`;
}
export function randomPhone(r: () => number = Math.random) {
  const pre = ['24', '54', '20', '55', '26', '59'][Math.floor(r() * 6)];
  return `233${pre}${String(Math.floor(r() * 9e6) + 1e6)}`;
}

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function makeCode(r: () => number = Math.random) {
  let s = '';
  for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(r() * CODE_CHARS.length)];
  return s;
}

export function dayStart(d: Date | number) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

// Fill the past 4 days and the next 8 with believable bookings (plus older history, below).
export function seedBookings(now = Date.now()): Booking[] {
  const r = rng(20261125);
  const out: Booking[] = [];
  const today = dayStart(now);
  for (const b of BUSINESSES) {
    for (let d = -4; d <= 8; d++) {
      const day = new Date(today);
      day.setDate(today.getDate() + d);
      const hrs = b.hours[day.getDay()];
      if (!hrs) continue;
      const busy = (d <= 1 ? 0.42 : Math.max(0.14, 0.36 - d * 0.03)) * (b.staff.length > 2 ? 0.8 : 1);
      for (const s of b.staff) {
        let t = hrs[0] + Math.floor(r() * 3) * 15;
        while (t < hrs[1]) {
          const svc = b.services[Math.floor(r() * b.services.length)];
          if (t + svc.mins > hrs[1]) break;
          if (r() < busy) {
            const start = day.getTime() + t * 60000;
            const end = start + svc.mins * 60000;
            let status: Booking['status'] = 'confirmed';
            if (end < now) status = r() < 0.08 ? 'noshow' : 'done';
            else if (r() < (b.autoConfirm ? 0.03 : 0.25)) status = 'pending';
            out.push({
              id: `${b.slug}-${out.length}`,
              code: makeCode(r),
              biz: b.slug,
              serviceId: svc.id,
              staffId: s.id,
              start,
              end,
              client: randomName(r),
              phone: randomPhone(r),
              status,
              createdAt: Math.min(start - (1 + Math.floor(r() * 72)) * 3600000, now - (20 + Math.floor(r() * 2000)) * 60000),
              source: r() < 0.82 ? 'online' : 'walkin',
            });
            t += svc.mins + (r() < 0.35 ? 0 : 15 + Math.floor(r() * 3) * 15);
          } else {
            t += 45 + Math.floor(r() * 4) * 15;
          }
        }
      }
    }
  }
  return [...seedHistory(now, out.length), ...out];
}

// Twelve weeks of finished visits before that, so the owner's Insights tab has a story to tell.
// Its own random stream, so the upcoming bookings above stay exactly as they were.
function seedHistory(now: number, offset: number): Booking[] {
  const r = rng(20260301);
  const b = BUSINESSES[0];
  const out: Booking[] = [];
  const regulars = Array.from({ length: 36 }, () => ({ client: randomName(r), phone: randomPhone(r) }));
  const today = dayStart(now);
  for (let d = -84; d <= -5; d++) {
    const day = new Date(today);
    day.setDate(today.getDate() + d);
    const hrs = b.hours[day.getDay()];
    if (!hrs) continue;
    const busy = 0.24 + 0.16 * (1 + d / 84) + (day.getDay() === 6 ? 0.12 : 0); // slowly getting busier; Saturdays fullest
    for (const s of b.staff) {
      let t = hrs[0] + Math.floor(r() * 3) * 15;
      while (t < hrs[1]) {
        const svc = b.services[Math.floor(r() * b.services.length)];
        if (t + svc.mins > hrs[1]) break;
        if (r() < busy) {
          const start = day.getTime() + t * 60000;
          const who = r() < 0.55 ? regulars[Math.floor(r() * regulars.length)] : { client: randomName(r), phone: randomPhone(r) };
          const roll = r();
          const status: Booking['status'] = roll < 0.07 ? 'noshow' : roll < 0.13 ? 'cancelled' : 'done';
          const add = r() < 0.35 ? b.addons![[0, 1, 3, 4, 6][Math.floor(r() * 5)]] : undefined;
          out.push({
            id: `${b.slug}-h${offset + out.length}`,
            code: makeCode(r),
            biz: b.slug,
            serviceId: svc.id,
            staffId: s.id,
            start,
            end: start + svc.mins * 60000,
            ...who,
            status,
            createdAt: start - (6 + Math.floor(r() * 120)) * 3600000,
            source: 'online',
            ...(add ? { total: svc.price + add.price, extras: add.name } : {}),
          });
          t += svc.mins + 15 + Math.floor(r() * 3) * 15;
        } else {
          t += 45 + Math.floor(r() * 4) * 15;
        }
      }
    }
  }
  return out;
}
