import React, { useEffect, useMemo, useState } from 'react';
import { FullCal } from '../components/FullCal';
import { dayStart, type Booking, type Business } from '../data';
import { addDays, sameDay } from '../lib/time';
import { IconCalendar, IconInbox, IconShare, IconSettings, IconChevL, IconChevR, IconPlus, IconSearch } from '../components/Icons';

// The owner's real calendar, drawn with the same week grid the dashboard uses, filled with
// a calm, believable week at Kofi Cuts. A few seconds in, a new online booking lands
// (Ama Mensah, skin fade, 10:45) and shows up under Requests, which is the product's promise.

type Row = [day: number, h: number, m: number, staff: string, svc: string, client: string];
// day: 0 = Monday … 5 = Saturday (Kofi Cuts is closed on Sunday)
const WEEK: Row[] = [
  [0, 9, 0, 'k1', 'ks2', 'Kweku Boateng'], [0, 10, 30, 'k2', 'ks4', 'Esi Owusu'], [0, 13, 0, 'k1', 'ks1', 'Yaw Darko'], [0, 15, 0, 'k3', 'ks5', 'Kojo Mensah'],
  [1, 9, 30, 'k1', 'ks1', 'Nana Asante'], [1, 11, 0, 'k3', 'ks2', 'Selorm Agbeko'], [1, 12, 30, 'k2', 'ks4', 'Afia Boateng'], [1, 14, 30, 'k1', 'ks2', 'Kwesi Appiah'],
  [2, 9, 0, 'k2', 'ks2', 'Edem Agyeman'], [2, 10, 15, 'k2', 'ks1', 'Adwoa Ofori'], [2, 12, 0, 'k3', 'ks4', 'Kofi Amoah'], [2, 14, 0, 'k1', 'ks5', 'Akosua Frimpong'],
  [3, 10, 0, 'k1', 'ks1', 'Yaw Asare'], [3, 11, 30, 'k2', 'ks2', 'Kwame Boateng'], [3, 13, 15, 'k1', 'ks4', 'Abena Darko'], [3, 15, 0, 'k3', 'ks1', 'Kojo Adjei'],
  [4, 9, 0, 'k1', 'ks1', 'Fiifi Quaye'], [4, 12, 0, 'k2', 'ks2', 'Ekow Bentil'], [4, 13, 30, 'k3', 'ks4', 'Kofi Owusu'], [4, 15, 15, 'k1', 'ks2', 'Nii Lartey'],
  [5, 9, 0, 'k1', 'ks4', 'Kwabena Ansah'], [5, 12, 0, 'k3', 'ks2', 'Papa Yeboah'], [5, 13, 0, 'k1', 'ks5', 'Gifty Asamoah'], [5, 14, 30, 'k2', 'ks1', 'Jojo Arthur'],
];
const NEW_ID = 'hero-new';
const LAND_MS = 2400;

function useNarrow(q = '(max-width: 760px)') {
  const [n, setN] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const f = () => setN(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [q]);
  return n;
}

function useLanded() {
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [landed, setLanded] = useState(reduce);
  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setLanded(true), LAND_MS);
    return () => clearTimeout(t);
  }, []);
  return landed;
}

