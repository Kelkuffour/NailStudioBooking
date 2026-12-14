// Rose's bookings, requests, waitlist and time off, from the real database when it is on
// (signed in, with live updates) or from this browser's demo store when it is not.
import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { BUSINESSES, type Booking, type WaitEntry } from '../data';
import { resetLink } from './reset';
import { remote, fromRow, toDbStatus, type BookingRow } from '../lib/remote';
import { useStore, setStatus, addBlock, removeBlock, removeWait, type Block } from '../lib/store';

const SLUG = BUSINESSES[0].slug;
const DAY = 86400000;

export type OwnerData = {
  mode: 'demo' | 'live';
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

function useDemo(): OwnerData {
  const s = useStore();
  return {
    mode: 'demo',
    linked: true,
    loading: false,
    error: '',
    bookings: s.bookings.filter((b) => b.biz === SLUG),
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

  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((e, s) => {
      setSession(s);
      if (e === 'PASSWORD_RECOVERY') setRecovering(true);
    });
    return () => data.subscription.unsubscribe();
  }, [db]);

  const load = useCallback(async () => {
    if (!session) return;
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
      setBookings((bk.data as BookingRow[]).map((r) => fromRow(r, SLUG)));
      setBlocks((bl.data as { id: string; starts_at: string; ends_at: string; reason: string | null }[]).map((b) => ({ id: b.id, start: Date.parse(b.starts_at), end: Date.parse(b.ends_at), reason: b.reason || undefined })));
      setWaitlist(
        (wl.data as { id: string; day: string; client_name: string; client_phone: string; created_at: string; services: { key: string } | null }[]).map((w) => ({
          id: w.id, biz: SLUG, day: Date.parse(w.day), serviceId: w.services?.key || '', client: w.client_name, phone: w.client_phone, createdAt: Date.parse(w.created_at),
        })),
      );
      setError('');
    } catch (e) {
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
    const ch = db
      .channel('owner-' + bid)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `business_id=eq.${bid}` }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'blocks', filter: `business_id=eq.${bid}` }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'waitlist', filter: `business_id=eq.${bid}` }, () => load())
      .subscribe();
    const onShow = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      db.removeChannel(ch);
      document.removeEventListener('visibilitychange', onShow);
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
      return /invalid/i.test(e.message) ? 'That email and password don’t match. Check them and try again.' : 'Couldn’t sign in. Check your connection and try again.';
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
      return e.status === 429 || /rate|seconds/i.test(e.message)
        ? 'Too many tries. Wait a minute, then send it again.'
        : 'Couldn’t send the link. Check your connection and try again.';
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
      return 'Couldn’t save the password. Check your connection and try again.';
    },
  };
}
