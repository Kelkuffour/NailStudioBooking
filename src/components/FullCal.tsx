import React, { useEffect, useRef } from 'react';
// FullCalendar v7, built from source by scripts/build-fullcalendar.mjs (see vendor/fullcalendar/LICENSES.md)
import { Calendar, dayGridPlugin, timeGridPlugin, interactionPlugin, breezyTheme } from '../../vendor/fullcalendar/fullcalendar.js';
import type { Booking, Business } from '../data';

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
};

export function FullCal(props: Props) {
  const el = useRef<HTMLDivElement>(null);
  const cal = useRef<any>(null);
  const latest = useRef(props);
  latest.current = props;

  const { biz } = props;
  const open = Object.values(biz.hours).filter(Boolean) as [number, number][];
  const minOpen = open.length ? Math.min(...open.map((h) => h[0])) : 8 * 60;
  const maxClose = open.length ? Math.max(...open.map((h) => h[1])) : 20 * 60;

  useEffect(() => {
    if (!el.current) return;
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
      snapDuration: '00:15:00',
      expandRows: true,
      dayMaxEvents: 3,
      editable: true,
      eventDurationEditable: false,
      eventTimeFormat: { hour: 'numeric', minute: '2-digit', meridiem: 'short' },
      slotHeaderFormat: { hour: 'numeric', meridiem: 'short' },
      scrollTime: hhmm(props.scrollMins ?? Math.max(minOpen, Math.min(new Date().getHours() * 60 - 60, maxClose - 240))),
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
    <div className={`slcal-wrap is-${props.mode}`}>
      <div className={`slcal is-${props.mode}`} ref={el} />
    </div>
  );
}
