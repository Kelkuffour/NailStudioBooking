import React, { useEffect, useLayoutEffect, useRef } from 'react';
import type { Booking, Business } from '../data';
import { dayStart } from '../data';
import { minsOf, timeStr, clock, WEEKDAYS, sameDay } from '../lib/time';

export const HOUR = 76;

function range(biz: Business) {
  const hs = Object.values(biz.hours).filter(Boolean) as [number, number][];
  const lo = Math.min(...hs.map((h) => h[0]));
  const hi = Math.max(...hs.map((h) => h[1]));
  return [Math.floor(lo / 60), Math.ceil(hi / 60)];
}

// Side-by-side lanes for bookings that overlap within one day column.
function lanes(list: Booking[]) {
  const sorted = [...list].sort((a, b) => a.start - b.start || b.end - a.end);
  const out = new Map<string, { lane: number; of: number }>();
  let cluster: Booking[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = 0;
  const flush = () => {
    cluster.forEach((b) => (out.get(b.id)!.of = laneEnds.length));
    cluster = [];
    laneEnds = [];
  };
  for (const b of sorted) {
    if (cluster.length && b.start >= clusterEnd) flush();
    let lane = laneEnds.findIndex((e) => e <= b.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(b.end);
    } else laneEnds[lane] = b.end;
    out.set(b.id, { lane, of: 1 });
    cluster.push(b);
    clusterEnd = Math.max(clusterEnd, b.end);
  }
  flush();
  return out;
}

const initials = (n: string) => n.split(' ').map((w) => w[0]).slice(0, 2).join('');

export function WeekGrid({
  biz,
  days,
  bookings,
  now,
  fresh,
  selected,
  onPick,
  focusMins,
  embedded,
}: {
  biz: Business;
  days: number[];
  bookings: Booking[];
  now: number;
  fresh: string[];
  selected?: string | null;
  onPick: (b: Booking, el: HTMLElement) => void;
  focusMins?: number; // scroll so this time of day is in view
  embedded?: boolean; // inside a marketing picture: never scroll the page
}) {
  const [h0, h1] = range(biz);
  const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i);
  const scroller = useRef<HTMLDivElement>(null);
  const nowMins = minsOf(now);
  const showNow = days.some((d) => sameDay(d, now)) && nowMins >= h0 * 60 && nowMins <= h1 * 60;
  const nowTop = ((nowMins - h0 * 60) / 60) * HOUR;
  const tz = (() => {
    const o = -new Date().getTimezoneOffset() / 60;
    return o === 0 ? 'GMT' : `GMT${o > 0 ? '+' : ''}${o}`;
  })();

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const target = focusMins !== undefined ? ((focusMins - h0 * 60) / 60) * HOUR - 50 : showNow ? nowTop - 120 : (() => {
      const first = bookings.filter((b) => days.some((d) => sameDay(d, b.start))).sort((a, b) => minsOf(a.start) - minsOf(b.start))[0];
      return first ? ((minsOf(first.start) - h0 * 60) / 60) * HOUR - 24 : 0;
    })();
    el.scrollTop = Math.max(0, target);
  }, [days[0], days.length, biz.slug]);

  // Bring a freshly added booking into view.
  useEffect(() => {
    if (!fresh.length || embedded) return;
    const el = scroller.current?.querySelector<HTMLElement>('.blk.is-fresh');
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [fresh.join()]);

  const staffOf = (id: string) => biz.staff.find((s) => s.id === id);
  const svcOf = (id: string) => biz.services.find((s) => s.id === id);

  return (
    <div className={`wk${days.length === 1 ? ' is-day' : ''}`} style={{ ['--cols' as any]: days.length }}>
      <div className="wk-head">
        <div className="wk-tz">{tz}</div>
        {days.map((d) => {
          const dt = new Date(d);
          const today = sameDay(d, now);
          const closed = !biz.hours[dt.getDay()];
          return (
            <div key={d} className={`wk-day${today ? ' is-today' : ''}`}>
              <span className="wk-wd">{WEEKDAYS[dt.getDay()]}</span>
              <span className="wk-n">{dt.getDate()}</span>
              {closed && <span className="wk-closed">Closed</span>}
            </div>
          );
        })}
      </div>
      <div className="wk-body" ref={scroller}>
        <div className="wk-inner" style={{ height: hours.length * HOUR }}>
          <div className="wk-axis">
            {hours.map((h) => {
              const c = clock(h * 60);
              return (
                <div key={h} className="wk-hour" style={{ top: (h - h0) * HOUR }}>
                  {c.hm.replace(':00', '')} {c.ap}
                </div>
              );
            })}
            {showNow && (
              <div className="now-pill" style={{ top: nowTop }}>
                {clock(nowMins).hm}
              </div>
            )}
          </div>
          {days.map((d) => {
            const dt = new Date(d);
            const hrs = biz.hours[dt.getDay()];
            const list = bookings.filter((b) => sameDay(b.start, d));
            const lay = lanes(list);
            const isPastDay = dayStart(now).getTime() > d;
            return (
              <div key={d} className={`wk-col${!hrs ? ' is-closed' : ''}`}>
                {hours.map((h) => (
                  <div key={h} className="wk-line" style={{ top: (h - h0) * HOUR }} />
                ))}
                {hrs && hrs[0] > h0 * 60 && <div className="wk-off" style={{ top: 0, height: ((hrs[0] - h0 * 60) / 60) * HOUR }} />}
                {hrs && hrs[1] < h1 * 60 && <div className="wk-off" style={{ top: ((hrs[1] - h0 * 60) / 60) * HOUR, bottom: 0 }} />}
                {isPastDay && <div className="wk-past" />}
                {list.map((b) => {
                  const st = staffOf(b.staffId);
                  const sv = svcOf(b.serviceId);
                  const top = ((minsOf(b.start) - h0 * 60) / 60) * HOUR;
                  const h = ((b.end - b.start) / 3600000) * HOUR;
                  const l = lay.get(b.id)!;
                  const short = h < 58;
                  return (
                    <button
                      key={b.id}
                      className={`blk tone-${st?.tone || 'sky'} st-${b.status}${short ? ' is-short' : ''}${fresh.includes(b.id) ? ' is-fresh' : ''}${selected === b.id ? ' is-sel' : ''}${b.end < now ? ' is-past' : ''}`}
                      style={{ top: top + 2, height: Math.max(h - 4, 22), left: `calc(${(l.lane / l.of) * 100}% + 4px)`, width: `calc(${100 / l.of}% - 8px)` }}
                      onClick={(e) => onPick(b, e.currentTarget)}
                      aria-label={`${b.client}, ${sv?.name}, ${timeStr(b.start)} to ${timeStr(b.end)}, with ${st?.name}, ${b.status}`}
                    >
                      <span className="blk-top">
                        <span className="av" aria-hidden="true">{initials(b.client)}</span>
                        <span className="blk-name">{b.client.split(' ')[0]}</span>
                        {b.status === 'pending' && <span className="tag-new">New</span>}
                      </span>
                      {!short && <span className="blk-svc">{sv?.name}</span>}
                      <span className="blk-time">
                        {timeStr(b.start)}
                        {!short && ` – ${timeStr(b.end)}`}
                      </span>
                      {h > 96 && l.of === 1 && <span className="blk-staff">{st?.name}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
          {showNow && <div className="now-line" style={{ top: nowTop }} />}
        </div>
      </div>
    </div>
  );
}
