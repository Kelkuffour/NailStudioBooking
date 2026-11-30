import React from 'react';
import { brandVars } from '../lib/color';
import { clock, minsOf, dateLong, durStr } from '../lib/time';

export type TicketProps = {
  bizName: string;
  brand: string;
  service: string;
  staff?: string;
  start: number;
  end: number;
  client: string;
  code: string;
  status: 'pending' | 'confirmed' | 'done' | 'noshow' | 'cancelled';
  animate?: boolean;
  tearing?: boolean;
};

const STAMP: Record<string, string> = {
  pending: 'Requested',
  confirmed: 'Booked',
  done: 'Done',
  noshow: 'Missed',
  cancelled: 'Cancelled',
};

// The appointment card. With `animate` it rises out of a slot and gets stamped.
export function Ticket(p: TicketProps) {
  const c = clock(minsOf(p.start));
  const mins = Math.round((p.end - p.start) / 60000);
  return (
    <div className={`ticket-wrap${p.animate ? ' is-printing' : ''}`} style={brandVars(p.brand)}>
      {p.animate && <div className="ticket-slot" aria-hidden="true" />}
      <article className={`ticket${p.tearing ? ' is-tearing' : ''}`} aria-label={`Appointment at ${p.bizName}, ${dateLong(p.start)} at ${c.hm} ${c.ap}`}>
        <div className="ticket-main">
          <div className="ticket-biz">
            <span className="ticket-dot" />
            {p.bizName}
          </div>
          <div className="ticket-time">
            <span className="t-hm">{c.hm}</span>
            <span className="t-ap">{c.ap}</span>
          </div>
          <div className="ticket-date">{dateLong(p.start)}</div>
          <dl className="ticket-meta">
            <div>
              <dt>Service</dt>
              <dd>{p.service}</dd>
            </div>
            <div>
              <dt>Length</dt>
              <dd>{durStr(mins)}</dd>
            </div>
            {p.staff && (
              <div>
                <dt>With</dt>
                <dd>{p.staff}</dd>
              </div>
            )}
          </dl>
        </div>
        <div className="ticket-perf" aria-hidden="true" />
        <div className="ticket-stub">
          <div>
            <div className="stub-label">Name</div>
            <div className="stub-val">{p.client}</div>
          </div>
          <div>
            <div className="stub-label">Booking code</div>
            <div className="stub-val stub-code">{p.code}</div>
          </div>
          <div className={`stamp stamp-${p.status}`} aria-label={STAMP[p.status]}>
            <span>{STAMP[p.status]}</span>
          </div>
        </div>
      </article>
    </div>
  );
}
