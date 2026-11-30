import React, { useEffect, useState } from 'react';
import { Ticket } from '../components/Ticket';
import { HeroBackdrop } from './HeroArt';
import { addDays } from '../lib/time';
import { dayStart, type Booking, type Business } from '../data';

// The opening section's demo, played on a timer:
//   WhatsApp chat types in → the client books on the phone → the ticket prints →
//   the chat gives way to the owner's week with the new booking dropping in.
// Plays three times, then rests on the finished booking. Tapping the phone pauses or
// resumes it. With reduced motion it shows the finished booking straight away.
//
// Phases: 0 list, 1 service picked, 2 times shown, 3 time picked, 4 Book pressed, 5 ticket printed.
const STEP_MS = [1600, 900, 1000, 1000, 500, 4800];
const BUBBLE_MS = [900, 1800, 3000]; // when each chat message appears within a loop
const PRINT_MS = 900;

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
  const [phase, setPhase] = useState(reduce ? 5 : 0);
  const [loop, setLoop] = useState(0);
  const [bubbles, setBubbles] = useState(reduce ? 3 : 0);
  const [print, setPrint] = useState(reduce ? 1 : 0);

  // Step through the phases; after three plays, stay on the finished booking.
  useEffect(() => {
    if (reduce || paused || (phase === 5 && loop >= 2)) return;
    const t = setTimeout(() => {
      if (phase === 5) {
        setPhase(0);
        setLoop((l) => l + 1);
      } else setPhase(phase + 1);
    }, STEP_MS[phase]);
    return () => clearTimeout(t);
  }, [phase, paused, reduce]);

  // Chat messages type in at the start of each loop.
  useEffect(() => {
    if (reduce) return;
    setBubbles(0);
    const ts = BUBBLE_MS.map((ms, i) => setTimeout(() => setBubbles(i + 1), ms));
    return () => ts.forEach(clearTimeout);
  }, [loop, reduce]);

  // The ticket slides out of the slot once Book is pressed.
  useEffect(() => {
    if (reduce) return;
    if (phase !== 5) {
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

  return { phase, loop, bubbles, print, stamped: phase === 5 && print >= 0.98 };
}

function HeroPhone({ phase, print, stamped }: { phase: number; print: number; stamped: boolean }) {
  const svcs = [
    { n: 'Skin fade', p: 80 },
    { n: 'Low cut', p: 50 },
    { n: 'Beard trim and line-up', p: 40 },
  ];
  const slots = ['9:30', '10:00', '10:45', '11:30', '12:15', '1:00'];
  const tomorrow = addDays(dayStart(Date.now()).getTime(), 1) + (10 * 60 + 45) * 60000;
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
        <p className="ph-h">Pick a service</p>
        {svcs.map((s, i) => (
          <div key={s.n} className={`ph-svc${phase >= 1 && i === 0 ? ' is-on' : ''}${phase >= 1 && i > 0 ? ' is-dim' : ''}${phase === 1 && i === 0 ? ' is-tap' : ''}`}>
            <span className="svc-radio" />
            <span>{s.n}</span>
            <small>GH₵{s.p}</small>
          </div>
        ))}
        <div className={`ph-when${phase >= 2 ? ' is-in' : ''}`}>
          <p className="ph-h">Tomorrow</p>
          <div className="ph-slots">
            {slots.map((s, i) => (
              <span key={s} className={`slot sm${phase >= 3 && i === 2 ? ' is-on' : ''}${phase === 3 && i === 2 ? ' is-tap' : ''}`}>
                {s}
                <small>{i < 4 ? 'am' : 'pm'}</small>
              </span>
            ))}
          </div>
        </div>
        <div className={`ph-bar${phase >= 2 ? ' is-up' : ''}`}>
          <span className={`btn btn-primary btn-block${phase >= 3 ? '' : ' is-disabled'}${phase === 4 ? ' is-press' : ''}`}>{phase >= 3 ? 'Book 10:45 am' : 'Pick a time'}</span>
        </div>
        <div className={`ph-print${phase === 5 ? ' is-on' : ''}${stamped ? ' is-stamped' : ''}`} style={{ ['--print' as any]: print }}>
          <div className="ph-slot" />
          <div className="ph-ticket">
            <Ticket bizName="Kofi Cuts" brand="#FFB81C" service="Skin fade" staff="Kofi" start={tomorrow} end={tomorrow + 45 * 60000} client="Ama Mensah" code="K7Q2MX" status="confirmed" />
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
  const stage = s.phase === 5 ? 'week' : 'chat';
  return (
    <section className="sq-hero">
      <div className="sq-hero-stage">
        <div className="sq-hero-copy">{copy}</div>
        <div className={`sq-hero-art art-story is-${stage}${paused ? ' is-paused' : ''}`}>
          <HeroBackdrop key={`${stage}-${s.loop}`} stage={stage} bubbles={s.bubbles} biz={biz} bookings={bookings} />
          {/* No visible control: tapping the phone pauses or resumes the demo, and it stops by itself after three plays. */}
          <button
            className="phone-wrap phone-btn"
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
            aria-label={`Animated preview of a client booking a skin fade at 10:45 am. ${paused ? 'Paused. Press to play.' : 'Press to pause.'}`}
          >
            <HeroPhone phase={s.phase} print={s.print} stamped={s.stamped} />
          </button>
        </div>
      </div>
    </section>
  );
}
