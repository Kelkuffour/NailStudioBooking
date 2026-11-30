// Data loading with honest feedback.
//
// The demo reads from localStorage, which is instant, so it adds a realistic network
// delay the first time each resource is opened (DEMO_LATENCY_MS). In the real app,
// replace `fetchDemo` with the Supabase query; the hook and the screens stay the same.
//
// Rules this hook enforces:
// - Cached data renders immediately. No skeleton for anything already loaded.
// - A skeleton only becomes visible if loading takes longer than SHOW_AFTER_MS (300 ms),
//   so quick loads never flash. Until then the skeleton is laid out but invisible,
//   which holds the space and prevents layout shift.
// - A failed load (offline here) ends in an error state with a retry, never a stuck skeleton.
import { useCallback, useEffect, useRef, useState } from 'react';
import { DEMO_LATENCY_MS } from '../config';

export const SHOW_AFTER_MS = 300;

const loaded = new Set<string>();
export const isCached = (key: string) => loaded.has(key);
export const forgetCache = () => loaded.clear();

function latency() {
  try {
    const o = localStorage.getItem('slotted-latency'); // lets tests and demos tune the delay
    if (o !== null) return Math.max(0, Number(o) || 0);
  } catch {}
  return DEMO_LATENCY_MS;
}

function fetchDemo(key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!navigator.onLine) {
      setTimeout(() => reject(new Error('offline')), 400);
      return;
    }
    setTimeout(() => {
      if (!navigator.onLine) reject(new Error('offline'));
      else {
        loaded.add(key);
        resolve();
      }
    }, latency());
  });
}

export type LoadState = 'loading' | 'ready' | 'error';

export function useResource(key: string) {
  const [state, setState] = useState<LoadState>(() => (loaded.has(key) ? 'ready' : 'loading'));
  const [visible, setVisible] = useState(false); // skeleton visible yet (after 300 ms)?
  const [attempt, setAttempt] = useState(0);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    if (loaded.has(key)) {
      setState('ready');
      return;
    }
    setState('loading');
    setVisible(false);
    const t = setTimeout(() => live.current && setVisible(true), SHOW_AFTER_MS);
    let cancelled = false;
    fetchDemo(key).then(
      () => !cancelled && setState('ready'),
      () => !cancelled && setState('error'),
    );
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { state, showSkeleton: state === 'loading' && visible, retry };
}
