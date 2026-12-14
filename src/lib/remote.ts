// The real database (Supabase). It is switched on only when the build is given
// SUPABASE_URL and SUPABASE_ANON_KEY (Vercel's environment settings). Without them the
// site runs as a demo on this browser's own storage, as before.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Booking } from '../data';

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_KEY__: string;

// Forgive the usual slips when pasting the address into Vercel: spaces, quotes, a missing https://,
// or a path copied along with it. Only the project's own address is kept.
function projectUrl(raw: string) {
  let u = raw.trim().replace(/^["']|["']$/g, '');
  if (u && !/^https?:\/\//i.test(u)) u = `https://${u}`;
  try {
    return new URL(u).origin;
  } catch {
    return '';
  }
}

// A password-reset email opens the site with the sign-in in the address (#access_token=…&type=recovery),
// or with an error when the link has expired. Read it before the database client clears it.
function readResetLink(): 'recovery' | 'expired' | null {
  if (typeof location === 'undefined') return null;
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('type') === 'recovery' && p.get('access_token')) return 'recovery';
  if (p.get('error_code') || p.get('error_description')) return 'expired';
  return null;
}
/** How the site was opened from a password-reset email, if it was. */
export const resetLink = readResetLink();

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
export const remote: SupabaseClient | null = link.client;
/** Set when the build was given database settings that could not be used: the site falls back to demo mode. */
export const remoteProblem = link.problem;

// From a reset email, go to Rose's page: an expired link straight away; a good one once the client has signed her in.
const toOwnerPage = () => {
  history.replaceState(null, '', `${location.pathname}#mine`);
  dispatchEvent(new HashChangeEvent('hashchange'));
};
if (resetLink === 'expired') toOwnerPage();
remote?.auth.onAuthStateChange((e) => {
  if (e === 'PASSWORD_RECOVERY') setTimeout(toOwnerPage, 0);
});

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
  if (/fetch|network|Failed/i.test(m)) return 'No connection. Check your internet and try again.';
  return 'Something went wrong. Please try again.';
}
