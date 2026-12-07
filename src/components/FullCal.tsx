import React, { useEffect, useRef } from 'react';
// FullCalendar v7, built from source by scripts/build-fullcalendar.mjs (see vendor/fullcalendar/LICENSES.md)
import { Calendar, dayGridPlugin, timeGridPlugin, interactionPlugin, breezyTheme } from '../../vendor/fullcalendar/fullcalendar.js';
import type { Booking, Business } from '../data';
import { usePinchZoom } from '../lib/pinch';

// The owner's calendar. Our own toolbar drives it (view, date); FullCalendar draws the grid,
// handles clicks and lets the owner drag a booking to a new time.

export type CalMode = 'day' | 'week' | 'month';
const VIEW: Record<CalMode, string> = { day: 'timeGridDay', week: 'timeGridWeek', month: 'dayGridMonth' };

// Staff colours in the brand: emerald, then zinc greys.
const STAFF_COLORS = ['#10b981', '#3f3f46', '#a1a1aa', '#047857', '#71717a', '#6ee7b7'];
export const staffColor = (biz: Business, staffId: string) => STAFF_COLORS[Math.max(0, biz.staff.findIndex((s) => s.id === staffId)) % STAFF_COLORS.length];

const hhmm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}:00`;

type Props = {
  biz: Business;
  mode: CalMode;
  date: number;
  bookings: Booking[];
  now: number;
  fresh?: string[];
  selected?: string;
  onPick: (b: Booking, el: HTMLElement) => void;
  onMove: (b: Booking, start: number, end: number) => void;
  onDay: (day: number) => void;
  /** Show this many days from `date` instead of a calendar week (used by the landing preview). */
  dayCount?: number;
  /** Minutes after midnight to scroll to first; defaults to about an hour before now. */
  scrollMins?: number;
  /** Height of one hour in day and week views (pinch to zoom); null fits the grid to the panel. */
  hourPx?: number | null;
  onHourPx?: (px: number) => void;
};

// The element that scrolls the hours inside FullCalendar's time grid.
function timeScroller(root: HTMLElement) {
  let best: HTMLElement | null = null;
  for (const n of root.querySelectorAll<HTMLElement>('*')) {
    const oy = getComputedStyle(n).overflowY;
    // The box that holds the time rows, whether or not the day currently overflows it.
    if ((oy === 'auto' || oy === 'scroll') && n.querySelector('[data-time]') && (!best || n.scrollHeight > best.scrollHeight)) best = n;
  }
  return best;
}

// In day and week views a booking's name wraps inside its block. Show only the whole lines
// that fit, ending in an ellipsis, so no line is cut in half at the bottom of a short block.
function fitEvents(root: HTMLElement) {
  for (const ev of root.querySelectorAll<HTMLElement>('.sl-ev')) {
    const col = ev.querySelector<HTMLElement>('.flex-col');
    const title = col?.children[1] as HTMLElement | undefined;
    if (!col || !title) continue;
    title.style.removeProperty('-webkit-line-clamp');
    title.style.removeProperty('display'); // it may have been hidden at a smaller zoom
    title.classList.remove('is-clamped');
    const cs = getComputedStyle(title);
    const lh = parseFloat(cs.lineHeight) || 16;
    const room = ev.getBoundingClientRect().bottom - title.getBoundingClientRect().top - parseFloat(cs.paddingTop) - 2;
    const lines = Math.floor(room / lh + 0.05);
    if (title.scrollHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) <= lines * lh + 1) continue;
    title.classList.add('is-clamped');
    if (lines < 1) title.style.setProperty('display', 'none');
    else title.style.setProperty('-webkit-line-clamp', String(lines));
  }
}

export function FullCal(props: Props) {
  const el = useRef<HTMLDivElement>(null);
  const cal = useRef<any>(null);
  const latest = useRef(props);
  latest.current = props;
  const wrap = useRef<HTMLDivElement>(null);
  const fitRef = useRef<() => void>(() => {});

  const { biz } = props;
  const open = Object.values(biz.hours).filter(Boolean) as [number, number][];
  const minOpen = open.length ? Math.min(...open.map((h) => h[0])) : 8 * 60;
  const maxClose = open.length ? Math.max(...open.map((h) => h[1])) : 20 * 60;

  useEffect(() => {
    if (!el.current) return;
    const root = el.current;
    let raf = 0;
    const fit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => fitEvents(root));
    };
    fitRef.current = fit;
    const ro = new ResizeObserver(fit);
    // FullCalendar's touch dragging follows one finger. Keep the second finger of a pinch
    // (and the pinch's movement) away from it, so a pinch never starts or bends a drag.
    const pinchOnly = (e: TouchEvent) => {
      if (e.touches.length > 1) e.stopPropagation();
    };
    const wrapEl = wrap.current!;
    wrapEl.addEventListener('touchstart', pinchOnly, { capture: true, passive: true });
    wrapEl.addEventListener('touchmove', pinchOnly, { capture: true, passive: true });
    ro.observe(root);
    const c = new Calendar(el.current, {
      plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin, breezyTheme],
      views: { timeGridN: { type: 'timeGrid', duration: { days: props.dayCount || 3 } } },
      initialView: props.dayCount ? 'timeGridN' : VIEW[props.mode],
      initialDate: new Date(props.date),
      headerToolbar: false,
      firstDay: 1,
      height: '100%',
      allDaySlot: false,
      nowIndicator: true,
      slotDuration: '00:30:00',
      // 33px per half hour until the owner pinches (the labels no longer set a minimum).
      slotMinHeight: (props.hourPx || 66) / 2,
      snapDuration: '00:15:00',
      // No slide-back animation when a drag is cancelled: FullCalendar only removes the
      // floating copy when that animation reports it has ended, and phones can miss that
      // signal, which left a stuck copy of the booking on screen.
      dragRevertDuration: 0,
      expandRows: true,
      dayMaxEvents: 3,
      // Bookings at the same time sit side by side, never on top of each other's text.
      slotEventOverlap: false,
      editable: true,
      eventDurationEditable: false,
      eventTimeFormat: { hour: 'numeric', minute: '2-digit', meridiem: 'short' },
      slotHeaderFormat: { hour: 'numeric', meridiem: 'short' },
      scrollTime: hhmm(props.scrollMins ?? Math.max(minOpen, Math.min(new Date().getHours() * 60 - 60, maxClose - 240))),
      eventDidMount: fit,
      eventClick: (info: any) => {
        info.jsEvent?.preventDefault();
        const b = latest.current.bookings.find((x) => x.id === info.event.id);
        if (b) latest.current.onPick(b, info.el);
      },
      // Only allow a move to a time when that staff member is free and the shop is open.
      eventAllow: (span: any, moving: any) => {
        const b = latest.current.bookings.find((x) => x.id === moving?.id);
        if (!b) return false;
        const start = span.start.valueOf();
        const end = start + (b.end - b.start);
        if (start < Date.now()) return false;
        const d = new Date(start);
        const hrs = latest.current.biz.hours[d.getDay()];
        const mins = d.getHours() * 60 + d.getMinutes();
        if (!hrs || mins < hrs[0] || mins + (end - start) / 60000 > hrs[1]) return false;
        return !latest.current.bookings.some((x) => x.id !== b.id && x.staffId === b.staffId && x.status !== 'cancelled' && x.start < end && x.end > start);
      },
      eventDrop: (info: any) => {
        const b = latest.current.bookings.find((x) => x.id === info.event.id);
        if (!b) return info.revert();
        const start = info.event.start.valueOf();
        latest.current.onMove(b, start, start + (b.end - b.start));
      },
      dateClick: (info: any) => {
        if (info.view.type === 'dayGridMonth') latest.current.onDay(new Date(info.date).setHours(0, 0, 0, 0));
      },
    });
    c.render();
    cal.current = c;
    return () => {
      wrapEl.removeEventListener('touchstart', pinchOnly, { capture: true });
      wrapEl.removeEventListener('touchmove', pinchOnly, { capture: true });
      ro.disconnect();
      cancelAnimationFrame(raf);
      c.destroy();
      cal.current = null;
    };
  }, []);

  // View and date follow our toolbar.
  useEffect(() => {
    const c = cal.current;
    if (!c) return;
    const want = props.dayCount ? 'timeGridN' : VIEW[props.mode];
    if (c.view?.type !== want) c.changeView(want, new Date(props.date));
    else c.gotoDate(new Date(props.date));
  }, [props.mode, props.date]);

  // Pinch on a phone: fingers apart for bigger hours, together to fit more bookings on screen.
  const timed = !props.dayCount && props.mode !== 'month';
  usePinchZoom(wrap, {
    value: props.hourPx ?? null,
    onChange: (v) => latest.current.onHourPx?.(v),
    content: () => (el.current && latest.current.mode !== 'month' ? (timeScroller(el.current)?.firstElementChild as HTMLElement) || null : null),
    scroller: () => (el.current ? timeScroller(el.current) : null),
    hours: timed && props.onHourPx ? (maxClose - minOpen) / 60 : 0,
    // Smallest zoom fits the whole day in the panel (FullCalendar stretches rows to fill it).
    min: () => (el.current ? (timeScroller(el.current)?.clientHeight || 0) / ((maxClose - minOpen) / 60) : 0),
  });
  useEffect(() => {
    const c = cal.current;
    if (!c || !props.hourPx) return;
    c.setOption('slotMinHeight', props.hourPx / 2); // slots are 30 minutes
    // Refit the names once FullCalendar has redrawn at the new height.
    fitRef.current();
    const t = [setTimeout(() => fitRef.current(), 80), setTimeout(() => fitRef.current(), 300)];
    return () => t.forEach(clearTimeout);
  }, [props.hourPx]);

  // Opening hours shape the grid.
  useEffect(() => {
    const c = cal.current;
    if (!c) return;
    c.setOption('slotMinTime', hhmm(minOpen));
    c.setOption('slotMaxTime', hhmm(maxClose));
    c.setOption(
      'businessHours',
      Object.entries(biz.hours)
        .filter(([, h]) => h)
        .map(([d, h]) => ({ daysOfWeek: [Number(d)], startTime: hhmm(h![0]), endTime: hhmm(h![1]) })),
    );
  }, [biz.slug, minOpen, maxClose]);

  // Bookings become events. Only reset them when something visible changed, so a re-render
  // (the clock ticking, a toast) never interrupts a drag in progress.
  const minute = Math.floor(props.now / 60000);
  const sig = props.bookings.map((b) => `${b.id}:${b.start}:${b.end}:${b.staffId}:${b.status}`).join('|') + `#${(props.fresh || []).join(',')}#${props.selected || ''}#${minute}`;
  useEffect(() => {
    const c = cal.current;
    if (!c) return;
    const { bookings, fresh = [], selected, now } = props;
    c.setOption(
      'events',
      bookings.map((b) => {
        const svc = biz.services.find((s) => s.id === b.serviceId);
        const past = b.end < now;
        return {
          id: b.id,
          title: svc ? `${b.client} · ${svc.name}` : b.client,
          start: new Date(b.start),
          end: new Date(b.end),
          color: staffColor(biz, b.staffId),
          editable: !past && (b.status === 'confirmed' || b.status === 'pending'),
          className: [
            'sl-ev',
            `is-${b.status}`,
            past ? 'is-past' : '',
            fresh.includes(b.id) ? 'is-fresh' : '',
            selected === b.id ? 'is-selected' : '',
          ].filter(Boolean).join(' '),
        };
      }),
    );
  }, [sig, biz.slug]);

  return (
    <div className={`slcal-wrap is-${props.mode}`} ref={wrap}>
      <div className={`slcal is-${props.mode}`} ref={el} />
    </div>
  );
}
