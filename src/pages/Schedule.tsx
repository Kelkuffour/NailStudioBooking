import React, { useEffect, useLayoutEffect, useRef } from 'react';
import type { Booking, Business, Staff } from '../data';
import { dayStart } from '../data';
import { minsOf, timeStr, clock, WEEKDAYS, sameDay } from '../lib/time';
import { usePinchZoom } from '../lib/pinch';

export const HOUR_DEFAULT = 76;
export const HOUR = HOUR_DEFAULT;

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
  staffCols,
  hourPx,
  onHourPx,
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
  staffCols?: Staff[]; // day view: one column per staff member instead of one per day
  hourPx?: number | null; // height of one hour (pinch to zoom); defaults to HOUR
  onHourPx?: (px: number) => void;
}) {
  const HOUR = hourPx || HOUR_DEFAULT;
  // Columns: one per day (week view), or one per staff member on a single day (day view).
  const cols = staffCols
    ? staffCols.map((st) => ({ key: st.id, day: days[0], staff: st as Staff | undefined }))
    : days.map((d) => ({ key: String(d), day: d, staff: undefined as Staff | undefined }));
  const [h0, h1] = range(biz);
  const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i);
  const scroller = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  usePinchZoom(root, {
    value: hourPx ?? null,
    onChange: (v) => onHourPx?.(v),
    content: () => scroller.current?.querySelector<HTMLElement>('.wk-inner') || null,
    hours: onHourPx ? h1 - h0 : 0,
    // Whole day in the grid's own scroll box where it has one, else about a phone screen's worth.
    min: () => {
      const sc = scroller.current;
      const box = sc && getComputedStyle(sc).overflowY !== 'visible' && sc.clientHeight < sc.scrollHeight ? sc.clientHeight : innerHeight - 160;
      return Math.max(20, box / (h1 - h0));
    },
  });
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
    <div ref={root} className={`wk${cols.length === 1 ? ' is-day' : ''}${staffCols ? ' is-staff' : ''}`} style={{ ['--cols' as any]: cols.length }}>
      <div className="wk-head">
        <div className="wk-tz">{tz}</div>
        {cols.map(({ key, day: d, staff }) => {
          const dt = new Date(d);
          const today = sameDay(d, now);
          const closed = !biz.hours[dt.getDay()];
          if (staff)
            return (
              <div key={key} className={`wk-day wk-staff tone-${staff.tone}`}>
                <span className="wk-staff-name"><i />{staff.name}</span>
                <span className="wk-staff-n">{bookings.filter((b) => b.staffId === staff.id && sameDay(b.start, d)).length} booked</span>
              </div>
            );
          return (
            <div key={key} className={`wk-day${today ? ' is-today' : ''}`}>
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
          {cols.map(({ key, day: d, staff }) => {
            const dt = new Date(d);
            const hrs = biz.hours[dt.getDay()];
            const list = bookings.filter((b) => sameDay(b.start, d) && (!staff || b.staffId === staff.id));
            const lay = lanes(list);
            const isPastDay = dayStart(now).getTime() > d;
            return (
              <div key={key} className={`wk-col${!hrs ? ' is-closed' : ''}`}>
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
                        <span className="blk-name">{l.of > 1 || short ? b.client.split(' ')[0] : b.client}</span>
                        {b.status === 'pending' && <span className="tag-new">New</span>}
                      </span>
                      {!short && <span className="blk-svc">{sv?.name}</span>}
                      <span className="blk-time">
                        {timeStr(b.start)}
                        {!short && ` – ${timeStr(b.end)}`}
                      </span>
                      {!staffCols && h > 96 && l.of === 1 && <span className="blk-staff">{st?.name}</span>}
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

// Month view: each day shows up to three bookings, then "+N more". Picking a day opens it in day view.
export function MonthGrid({ biz, month, bookings, now, onDay }: { biz: Business; month: number; bookings: Booking[]; now: number; onDay: (day: number) => void }) {
  const first = new Date(month);
  first.setDate(1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7)); // back to Monday
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return dayStart(d.getTime()).getTime();
  });
  const weeks = cells[35] && new Date(cells[35]).getMonth() !== first.getMonth() ? 5 : 6;
  const staffOf = (id: string) => biz.staff.find((s) => s.id === id);
  return (
    <div className="mo" role="grid" aria-label="Month">
      <div className="mo-head" role="row">
        {[1, 2, 3, 4, 5, 6, 0].map((i) => (
          <span key={i} role="columnheader">{WEEKDAYS[i]}</span>
        ))}
      </div>
      <div className="mo-body" style={{ ['--weeks' as any]: weeks }}>
        {cells.slice(0, weeks * 7).map((d) => {
          const dt = new Date(d);
          const list = bookings.filter((b) => sameDay(b.start, d)).sort((a, b) => a.start - b.start);
          const out = dt.getMonth() !== first.getMonth();
          return (
            <button key={d} role="gridcell" className={`mo-cell${out ? ' is-out' : ''}${sameDay(d, now) ? ' is-today' : ''}${!biz.hours[dt.getDay()] ? ' is-closed' : ''}`} onClick={() => onDay(d)} aria-label={`${WEEKDAYS[dt.getDay()]} ${dt.getDate()}, ${list.length} bookings. Open day`}>
              <span className="mo-n">{dt.getDate()}</span>
              {list.slice(0, 3).map((b) => (
                <span key={b.id} className={`mo-ev tone-${staffOf(b.staffId)?.tone || 'sky'}${b.status === 'pending' ? ' st-pending' : ''}`}>
                  <b>{timeStr(b.start).replace(' ', '')}</b> {b.client.split(' ')[0]}
                </span>
              ))}
              {list.length > 3 && <span className="mo-more">+{list.length - 3}<span className="mo-more-w"> more</span></span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
