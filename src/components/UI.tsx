import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { IconX } from './Icons';

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

// Keeps Tab inside a dialog, closes on Escape, and hands focus back to
// whatever opened the dialog when it closes.
export function useFocusTrap(ref: React.RefObject<HTMLElement | null>, active: boolean, onEscape?: () => void, initial?: string) {
  useEffect(() => {
    if (!active) return;
    const opener = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const first = (initial && el.querySelector<HTMLElement>(initial)) || el.querySelector<HTMLElement>(FOCUSABLE) || el;
      first.focus({ preventScroll: true });
    }, 60);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onEscape) {
        e.stopPropagation();
        onEscape();
        return;
      }
      if (e.key !== 'Tab' || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', key);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', key);
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, [active]);
}

export function Sheet({ open, onClose, title, children, wide, initial }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean; initial?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(open);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (open) {
      setShown(true);
      setLeaving(false);
    } else if (shown) {
      setLeaving(true);
      const t = setTimeout(() => setShown(false), 200);
      return () => clearTimeout(t);
    }
  }, [open]);
  useFocusTrap(ref, open && shown, onClose, initial);
  if (!shown) return null;
  return (
    <div className={`sheet-scrim${leaving ? ' is-leaving' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet${wide ? ' sheet-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sheet-title" ref={ref}>
        <div className="sheet-head">
          <h2 id="sheet-title">{title}</h2>
          <button className="icon-btn sheet-x" onClick={onClose} aria-label="Close">
            <IconX />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

// Toasts. An optional action (usually Undo) stays for 6 seconds so there is time to use it.
type Action = { label: string; onClick?: () => void; href?: string };
type T = { id: number; text: string; tone?: 'new' | 'ok' | 'plain' | 'error'; action?: Action };
let toasts: T[] = [];
const tsubs = new Set<() => void>();
const emit = () => tsubs.forEach((f) => f());
export function dismissToast(id: number) {
  toasts = toasts.filter((x) => x.id !== id);
  emit();
}
export function toast(text: string, tone: T['tone'] = 'plain', action?: Action) {
  const t = { id: Date.now() + Math.random(), text, tone, action };
  toasts = [...toasts.slice(-2), t];
  emit();
  setTimeout(() => dismissToast(t.id), action ? 6000 : 3200);
  return t.id;
}
export function Toaster() {
  const list = useSyncExternalStore(
    (f) => {
      tsubs.add(f);
      return () => tsubs.delete(f);
    },
    () => toasts,
  );
  const errors = list.filter((t) => t.tone === 'error');
  const rest = list.filter((t) => t.tone !== 'error');
  const render = (t: T) => (
    <div key={t.id} className={`toast toast-${t.tone}`}>
      <span>{t.text}</span>
      {t.action &&
        (t.action.href ? (
          <a className="toast-act" href={t.action.href} target="_blank" rel="noreferrer" onClick={() => dismissToast(t.id)}>
            {t.action.label}
          </a>
        ) : (
          <button
            className="toast-act"
            onClick={() => {
              t.action!.onClick?.();
              dismissToast(t.id);
            }}
          >
            {t.action.label}
          </button>
        ))}
    </div>
  );
  return (
    <div className="toaster">
      <div role="alert" aria-live="assertive">{errors.map(render)}</div>
      <div role="status" aria-live="polite">{rest.map(render)}</div>
    </div>
  );
}

export async function copyText(text: string, label = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast(label, 'ok');
  } catch {
    toast("Couldn't copy here. Press and hold the text to copy it instead.", 'error');
  }
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={checked} className={`toggle${checked ? ' is-on' : ''}`} onClick={() => onChange(!checked)}>
      <span className="toggle-track">
        <span className="toggle-knob" />
      </span>
      <span>{label}</span>
    </button>
  );
}

export const useMedia = (q: string) =>
  useSyncExternalStore(
    (f) => {
      const m = window.matchMedia(q);
      m.addEventListener('change', f);
      return () => m.removeEventListener('change', f);
    },
    () => window.matchMedia(q).matches,
  );

export function useNow(every = 30000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

export const useOnline = () =>
  useSyncExternalStore(
    (f) => {
      window.addEventListener('online', f);
      window.addEventListener('offline', f);
      return () => {
        window.removeEventListener('online', f);
        window.removeEventListener('offline', f);
      };
    },
    () => navigator.onLine,
  );

export function OfflineBar({ text }: { text: string }) {
  const online = useOnline();
  if (online) return null;
  return (
    <div className="offline" role="status">
      <span className="offline-dot" aria-hidden="true" />
      {text}
    </div>
  );
}

// Ghana mobile numbers: accepts 024…, 24…, +233 24…, 233 24… and returns
// the 9 national digits, or '' if it can't be a valid number.
export function nationalDigits(raw: string) {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('233')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return d;
}
export function formatPhone(raw: string) {
  const d = nationalDigits(raw).slice(0, 9);
  if (!d) return '';
  const full = `0${d}`;
  return [full.slice(0, 3), full.slice(3, 6), full.slice(6)].filter(Boolean).join(' ');
}

// Fades the edges of a sideways scroller, but only on a side that has more to scroll.
export function useEdgeFade(ref: React.RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      // A few pixels of scroll is not "more to see": only fade once a real step is hidden.
      el.classList.toggle('fade-l', el.scrollLeft > 8);
      el.classList.toggle('fade-r', el.scrollLeft < max - 8);
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', update); ro.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

// Two icons stacked in one spot: the outgoing one blurs and fades as the other comes in.
export function SwapIcon({ on, a, b }: { on: boolean; a: React.ReactNode; b: React.ReactNode }) {
  return (
    <span className="swap-ic" aria-hidden="true">
      <span className={on ? 'is-on' : ''}>{a}</span>
      <span className={on ? '' : 'is-on'}>{b}</span>
    </span>
  );
}
