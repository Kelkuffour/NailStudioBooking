// Pinch to zoom a time grid on a touch screen: fingers apart shows fewer hours bigger,
// fingers together fits more of the day (and more bookings) on screen.
// The zoom is a height per hour in pixels. The time under the fingers stays put.
import { useEffect, useRef } from 'react';

export const ZOOM_MAX = 200; // px per hour
const ZOOM_KEY = 'slotted-zoom';

export function readZoom(): number | null {
  try {
    const v = Number(localStorage.getItem(ZOOM_KEY));
    return v > 0 ? v : null;
  } catch {
    return null;
  }
}
export function saveZoom(v: number) {
  try {
    localStorage.setItem(ZOOM_KEY, String(Math.round(v)));
  } catch {}
}

type Opts = {
  /** Current height of one hour, or null before the owner has zoomed. */
  value: number | null;
  onChange: (pxPerHour: number) => void;
  /** The tall element holding the hours; it grows and shrinks with the zoom. Null turns pinch off. */
  content: () => HTMLElement | null;
  /** Hours shown in the grid. */
  hours: number;
  /** Smallest useful height of an hour, given the space on screen. */
  min: () => number;
  /** The box that scrolls the hours; defaults to the nearest scrolling parent (or the page). */
  scroller?: () => HTMLElement | null;
};

// The nearest element that scrolls an element vertically (the page if none).
function scrollParent(el: HTMLElement): HTMLElement {
  for (let n = el.parentElement; n; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n;
  }
  return (document.scrollingElement as HTMLElement) || document.documentElement;
}

export function usePinchZoom(ref: React.RefObject<HTMLElement | null>, opts: Opts) {
  const latest = useRef(opts);
  latest.current = opts;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let start: { d: number; v: number; y: number; h: number; mid: number; content: HTMLElement; min: number; gen: number } | null = null;
    let raf = 0;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const midY = (t: TouchList) => (t[0].clientY + t[1].clientY) / 2;

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      const o = latest.current;
      const content = o.content();
      if (!content || !o.hours) return;
      const v = o.value ?? content.getBoundingClientRect().height / o.hours;
      const mid = midY(e.touches);
      // y: how far down the day the fingers are, in pixels at the starting zoom.
      const r = content.getBoundingClientRect();
      start = { d: dist(e.touches), v, y: mid - r.top, h: r.height, mid, content, min: Math.min(o.min(), v), gen: 0 };
      el.classList.add('is-pinching');
    };
    const onMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 2) return;
      e.preventDefault(); // zoom the calendar, not the page
      const s = start;
      const v = Math.max(s.min, Math.min(ZOOM_MAX, s.v * (dist(e.touches) / s.d)));
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        latest.current.onChange(v);
        // Once the grid has redrawn at the new height (it can take a frame or two),
        // scroll so the same time stays under the fingers.
        // The anchor uses the grid's real height, so it stays right even when the
        // whole-day fit stretches the rows past the zoom asked for.
        const id = ++s.gen;
        let frames = 8;
        const keep = () => {
          if (id !== s.gen) return; // a newer move has taken over
          const now = s.content.getBoundingClientRect();
          const scale = now.height / s.h;
          const off = now.top - (s.mid - s.y * scale);
          if (Math.abs(off) > 0.5) ((latest.current.scroller?.() || scrollParent(s.content)) as HTMLElement).scrollTop += off;
          if (--frames > 0) requestAnimationFrame(keep);
        };
        requestAnimationFrame(keep);
      });
    };
    const onEnd = (e: TouchEvent) => {
      if (!start || e.touches.length >= 2) return;
      start = null;
      el.classList.remove('is-pinching');
      const v = latest.current.value;
      if (v) saveZoom(v);
    };
    // Safari's own pinch gesture would zoom the whole page.
    const stopGesture = (e: Event) => e.preventDefault();

    // Capture, so the pinch sees both fingers even where the grid keeps them from the calendar.
    el.addEventListener('touchstart', onStart, { passive: true, capture: true });
    el.addEventListener('touchmove', onMove, { passive: false, capture: true });
    el.addEventListener('touchend', onEnd, { capture: true });
    el.addEventListener('touchcancel', onEnd, { capture: true });
    el.addEventListener('gesturestart', stopGesture);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('touchstart', onStart, { capture: true });
      el.removeEventListener('touchmove', onMove, { capture: true });
      el.removeEventListener('touchend', onEnd, { capture: true });
      el.removeEventListener('touchcancel', onEnd, { capture: true });
      el.removeEventListener('gesturestart', stopGesture);
    };
  }, []);
}
