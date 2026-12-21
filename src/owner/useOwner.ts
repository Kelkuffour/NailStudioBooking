// Rose's bookings, requests, waitlist and time off, from the real database when it is on
// (signed in, with live updates) or from this browser's demo store when it is not.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Session } from '@supabase/supabase-js';
import { BUSINESSES, type Booking, type WaitEntry } from '../data';
import { resetLink } from './reset';
import { remote, fromRow, toDbStatus, type BookingRow } from '../lib/remote';
import { useStore, setStatus, addBlock, removeBlock, removeWait, type Block } from '../lib/store';

const SLUG = BUSINESSES[0].slug;
const DAY = 86400000;

// Why a sign-in, reset or password change failed, in Rose's words. Supabase's error code and status
// tell the cases apart; an unknown one is named so a screenshot shows the cause.
type AuthFailure = { status?: number; code?: string; message: string };
function authProblem(e: AuthFailure, what: string, step: string): string {
  console.warn(`[Nails Voyage] ${step} failed`, e.status, e.code, e.message);
  const code = e.code || '';
  if (e.status === 429 || /rate_limit/.test(code) || /rate limit|after \d+ seconds/i.test(e.message)) return 'Too many tries. Wait a few minutes, then try again.';
  if (!e.status) return 'Can’t reach the booking database. If your internet works, the database may be paused: open the Supabase dashboard and restore the project.';
  if (e.status >= 500) return 'The booking database isn’t answering right now. If this keeps happening, check the Supabase dashboard.';
  if (/invalid api key|no api key/i.test(e.message)) return 'The site’s database key is wrong. Check SUPABASE_ANON_KEY in Vercel’s settings.';
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(e.message)) return 'This email isn’t confirmed yet. Open the confirmation email from Supabase, then sign in.';
  return `${what} (${code || `error ${e.status}`}). Try again, or send this message to your developer.`;
}

/** How fresh the lists are: live updates on, no internet, still connecting, or sample data. */
export type LiveState = 'live' | 'offline' | 'connecting' | 'demo';

export type OwnerData = {
  mode: 'demo' | 'live';
  live: LiveState;
  /** when the lists last loaded */
  syncedAt: number;
  /** requests that arrived while the page was open, until Rose looks at them */
  newIds: string[];
  seenRequests: () => void;
  // live only: undefined while checking, null when signed out
  session?: Session | null;
  linked: boolean; // the signed-in login runs this business
  loading: boolean;
  error: string;
  bookings: Booking[];
  blocks: Block[];
  waitlist: WaitEntry[];
  setStatus: (id: string, status: Booking['status']) => Promise<void>;
  addBlock: (b: Omit<Block, 'id'>) => Promise<void>;
  removeBlock: (id: string) => Promise<void>;
  removeWait: (id: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<string>;
  signOut: () => Promise<void>;
  /** live only: signed in from a reset email and still to choose a new password */
  recovering: boolean;
  /** live only: the reset link had expired or was already used */
  resetExpired: boolean;
  sendReset: (email: string) => Promise<string>;
  setPassword: (password: string) => Promise<string>;
};

export function useOwner(): OwnerData {
  return remote ? useLive() : useDemo();
}

// The browser's own online flag, kept current.
const onlineEvents = (fn: () => void) => {
  addEventListener('online', fn);
  addEventListener('offline', fn);
  return () => {
    removeEventListener('online', fn);
    removeEventListener('offline', fn);
  };
};
const useOnline = () => useSyncExternalStore(onlineEvents, () => navigator.onLine);

// Pending requests that weren't there when the page first loaded.
function useNewRequests(bookings: Booking[], ready: boolean) {
  const known = useRef<Set<string> | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    if (!ready) return;
    const pending = bookings.filter((b) => b.status === 'pending').map((b) => b.id);
    if (!known.current) {
      known.current = new Set(pending);
      return;
    }
    const added = pending.filter((id) => !known.current!.has(id));
    added.forEach((id) => known.current!.add(id));
    if (added.length) setIds((l) => [...l, ...added]);
  }, [bookings, ready]);
  return [ids, useCallback(() => setIds((l) => (l.length ? [] : l)), [])] as const;
}

function useDemo(): OwnerData {
  const s = useStore();
  const bookings = s.bookings.filter((b) => b.biz === SLUG);
  const [newIds, seenRequests] = useNewRequests(s.bookings, true);
  const [syncedAt] = useState(Date.now);
  return {
    mode: 'demo',
    live: 'demo',
    syncedAt,
    newIds,
    seenRequests,
    linked: true,
    loading: false,
    error: '',
    bookings,
    blocks: s.blocks,
    waitlist: s.waitlist.filter((w) => w.biz === SLUG),
    setStatus: async (id, st) => void setStatus(id, st),
    addBlock: async (b) => addBlock(b),
    removeBlock: async (id) => removeBlock(id),
    removeWait: async (id) => removeWait(id),
    signIn: async () => '',
    signOut: async () => {},
    recovering: false,
    resetExpired: false,
    sendReset: async () => '',
    setPassword: async () => '',
  };
}

