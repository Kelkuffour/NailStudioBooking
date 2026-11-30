import React, { useMemo } from 'react';
import { WeekGrid } from './Schedule';
import { addDays } from '../lib/time';
import { dayStart, type Booking, type Business } from '../data';

// The picture beside the hero phone tells the product story in two beats,
// in step with the phone demo.
//   'chat' — while the client books: a WhatsApp chat where the auto-reply sends the link
//   'week' — after the ticket prints: the owner's week, with the new 10:45 booking dropping in
// Both are driven by scroll position (see HeroScroll.tsx).
export type HeroStage = 'chat' | 'week';

function WhatsAppChat({ bubbles }: { bubbles: number }) {
  return (
    <div className="hv hv-b" aria-hidden="true">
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
      <svg className={`wa-arrow${bubbles >= 3 ? ' is-on' : ''}`} viewBox="0 0 120 60" fill="none">
        <path d="M4 50 C 40 50, 70 10, 112 12" stroke="currentColor" strokeWidth="2.5" strokeDasharray="5 7" strokeLinecap="round" />
        <path d="M100 4 L114 12 L102 22" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function OwnerWeek({ biz, bookings }: { biz: Business; bookings: Booking[] }) {
  const d = dayStart(Date.now()).getTime();
  // The booking the phone demo just made, so it lands in the owner's calendar.
  const fresh: Booking = useMemo(() => {
    const start = addDays(d, 1) + (10 * 60 + 45) * 60000;
    return { id: 'hero-new', code: 'K7Q2MX', biz: 'kofi-cuts', serviceId: 'ks1', staffId: 'k1', start, end: start + 45 * 60000, client: 'Ama Mensah', phone: '233245551234', status: 'confirmed', createdAt: Date.now(), source: 'online' };
  }, [d]);
  const list = useMemo(() => {
    // Clear Kofi's own 10:45 tomorrow in the sample data so the new card sits cleanly.
    const clash = (b: Booking) => b.staffId === fresh.staffId && b.start < fresh.end && b.end > fresh.start;
    // Only Kofi's own chair, so the new booking lands full width instead of squeezed between colleagues.
    return [...bookings.filter((b) => b.staffId === fresh.staffId && !clash(b)), fresh];
  }, [bookings, fresh]);
  return (
    <div className="hv hv-d" aria-hidden="true">
      <div className="owner-card" inert>
        <div className="owner-card-top">
          <b>Kofi's week</b>
          <span className="owner-card-new">+1 booking</span>
        </div>
        <WeekGrid biz={biz} days={[d, addDays(d, 1), addDays(d, 2)]} bookings={list} now={Date.now()} fresh={[fresh.id]} onPick={() => {}} focusMins={10 * 60 + 15} embedded />
      </div>
      <span className="hv-tag hv-tag-client">What your client sees</span>
      <span className="hv-tag hv-tag-owner">What you see</span>
    </div>
  );
}

export function HeroBackdrop({ stage, bubbles, biz, bookings }: { stage: HeroStage; bubbles: number; biz: Business; bookings: Booking[] }) {
  // Scroll decides which beat is on screen; scrolling back swaps the chat in again.
  return stage === 'chat' ? <WhatsAppChat bubbles={bubbles} /> : <OwnerWeek biz={biz} bookings={bookings} />;
}
