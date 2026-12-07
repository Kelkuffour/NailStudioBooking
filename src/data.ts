// Demo data. In the real app these come from Supabase tables:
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
  sample?: boolean; // runs on sample data: no real WhatsApp number, shown as a demo, hidden from the landing page
  shapes?: Extra[]; // pick one; the first is the default
  addons?: Extra[]; // pick any
  deposit?: number; // non-refundable deposit, taken off the total
  policies?: string[]; // shown before the client confirms, with an "I've read the policies" tick box
  tagline?: string;
};

export type Status = 'pending' | 'confirmed' | 'done' | 'noshow' | 'cancelled';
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
};

const H = (h: number, m = 0) => h * 60 + m;

export const BUSINESSES: Business[] = [
  {
    slug: 'kofi-cuts',
    name: 'Kofi Cuts',
    owner: 'Kofi',
    trade: 'barber',
    tradeLabel: 'Barbershop',
    area: 'Osu, Accra',
    phone: '233241234567',
    brand: '#FFB81C',
    autoConfirm: true,
    hours: { 0: null, 1: [H(9), H(20)], 2: [H(9), H(20)], 3: [H(9), H(20)], 4: [H(9), H(20)], 5: [H(9), H(21)], 6: [H(8), H(21)] },
    staff: [
      { id: 'k1', name: 'Kofi', tone: 'sky' },
      { id: 'k2', name: 'Elikem', tone: 'lilac' },
      { id: 'k3', name: 'Junior', tone: 'mint' },
    ],
    services: [
      { id: 'ks1', name: 'Skin fade', mins: 45, price: 80 },
      { id: 'ks2', name: 'Low cut', mins: 30, price: 50 },
      { id: 'ks3', name: 'Beard trim and line-up', mins: 20, price: 40 },
      { id: 'ks4', name: 'Fade and beard', mins: 60, price: 110 },
      { id: 'ks5', name: 'Kids cut', mins: 30, price: 40, note: 'Under 12' },
    ],
  },
  {
    slug: 'adjoa-braids',
    name: "Adjoa's Braid Studio",
    owner: 'Adjoa',
    trade: 'braids',
    tradeLabel: 'Hair and braids',
    area: 'East Legon, Accra',
    phone: '233201234567',
    brand: '#D94F8A',
    autoConfirm: false,
    hours: { 0: null, 1: null, 2: [H(8), H(19)], 3: [H(8), H(19)], 4: [H(8), H(19)], 5: [H(8), H(19)], 6: [H(7), H(19)] },
    staff: [
      { id: 'a1', name: 'Adjoa', tone: 'rose' },
      { id: 'a2', name: 'Selasi', tone: 'peach' },
    ],
    services: [
      { id: 'as1', name: 'Knotless braids, medium', mins: 240, price: 450 },
      { id: 'as2', name: 'Cornrows', mins: 90, price: 150 },
      { id: 'as3', name: 'Wash and silk press', mins: 120, price: 250 },
      { id: 'as4', name: 'Wig install', mins: 90, price: 200 },
      { id: 'as5', name: 'Takedown', mins: 60, price: 80 },
    ],
  },
  {
    slug: 'akua-nails',
    name: "Akua's Nails and Lashes",
    owner: 'Akua',
    trade: 'nails',
    tradeLabel: 'Nails and lashes',
    area: 'Spintex, Accra',
    phone: '233551234567',
    brand: '#2BA39A',
    autoConfirm: false,
    hours: { 0: null, 1: [H(9), H(19)], 2: [H(9), H(19)], 3: [H(9), H(19)], 4: [H(9), H(19)], 5: [H(9), H(20)], 6: [H(8), H(18)] },
    staff: [
      { id: 'n1', name: 'Akua', tone: 'mint' },
      { id: 'n2', name: 'Dzifa', tone: 'lilac' },
    ],
    services: [
      { id: 'ns1', name: 'Gel manicure', mins: 60, price: 120 },
      { id: 'ns2', name: 'Acrylic full set', mins: 120, price: 250 },
      { id: 'ns3', name: 'Gel pedicure', mins: 75, price: 150 },
      { id: 'ns4', name: 'Classic lash extensions', mins: 120, price: 300 },
      { id: 'ns5', name: 'Lash refill', mins: 60, price: 150, note: 'Within 3 weeks' },
    ],
  },
  // Client demo for Haizel Luxe Studio. Prices for the main services come from her
  // price list. Times, opening hours, area and add-on prices are SAMPLE values until
  // she confirms them; she can change hours and services in the dashboard.
  {
    slug: 'haizel-luxe-studio',
    name: 'Haizel Luxe Studio',
    owner: 'Haizel',
    trade: 'nails',
    tradeLabel: 'Nail studio',
    tagline: 'Luxury nails, by appointment.',
    area: 'Accra',
    phone: '',
    brand: '#B5135F',
    autoConfirm: false,
    sample: true,
    hours: { 0: null, 1: null, 2: [H(9), H(19)], 3: [H(9), H(19)], 4: [H(9), H(19)], 5: [H(9), H(20)], 6: [H(8), H(20)] },
    staff: [{ id: 'h1', name: 'Haizel', tone: 'rose' }],
    services: [
      { id: 'hz-a1', group: 'Application', short: 'Short', name: 'Application, short', mins: 90, price: 130 },
      { id: 'hz-a2', group: 'Application', short: 'Medium', name: 'Application, medium', mins: 105, price: 150 },
      { id: 'hz-a3', group: 'Application', short: 'Long', name: 'Application, long', mins: 120, price: 170 },
      { id: 'hz-a4', group: 'Application', short: 'XL', name: 'Application, XL', mins: 135, price: 190 },
      { id: 'hz-a5', group: 'Application', short: '2XL', name: 'Application, 2XL', mins: 150, price: 220 },
      { id: 'hz-a6', group: 'Application', short: 'Toes with French', name: 'Toes with French', mins: 75, price: 120 },
      { id: 'hz-s1', group: 'Stick-ons', short: 'Short', name: 'Stick-ons, short', mins: 45, price: 80 },
      { id: 'hz-s2', group: 'Stick-ons', short: 'Medium', name: 'Stick-ons, medium', mins: 60, price: 100 },
      { id: 'hz-s3', group: 'Stick-ons', short: 'Long', name: 'Stick-ons, long', mins: 75, price: 120 },
      { id: 'hz-s4', group: 'Stick-ons', short: 'Plain stick-on toes', name: 'Plain stick-on toes', mins: 30, price: 50 },
      { id: 'hz-s5', group: 'Stick-ons', short: 'Stick-on with French', name: 'Stick-on with French', mins: 60, price: 75 },
    ],
    shapes: [
      { id: 'square', name: 'Square', price: 0, mins: 0 },
      { id: 'round', name: 'Round', price: 0, mins: 0 },
      { id: 'coffin', name: 'Coffin', price: 0, mins: 0 },
      { id: 'almond', name: 'Almond', price: 10, mins: 0 },
      { id: 'stiletto', name: 'Stiletto', price: 10, mins: 0 },
    ],
    addons: [
      { id: 'french', name: 'French tips', price: 30, mins: 15 },
      { id: '3dgel', name: '3D gel', price: 40, mins: 20 },
      { id: '3dflower', name: '3D flower', price: 40, mins: 20 },
      { id: 'print', name: 'Polka dot or cheetah print', price: 30, mins: 15 },
      { id: 'blooming', name: 'Blooming gel', price: 30, mins: 15 },
      { id: 'line', name: 'Line art', price: 20, mins: 10 },
      { id: 'airbrush', name: 'Airbrush', price: 40, mins: 20 },
      { id: 'cateye', name: 'Cat eye', price: 30, mins: 10 },
      { id: 'charms', name: 'Charms', price: 0, mins: 10, note: 'GH₵3–15 each, priced on the day' },
      { id: 'chrome', name: 'Chrome', price: 30, mins: 10 },
      { id: 'pigment', name: 'Nail pigment', price: 25, mins: 10 },
      { id: 'polish', name: 'Polish', price: 20, mins: 10 },
    ],
    deposit: 50,
    policies: [
      'A non-refundable GH₵50 deposit secures your appointment. It comes off your total.',
      'To cancel or reschedule, tell us at least 24 hours before.',
      'More than 20 minutes late means a GH₵50 late fee, or the appointment is cancelled without a refund.',
      'Please come alone unless you need an escort.',
      'Once the appointment starts there are no reductions or partial services.',
      'Press-on orders take 3–7 days. Express is available at extra cost. Payment confirms the order.',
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

// Fill the past 4 days and the next 8 with believable bookings.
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
  return out;
}