export function HeroDashboard({ biz, dayCount }: { biz: Business; dayCount?: number }) {
  const narrow = useNarrow();
  const landed = useLanded();
  const now = Date.now();
  const today = dayStart(now).getTime();
  const monday = addDays(today, -((new Date(today).getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  // On a phone, three days from today read better than seven squeezed columns.
  const days = narrow ? [0, 1, 2].map((i) => addDays(today, i)) : dayCount ? Array.from({ length: dayCount }, (_, i) => addDays(today, i)) : week;
  // The new booking lands tomorrow, or today if tomorrow is Sunday.
  const newDay = new Date(addDays(today, 1)).getDay() === 0 ? today : addDays(today, 1);

  const bookings = useMemo<Booking[]>(() => {
    const svc = (id: string) => biz.services.find((s) => s.id === id)!;
    const list = WEEK.flatMap(([d, h, m, staff, s, client], i) =>
      [-7, 0, 7].map((shift) => {
        const start = addDays(monday, d + shift) + (h * 60 + m) * 60000;
        const end = start + svc(s).mins * 60000;
        return {
          id: `hero-${i}-${shift}`, code: '', biz: biz.slug, serviceId: s, staffId: staff, start, end, client,
          phone: '', status: end < now ? 'done' : 'confirmed', createdAt: start, source: 'online',
        } as Booking;
      }),
    );
    // Keep Kofi's 10:45 free on the day the new booking lands.
    const clear = list.filter((b) => !(sameDay(b.start, newDay) && b.staffId === 'k1' && b.start < newDay + (11 * 60 + 30) * 60000 && b.end > newDay + (10 * 60 + 45) * 60000));
    return clear;
  }, [biz.slug, monday]);

  const fresh: Booking = {
    id: NEW_ID, code: 'K7Q2MX', biz: biz.slug, serviceId: 'ks1', staffId: 'k1',
    start: newDay + (10 * 60 + 45) * 60000, end: newDay + (11 * 60 + 30) * 60000,
    client: 'Ama Mensah', phone: '', status: 'pending', createdAt: now, source: 'online',
  };
  const shown = landed ? [...bookings, fresh] : bookings;
  const inWeek = shown.filter((b) => b.start >= monday && b.start < addDays(monday, 7));
  const fmt = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString('en-GB', o);
  const range = `${fmt(week[0], { day: 'numeric', month: 'short' })} – ${fmt(week[6], { day: 'numeric', month: 'short' })}`;

  return (
    <div className="pd" aria-hidden="true" inert>
      <aside className="pd-rail">
        <span className="pd-logo">Slotted</span>
        <span className="pd-nav is-on"><IconCalendar size={18} />Schedule</span>
        <span className="pd-nav"><IconInbox size={18} />Requests{landed && <b className="pd-count">1</b>}</span>
        <span className="pd-nav"><IconShare size={18} />Share link</span>
        <span className="pd-nav"><IconSettings size={18} />Settings</span>
      </aside>
      <div className="pd-main">
        <header className="pd-top">
          <div className="pd-shop">
            <b>Kofi Cuts</b>
            <span>Osu, Accra</span>
          </div>
          <span className="pd-search"><IconSearch size={16} />Search clients</span>
        </header>
        <div className="pd-body">
          <div className="pd-side">
            <p className="pd-side-h">Team</p>
            {biz.staff.map((s) => (
              <span key={s.id} className={`pd-team tone-${s.tone}`}><i />{s.name}</span>
            ))}
            <p className="pd-side-h">Requests</p>
            {landed ? (
              <div className="pd-req">
                <b>Ama Mensah</b>
                <span>Skin fade with Kofi</span>
                <span>{fmt(fresh.start, { weekday: 'short', day: 'numeric', month: 'short' })}, 10:45 am</span>
                <span className="pd-req-btn">Confirm</span>
              </div>
            ) : (
              <p className="pd-side-empty">No new requests</p>
            )}
          </div>
          <section className="pd-cal">
            <div className="pd-bar">
              <span className="pd-btn">Today</span>
              <span className="pd-icon"><IconChevL size={16} /></span>
              <span className="pd-icon"><IconChevR size={16} /></span>
              <b className="pd-range">{narrow ? fmt(today, { weekday: 'short', day: 'numeric', month: 'short' }) : dayCount ? `${fmt(days[0], { day: 'numeric', month: 'short' })} – ${fmt(days[days.length - 1], { day: 'numeric', month: 'short' })}` : range}</b>
              <span className="pd-stat">{inWeek.length} this week</span>
              <span className="pd-seg"><span>Day</span><span className="is-on">Week</span><span>Month</span></span>
              <span className="pd-add"><IconPlus size={16} />Add booking</span>
            </div>
            <FullCal biz={biz} mode={narrow ? 'day' : 'week'} dayCount={narrow ? 3 : dayCount} date={dayCount || narrow ? today : monday}
              bookings={shown} now={now} fresh={landed ? [NEW_ID] : []} onPick={() => {}} onMove={() => {}} onDay={() => {}} scrollMins={9 * 60} />
          </section>
        </div>
      </div>
    </div>
  );
}
