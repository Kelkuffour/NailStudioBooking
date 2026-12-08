// Demo store: localStorage in one browser. Swap for Supabase queries +
// Realtime subscriptions in the real app; the hook signatures stay the same.
import { useSyncExternalStore } from 'react';
import { BUSINESSES, seedBookings, makeCode, type Booking, type Business, type WaitEntry } from '../data';

const KEY = 'slotted-demo-v4'; // v4: Haizel Luxe Studio only
type State = { bookings: Booking[]; biz: Record<string, Partial<Business>>; fresh: string[]; waitlist: WaitEntry[] };

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (Array.isArray(s.bookings)) return { bookings: s.bookings, biz: s.biz || {}, fresh: [], waitlist: Array.isArray(s.waitlist) ? s.waitlist : [] };
    }
  } catch {}
  return { bookings: seedBookings(), biz: {}, fresh: [], waitlist: [] };
}

let state: State = load();
const subs = new Set<() => void>();
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ bookings: state.bookings, biz: state.biz, waitlist: state.waitlist }));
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
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.bookings)) {
        state = { ...state, bookings: saved.bookings, waitlist: Array.isArray(saved.waitlist) ? saved.waitlist : state.waitlist };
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
  state = { bookings: seedBookings(), biz: {}, fresh: [], waitlist: [] };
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