function useLive(): OwnerData {
  const db = remote!;
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [bid, setBid] = useState<string | null>(null);
  const [linked, setLinked] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [waitlist, setWaitlist] = useState<WaitEntry[]>([]);
  const [recovering, setRecovering] = useState(resetLink === 'recovery');
  const [channel, setChannel] = useState<'connecting' | 'live'>('connecting');
  const [syncedAt, setSyncedAt] = useState(0);
  const online = useOnline();
  const [newIds, seenRequests] = useNewRequests(bookings, !loading && !!session);

  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((e, s) => {
      setSession(s);
      if (e === 'PASSWORD_RECOVERY') setRecovering(true);
    });
    return () => data.subscription.unsubscribe();
  }, [db]);

  // Only the latest load may update the lists: an older, slower answer arriving last would show stale data.
  const loads = useRef(0);
  const load = useCallback(async () => {
    if (!session) return;
    const mine = ++loads.current;
    try {
      const uid = session.user.id;
      const { data: biz, error: e1 } = await db.from('businesses').select('id').eq('slug', SLUG).maybeSingle();
      if (e1) throw e1;
      const { data: me } = await db.from('members').select('business_id').eq('user_id', uid).eq('business_id', biz?.id ?? '');
      if (!biz || !me?.length) {
        setLinked(false);
        setLoading(false);
        return;
      }
      setLinked(true);
      setBid(biz.id);
      const since = new Date(Date.now() - 170 * DAY).toISOString(); // 12 weeks for Insights, and the 12 before to compare
      const today = new Date().toISOString().slice(0, 10);
      const [bk, bl, wl] = await Promise.all([
        db.from('bookings').select('*, services(key)').eq('business_id', biz.id).gte('starts_at', since).order('starts_at').limit(3000),
        db.from('blocks').select('*').eq('business_id', biz.id).gte('ends_at', new Date().toISOString()).order('starts_at'),
        db.from('waitlist').select('*, services(key)').eq('business_id', biz.id).gte('day', today).order('day'),
      ]);
      const err = bk.error || bl.error || wl.error;
      if (err) throw err;
      if (mine !== loads.current) return;
      setBookings((bk.data as BookingRow[]).map((r) => fromRow(r, SLUG)));
      setBlocks((bl.data as { id: string; starts_at: string; ends_at: string; reason: string | null }[]).map((b) => ({ id: b.id, start: Date.parse(b.starts_at), end: Date.parse(b.ends_at), reason: b.reason || undefined })));
      setWaitlist(
        (wl.data as { id: string; day: string; client_name: string; client_phone: string; created_at: string; services: { key: string } | null }[]).map((w) => ({
          id: w.id, biz: SLUG, day: Date.parse(w.day), serviceId: w.services?.key || '', client: w.client_name, phone: w.client_phone, createdAt: Date.parse(w.created_at),
        })),
      );
      setError('');
      setSyncedAt(Date.now());
    } catch (e) {
      if (mine !== loads.current) return;
      setError('Couldn’t load your bookings. Check your connection and pull down to try again.');
      console.warn(e);
    }
    setLoading(false);
  }, [db, session]);

  useEffect(() => {
    if (session === null) setLoading(false);
    if (!session) return;
    setLoading(true);
    load();
  }, [session, load]);

  // Live updates: a new request or a change elsewhere reloads the lists.
  useEffect(() => {
    if (!bid) return;
    // A burst of changes (a request and its details, or several at once) reloads once, not once per change.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 400);
    };
    const ch = db
      .channel('owner-' + bid)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `business_id=eq.${bid}` }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'blocks', filter: `business_id=eq.${bid}` }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'waitlist', filter: `business_id=eq.${bid}` }, soon)
      .subscribe((status) => setChannel(status === 'SUBSCRIBED' ? 'live' : 'connecting'));
    const onShow = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onShow);
    addEventListener('online', load);
    return () => {
      clearTimeout(timer);
      db.removeChannel(ch);
      setChannel('connecting');
      document.removeEventListener('visibilitychange', onShow);
      removeEventListener('online', load);
    };
  }, [db, bid, load]);

  const run = async (p: PromiseLike<{ error: unknown }>) => {
    const { error: e } = await p;
    if (e) {
      setError('That didn’t save. Check your connection and try again.');
      throw e;
    }
    await load();
  };

  return {
    mode: 'live',
    live: !online ? 'offline' : channel,
    syncedAt,
    newIds,
    seenRequests,
    session,
    linked,
    loading,
    error,
    bookings,
    blocks,
    waitlist,
    setStatus: async (id, st) => {
      setBookings((list) => list.map((b) => (b.id === id ? { ...b, status: st } : b)));
      await run(db.from('bookings').update({ status: toDbStatus(st) }).eq('id', id));
    },
    addBlock: async (b) => run(db.from('blocks').insert({ business_id: bid, starts_at: new Date(b.start).toISOString(), ends_at: new Date(b.end).toISOString(), reason: b.reason || null })),
    removeBlock: async (id) => run(db.from('blocks').delete().eq('id', id)),
    removeWait: async (id) => run(db.from('waitlist').delete().eq('id', id)),
    signIn: async (email, password) => {
      const { error: e } = await db.auth.signInWithPassword({ email: email.trim(), password });
      if (!e) return '';
      if (e.code === 'invalid_credentials' || /invalid login credentials/i.test(e.message)) return 'That email and password don’t match. Check them and try again.';
      return authProblem(e, 'Couldn’t sign in', 'sign-in');
    },
    signOut: async () => {
      await db.auth.signOut();
      setBookings([]);
      setBid(null);
      setRecovering(false);
    },
    recovering: recovering && !!session,
    resetExpired: resetLink === 'expired',
    sendReset: async (email) => {
      const { error: e } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/admin/` });
      if (!e) return '';
      return authProblem(e, 'Couldn’t send the link', 'password reset');
    },
    setPassword: async (password) => {
      const { error: e } = await db.auth.updateUser({ password });
      if (!e) {
        setRecovering(false);
        return '';
      }
      if (e.code === 'same_password') return 'That’s your current password. Choose a new one.';
      if (e.code === 'weak_password') return 'Choose a longer password, with letters and numbers.';
      if (e.status === 401 || e.code === 'session_not_found') return 'This reset link has run out. Send yourself a new one.';
      return authProblem(e, 'Couldn’t save the password', 'password change');
    },
  };
}
