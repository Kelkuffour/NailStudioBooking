import React, { useMemo } from 'react';
import { addDays, clock } from '../lib/time';
import { dayStart, type Booking, type Business } from '../data';

// The card beside the hero phone tells the owner's side in two beats, in step with the
// phone demo (HeroStory.tsx):
//   ChatCard      — while the client books: the WhatsApp auto-reply sends the link
//   OwnerWeekCard — after the ticket prints: Kofi's week, with the new 10:45 booking
export function ChatCard({ bubbles }: { bubbles: number }) {
  return (
      <div className="wa-card">
        <div className="wa-top">
          <span className="wa-av">KC</span>
          <span>
            <b>Kofi Cuts</b>
            <small>online</small>
          </span>
        </div>
        <div className="wa-body">
          <p className={`wa-b in${bubbles >= 1 ? ' is-on' : ''}`}>Hi, you free tomorrow morning?<small>9:41</small></p>
          <p className={`wa-b out${bubbles >= 2 ? ' is-on' : ''}`}>
            Hi! Pick any free time here and it's yours 👇
            <span className="wa-link">slotted.app/kofi-cuts</span>
            <small>9:41 · Auto-reply</small>
          </p>
          <p className={`wa-b in${bubbles >= 3 ? ' is-on' : ''}`}>Done. 10:45 tomorrow 👍🏾<small>9:42</small></p>
        </div>
      </div>
  );
}

// Kofi's day tomorrow as a short list: readable at any width, with the new booking
// marked. Only Kofi's own chair, and only the hours around the new booking.
export function OwnerWeekCard({ biz, bookings, max = 5, withNew = true }: { biz: Business; bookings: Booking[]; max?: number; withNew?: boolean }) {
  const day = addDays(dayStart(Date.now()).getTime(), 1);
  const fresh: Booking = useMemo(() => {
    const start = day + (10 * 60 + 45) * 60000;
    return { id: 'hero-new', code: 'K7Q2MX', biz: 'kofi-cuts', serviceId: 'ks1', staffId: 'k1', start, end: start + 45 * 60000, client: 'Ama Mensah', phone: '233245551234', status: 'confirmed', createdAt: Date.now(), source: 'online' };
  }, [day]);
  const rows = useMemo(() => {
    const clash = (b: Booking) => b.start < fresh.end && b.end > fresh.start;
    const mine = bookings
      .filter((b) => b.staffId === fresh.staffId && b.start >= day && b.start < addDays(day, 1) && !clash(b))
      .concat(fresh)
      .sort((x, y) => x.start - y.start);
    const i = mine.findIndex((b) => b.id === fresh.id);
    if (!withNew) mine.splice(i, 1);
    const before = Math.floor((max - 1) / 2);
    const from = Math.max(0, Math.min(i - before, mine.length - max));
    return mine.slice(from, from + max);
  }, [bookings, fresh, day, max, withNew]);
  const svc = (id: string) => biz.services.find((x) => x.id === id)?.name || 'Appointment';
  const time = (t: number) => {
    const c = clock(Math.round((t - dayStart(t).getTime()) / 60000));
    return `${c.hm} ${c.ap}`;
  };
  const label = new Date(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <div className="owner-card" inert>
      <div className="owner-card-top">
        <span>
          <b>Kofi's day</b>
          <small>Tomorrow, {label}</small>
        </span>
        <span className={`owner-card-new${withNew ? '' : ' is-hidden'}`}>+1 booking</span>
      </div>
      <ol className="od">
        {rows.map((b) => (
          <li key={b.id} className={`od-row${b.id === fresh.id ? ' is-fresh' : ''}`}>
            <span className="od-time">{time(b.start)}</span>
            <span className="od-who">
              <b>{b.client}</b>
              <small>{svc(b.serviceId)}</small>
            </span>
            {b.id === fresh.id && <span className="od-new">New</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}
