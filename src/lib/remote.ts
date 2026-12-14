// The real database (Supabase). It is switched on only when the build is given
// SUPABASE_URL and SUPABASE_ANON_KEY (Vercel's environment settings). Without them the
// site runs as a demo on this browser's own storage, as before.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Booking } from '../data';

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_KEY__: string;

// Forgive the usual slips when pasting the address into Vercel: spaces, quotes, a missing https://,
// a path copied along with it, or the dashboard's link to the project instead of the project's address.
export function projectUrl(raw: string) {
  let u = raw.trim().replace(/^["']|["']$/g, '');
  if (u && !/^https?:\/\//i.test(u)) u = `https://${u}`;
  try {
    const url = new URL(u);
    const ref = /(^|\.)supabase\.com$/i.test(url.hostname) && url.pathname.match(/\/project\/([a-z0-9]{20})(\/|$)/i)?.[1];
    return ref ? `https://${ref.toLowerCase()}.supabase.co` : url.origin;
  } catch {
    return '';
  }
}

function connect(): { client: SupabaseClient | null; problem: string } {
  const url = projectUrl(__SUPABASE_URL__ || '');
  const key = (__SUPABASE_KEY__ || '').trim().replace(/^["']|["']$/g, '');
  if (!__SUPABASE_URL__ && !__SUPABASE_KEY__) return { client: null, problem: '' }; // demo build
  if (!url || !key) return { client: null, problem: 'SUPABASE_URL or SUPABASE_ANON_KEY in Vercel is missing or not a web address.' };
  try {
    return { client: createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }), problem: '' };
  } catch (e) {
    // Never let a settings mistake blank the whole site.
    console.error('[Nails Voyage] Could not connect to the database:', e);
    return { client: null, problem: 'The database settings in Vercel could not be used. Check SUPABASE_URL and SUPABASE_ANON_KEY.' };
  }
}
const link = connect();
const host = link.client ? new URL(projectUrl(__SUPABASE_URL__)).hostname : '';
export const remote: SupabaseClient | null = link.client;
/** Set when the build was given database settings that could not be used: the site falls back to demo mode. */
export const remoteProblem = link.problem;
/** Set when SUPABASE_URL isn't a Supabase project address (https://<ref>.supabase.co): requests will likely fail. */
export const remoteWarning = host && !/^[a-z0-9]{20}\.supabase\.co$/.test(host)
  ? `SUPABASE_URL in Vercel points to ${host}, which isn’t a Supabase project address. Copy the Project URL from Supabase (Project Settings → Data API), save it in Vercel, then redeploy.`
  : '';

/** The request never got an answer, or the database answered with a server error. */
export function unreachable(err: unknown) {
  const e = err as { message?: string; status?: number; code?: string };
  const m = String(e?.message || err || '');
  return /fetch|network|Failed|Load failed/i.test(m) || (typeof e?.status === 'number' && e.status >= 500) || /^5\d\d$/.test(String(e?.code || ''));
}

// The database spells two values differently from the app.
export const toDbStatus = (s: Booking['status']) => (s === 'noshow' ? 'no_show' : s);
export const fromDbStatus = (s: string): Booking['status'] => (s === 'no_show' ? 'noshow' : (s as Booking['status']));

const ms = (t: string) => new Date(t).getTime();

// A row from the bookings table (owner only), with its service's key.
export type BookingRow = {
  id: string; code: string; staff_id: string; starts_at: string; ends_at: string; client_name: string; client_phone: string | null;
  note: string | null; status: string; source: string; created_at: string; extras: string | null; total_ghs: number | string | null;
  sel: Booking['sel'] | null; services: { key: string | null } | null;
};
export const fromRow = (r: BookingRow, slug: string): Booking => ({
  id: r.id,
  code: r.code,
  biz: slug,
  serviceId: r.services?.key || '',
  staffId: r.staff_id,
  start: ms(r.starts_at),
  end: ms(r.ends_at),
  client: r.client_name,
  phone: r.client_phone || '',
  note: r.note || undefined,
  status: fromDbStatus(r.status),
  createdAt: ms(r.created_at),
  source: r.source === 'online' ? 'online' : 'walkin',
  extras: r.extras || undefined,
  total: r.total_ghs == null ? undefined : Number(r.total_ghs),
  sel: r.sel || undefined,
});

// What get_ticket returns: the client's own booking, without other people's details.
export type TicketRow = {
  code: string; status: string; starts_at: string; ends_at: string; client_name: string; service_key: string | null;
  extras: string | null; total_ghs: number | string | null; sel: Booking['sel'] | null;
};
export const fromTicket = (t: TicketRow, slug: string, phone = ''): Booking => ({
  id: `t-${t.code}`,
  code: t.code,
  biz: slug,
  serviceId: t.service_key || '',
  staffId: '',
  start: ms(t.starts_at),
  end: ms(t.ends_at),
  client: t.client_name,
  phone,
  status: fromDbStatus(t.status),
  createdAt: 0,
  source: 'online',
  extras: t.extras || undefined,
  total: t.total_ghs == null ? undefined : Number(t.total_ghs),
  sel: t.sel || undefined,
});

// Friendly words for what the database refuses.
export function why(err: unknown): string {
  const m = String((err as { message?: string })?.message || err || '');
  if (m.includes('slot_taken')) return 'slot_taken';
  if (m.includes('outside_opening_hours')) return 'That time is outside opening hours. Please choose another.';
  if (m.includes('time_in_past')) return 'That time has passed. Please choose another.';
  if (m.includes('too_many_bookings')) return 'This number already has 3 upcoming bookings. Message Rose on WhatsApp to add more.';
  if (m.includes('phone_invalid')) return 'Enter a Ghana number, like 024 555 1234.';
  if (m.includes('name_required')) return 'Enter your name so Rose knows who is coming.';
  if (m.includes('too_many_waits')) return 'This number is already on the waitlist for 5 days.';
  if (unreachable(err)) return 'We couldn’t reach the booking system. Please try again in a moment, or message Rose on WhatsApp.';
  return 'Something went wrong. Please try again.';
}
