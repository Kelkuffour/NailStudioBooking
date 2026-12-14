// The app's data. With the real database switched on (src/lib/remote.ts), clients read
// taken times and their own tickets from Supabase and send requests to it. Without it,
// this is a demo kept in one browser's localStorage, filled with sample bookings.
import { useSyncExternalStore } from 'react';
import { BUSINESSES, seedBookings, makeCode, type Booking, type Business, type WaitEntry } from '../data';
import { remote, fromTicket, type TicketRow } from './remote';

const KEY = 'slotted-demo-v4'; // v4: Haizel Luxe Studio only
export const LIVE_DB = !!remote;
const SLUG = BUSINESSES[0].slug;
// Time the owner can't take bookings (a whole day or some hours).
export type Block = { id: string; start: number; end: number; reason?: string };
// Taken times from the database: no names or numbers. staffId is null for time off.
export type Busy = { start: number; end: number; staffId: string | null };
type State = { bookings: Booking[]; biz: Record<string, Partial<Business>>; fresh: string[]; waitlist: WaitEntry[]; blocks: Block[]; busy: Busy[] };

function load(): State {
  if (LIVE_DB) return { bookings: [], biz: {}, fresh: [], waitlist: [], blocks: [], busy: [] };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (Array.isArray(s.bookings)) return { bookings: s.bookings, biz: s.biz || {}, fresh: [], waitlist: Array.isArray(s.waitlist) ? s.waitlist : [], blocks: Array.isArray(s.blocks) ? s.blocks : [], busy: [] };
    }
  } catch {}
  return { bookings: seedBookings(), biz: {}, fresh: [], waitlist: [], blocks: [], busy: [] };
}

let state: State = load();
const subs = new Set<() => void>();
function save() {
  if (LIVE_DB) return; // the database keeps the real data
  try {
    localStorage.setItem(KEY, JSON.stringify({ bookings: state.bookings, biz: state.biz, waitlist: state.waitlist, blocks: state.blocks }));
  } catch {}
}
function set(next: Partial<State>) {
  state = { ...state, ...next };
  save();
  subs.forEach((f) => f());
}
try {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    const before = new Set(state.bookings.map((b) => b.id));
    const s = load();
    const added = s.bookings.filter((b) => !before.has(b.id)).map((b) => b.id);
    state = { ...s, fresh: [...state.fresh, ...added] };
    subs.forEach((f) => f());
    if (added.length) setTimeout(() => clearFresh(added), 3000);
  });
} catch {}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
export const useStore = () => useSyncExternalStore(subscribe, () => state);
export const getState = () => state;
// Read the latest saved bookings right now (another tab may have just booked),
// instead of waiting for the browser's storage event to arrive.
export function freshState() {
  if (LIVE_DB) return state;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.bookings)) {
        state = { ...state, bookings: saved.bookings, waitlist: Array.isArray(saved.waitlist) ? saved.waitlist : state.waitlist, blocks: Array.isArray(saved.blocks) ? saved.blocks : state.blocks };
        subs.forEach((f) => f());
      }
    }
  } catch {}
  return state;
}

export function getBusiness(slug: string, s: State = state): Business | undefined {
  const base = BUSINESSES.find((b) => b.slug === slug);
  return base && { ...base, ...(s.biz[slug] || {}) };
}
export function useBusiness(slug: string) {
  const s = useStore();
  return getBusiness(slug, s);
}

function clearFresh(ids: string[]) {
  set({ fresh: state.fresh.filter((x) => !ids.includes(x)) });
}

export function addBooking(b: Omit<Booking, 'id' | 'code' | 'createdAt'>): Booking {
  const nb: Booking = { ...b, id: `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, code: makeCode(), createdAt: Date.now() };
  set({ bookings: [...state.bookings, nb], fresh: [...state.fresh, nb.id] });
  setTimeout(() => clearFresh([nb.id]), 3000);
  return nb;
}
export function setStatus(id: string, status: Booking['status']) {
  const prev = state.bookings.find((b) => b.id === id)?.status;
  set({ bookings: state.bookings.map((b) => (b.id === id ? { ...b, status } : b)) });
  return prev;
}
export function moveBooking(id: string, start: number, staffId: string) {
  set({ bookings: state.bookings.map((b) => (b.id === id ? { ...b, start, end: start + (b.end - b.start), staffId } : b)) });
}
export function updateBusiness(slug: string, patch: Partial<Business>) {
  set({ biz: { ...state.biz, [slug]: { ...(state.biz[slug] || {}), ...patch } } });
}
export function resetDemo() {
  state = { bookings: seedBookings(), biz: {}, fresh: [], waitlist: [], blocks: [], busy: [] };
  save();
  subs.forEach((f) => f());
}
export const findByCode = (code: string) => state.bookings.find((b) => b.code === code);
export function addWait(w: Omit<WaitEntry, 'id' | 'createdAt'>): WaitEntry {
  const nw: WaitEntry = { ...w, id: `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, createdAt: Date.now() };
  set({ waitlist: [...state.waitlist, nw] });
  return nw;
}
export function removeWait(id: string) {
  set({ waitlist: state.waitlist.filter((w) => w.id !== id) });
}

