import React, { useEffect, useState } from 'react';
import { Ticket } from '../components/Ticket';
import { ChatCard, OwnerWeekCard } from './HeroArt';
import { TradeMark, IconCalendar, IconChat, IconQr } from '../components/Icons';
import { addDays } from '../lib/time';
import { dayStart, type Booking, type Business } from '../data';

// The opening section's demo, played on a timer. It opens on "Choose a time" with the
// service already picked, so the first thing visitors see is the booking itself:
//   0 times shown → 1 10:45 picked → 2 Book pressed → 3 ticket prints, and Kofi's
//   calendar (beside the phone) gets the new booking.
// Beside the phone, the WhatsApp chat plays while the client books, then gives way to
// Kofi's week. Plays three times, then rests on the finished booking. Tapping the phone
// pauses or resumes it. With reduced motion it shows the finished booking straight away.
const STEP_MS = [2600, 1100, 500, 5200];
const LAST = STEP_MS.length - 1;
const BUBBLE_MS = [500, 1500, 3300]; // when each chat message appears within a loop
const PRINT_MS = 900;
const SLOTS = ['9:00', '9:45', '10:45', '11:30', '12:15', '1:00', '2:30', '3:15', '4:00'];
const PICK = 2;

function useReducedMotion() {
  const q = '(prefers-reduced-motion: reduce)';
  const [r, setR] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const f = () => setR(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return r;
}

function useHeroTimer(paused: boolean, reduce: boolean) {
  const [phase, setPhase] = useState(reduce ? LAST : 0);
  const [loop, setLoop] = useState(0);
  const [bubbles, setBubbles] = useState(reduce ? 3 : 0);
  const [print, setPrint] = useState(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce || paused || (phase === LAST && loop >= 2)) return;
    const t = setTimeout(() => {
      if (phase === LAST) {
        setPhase(0);
        setLoop((l) => l + 1);
      } else setPhase(phase + 1);
    }, STEP_MS[phase]);
    return () => clearTimeout(t);
  }, [phase, paused, reduce]);

  useEffect(() => {
    if (reduce) return;
    setBubbles(0);
    const ts = BUBBLE_MS.map((ms, i) => setTimeout(() => setBubbles(i + 1), ms));
    return () => ts.forEach(clearTimeout);
  }, [loop, reduce]);

  // The ticket slides out of the slot once Book is pressed.
  useEffect(() => {
    if (reduce) return;
    if (phase !== LAST) {
      setPrint(0);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const ease = (x: number) => 1 - Math.pow(1 - x, 3);
    const step = (now: number) => {
      const x = Math.min(1, (now - start) / PRINT_MS);
      setPrint(ease(x));
      if (x < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, loop, reduce]);

  return { phase, loop, bubbles, print, stamped: phase === LAST && print >= 0.98 };
}

function HeroPhone({ phase, print, stamped }: { phase: number; print: number; stamped: boolean }) {
  const tomorrow = addDays(dayStart(Date.now()).getTime(), 1);
  const start = tomorrow + (10 * 60 + 45) * 60000;
  const day = new Date(tomorrow).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const picked = phase >= 1;
  return (
    <div className="phone">
      <div className="phone-screen">
        <div className="ph-head">
          <span className="logo-chip sm">KC</span>
          <div>
            <b>Kofi Cuts</b>
            <small>Osu, Accra</small>
          </div>
        </div>
        <div className="ph-chosen">
          <span>
            <b>Skin fade</b>
            <small>45 min · with Kofi</small>
          </span>
          <b>GH₵80</b>
        </div>
        <p className="ph-h">Choose a time</p>
        <p className="ph-day">Tomorrow, {day}</p>
        <div className="ph-slots">
          {SLOTS.map((s, i) => (
            <span key={s} className={`slot sm${picked && i === PICK ? ' is-on' : ''}${phase === 1 && i === PICK ? ' is-tap' : ''}`}>
              {s}
              <small>{i < 4 ? 'am' : 'pm'}</small>
            </span>
          ))}
        </div>
        <div className="ph-bar is-up">
          <span className={`btn btn-primary btn-block${picked ? '' : ' is-disabled'}${phase === 2 ? ' is-press' : ''}`}>{picked ? 'Book 10:45 am' : 'Pick a time'}</span>
        </div>
        <div className={`ph-print${phase === LAST ? ' is-on' : ''}${stamped ? ' is-stamped' : ''}`} style={{ ['--print' as any]: print }}>
          <div className="ph-slot" />
          <div className="ph-ticket">
            <Ticket bizName="Kofi Cuts" brand="#FFB81C" service="Skin fade" staff="Kofi" start={start} end={start + 45 * 60000} client="Ama Mensah" code="K7Q2MX" status="confirmed" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function HeroStory({ copy, biz, bookings }: { copy: React.ReactNode; biz: Business; bookings: Booking[] }) {
  const reduce = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const s = useHeroTimer(paused, reduce);
  const week = s.phase === LAST;
  return (
    <section className="sq-hero">
      {/* Soft tiles around the foot of the demo: the trades and tools Slotted works with (our own icons, no brand logos). */}
      <div className="hero-tiles" aria-hidden="true">
        <span className="ht ht-1"><TradeMark trade="barber" size={30} /></span>
        <span className="ht ht-2 is-y"><IconCalendar size={26} /></span>
        <span className="ht ht-3"><TradeMark trade="braids" size={30} /></span>
        <span className="ht ht-4"><IconChat size={26} /></span>
        <span className="ht ht-5 is-y"><TradeMark trade="nails" size={30} /></span>
        <span className="ht ht-6"><IconQr size={26} /></span>
      </div>
      <div className="sq-hero-stage">
        <div className="sq-hero-copy">{copy}</div>
        <div className={`hd${paused ? ' is-paused' : ''}${week ? ' is-week' : ''}`}>
          <figure className="hd-col hd-chat" aria-hidden="true">
            <figcaption className="hd-cap"><i className="hd-dot is-wa" />Your WhatsApp sends the link</figcaption>
            <ChatCard key={`c${s.loop}`} bubbles={s.bubbles} />
          </figure>
          <figure className="hd-col hd-phone">
            {/* No visible control: tapping the phone pauses or resumes the demo, and it stops by itself after three plays. */}
            <button
              className="phone-wrap phone-btn"
              onClick={() => setPaused((p) => !p)}
              aria-pressed={paused}
              aria-label={`Animated preview of a client booking a skin fade at 10:45 am tomorrow. ${paused ? 'Paused. Press to play.' : 'Press to pause.'}`}
            >
              <HeroPhone phase={s.phase} print={s.print} stamped={s.stamped} />
            </button>
          </figure>
          <figure className="hd-col hd-side" aria-hidden="true">
            <figcaption className="hd-cap"><i className="hd-dot is-owner" />Kofi's calendar updates</figcaption>
            <OwnerWeekCard biz={biz} bookings={bookings} max={4} withNew={week} />
          </figure>
        </div>
      </div>
    </section>
  );
}