// ---------------------------------------------------------------------------
// Shared with the real database. In demo mode each falls back to the local store.
// ---------------------------------------------------------------------------

// Is anything (a booking, someone else's taken time, or time off) in the way of start..end?
export function isTaken(start: number, end: number) {
  const s = state;
  return (
    s.bookings.some((b) => b.biz === SLUG && b.status !== 'cancelled' && b.status !== 'noshow' && start < b.end && end > b.start) ||
    s.busy.some((b) => start < b.end && end > b.start) ||
    s.blocks.some((b) => start < b.end && end > b.start)
  );
}

// Fetch taken times for the next 15 days (the booking page shows 14).
let busyAt = 0;
export async function refreshBusy(force = false) {
  if (!remote) {
    freshState();
    return;
  }
  if (!force && Date.now() - busyAt < 20000) return;
  busyAt = Date.now();
  const from = new Date(Date.now() - 86400000).toISOString();
  const to = new Date(Date.now() + 15 * 86400000).toISOString();
  const { data, error } = await remote.rpc('public_busy', { p_slug: SLUG, p_from: from, p_to: to });
  if (error) throw error;
  set({ busy: (data as { staff_id: string | null; starts_at: string; ends_at: string }[]).map((b) => ({ start: new Date(b.starts_at).getTime(), end: new Date(b.ends_at).getTime(), staffId: b.staff_id })) });
}

// Keep taken times fresh while the booking page is open.
if (remote) {
  refreshBusy(true).catch(() => {});
  setInterval(() => document.visibilityState === 'visible' && refreshBusy().catch(() => {}), 60000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refreshBusy().catch(() => {}));
}

// The client's own tickets, by the codes kept on their phone.
export async function loadTickets(codes: string[]) {
  if (!remote || !codes.length) return;
  const found = await Promise.all(
    codes.map(async (code) => {
      const { data } = await remote!.rpc('get_ticket', { p_code: code });
      const t = (data as TicketRow[] | null)?.[0];
      return t ? fromTicket(t, SLUG) : null;
    }),
  );
  const got = found.filter((b): b is Booking => !!b);
  const keep = state.bookings.filter((b) => !got.some((g) => g.code === b.code));
  set({ bookings: [...keep, ...got] });
}

// Send a booking request. Demo: saved here. Real: the database checks the time and
// keeps it as a request for the owner, and the ticket comes back with its code.
export async function requestBooking(b: Omit<Booking, 'id' | 'code' | 'createdAt'>): Promise<Booking> {
  if (!remote) return addBooking(b);
  const { data, error } = await remote.rpc('request_booking', {
    p_slug: SLUG,
    p_service_key: b.serviceId,
    p_starts_at: new Date(b.start).toISOString(),
    p_name: b.client,
    p_phone: b.phone,
    p_extras: b.extras || null,
    p_total: b.total ?? null,
    p_sel: b.sel || null,
    p_note: b.note || null,
  });
  if (error) throw error;
  const r = (data as { code: string; status: string; starts_at: string; ends_at: string }[])[0];
  const made: Booking = { ...b, id: `t-${r.code}`, code: r.code, createdAt: Date.now(), status: r.status === 'confirmed' ? 'confirmed' : 'pending', start: new Date(r.starts_at).getTime(), end: new Date(r.ends_at).getTime() };
  set({ bookings: [...state.bookings, made] });
  refreshBusy(true).catch(() => {});
  return made;
}

// A client cancels their own booking with its code.
export async function cancelTicket(code: string) {
  const b = state.bookings.find((x) => x.code === code);
  if (!remote) {
    if (b) setStatus(b.id, 'cancelled');
    return;
  }
  const { error } = await remote.rpc('cancel_ticket', { p_code: code });
  if (error) throw error;
  set({ bookings: state.bookings.map((x) => (x.code === code ? { ...x, status: 'cancelled' } : x)) });
  refreshBusy(true).catch(() => {});
}

// Join the waitlist for a full day.
export async function joinWait(w: Omit<WaitEntry, 'id' | 'createdAt'>) {
  if (!remote) return addWait(w);
  const day = new Date(w.day).toISOString().slice(0, 10);
  const { error } = await remote.rpc('join_waitlist', { p_slug: SLUG, p_day: day, p_service_key: w.serviceId, p_name: w.client, p_phone: w.phone });
  if (error) throw error;
  set({ waitlist: [...state.waitlist, { ...w, id: `w${Date.now()}`, createdAt: Date.now() }] });
}

// Demo-mode time off (the owner page manages the database's own when it is on).
export function addBlock(b: Omit<Block, 'id'>) {
  set({ blocks: [...state.blocks, { ...b, id: `k${Date.now().toString(36)}` }] });
}
export function removeBlock(id: string) {
  set({ blocks: state.blocks.filter((b) => b.id !== id) });
}
