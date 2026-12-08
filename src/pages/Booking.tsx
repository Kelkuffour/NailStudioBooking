import React, { useEffect, useMemo, useRef, useState } from 'react';
import { brandVars } from '../lib/color';
import { useStore, getBusiness, addBooking, setStatus, freshState } from '../lib/store';
import { slotsFor, clock, clockStr, minsOf, dateLong, durStr, openState, waLink, gcalLink, prettyPhone, addDays, WEEKDAYS, MONTHS, type Slot } from '../lib/time';
import { dayStart, type Business, type Booking, type Extra } from '../data';
import { LOGOS } from '../logos';
import { Ticket } from '../components/Ticket';
import { useResource } from '../lib/load';
import { LoadingRegion, SkeletonFrame, LoadError, BookingPageSkeleton, TicketSkeleton } from '../components/Skeleton';
import { Sheet, copyText, toast, useFocusTrap, useOnline, OfflineBar, nationalDigits, formatPhone, useEdgeFade } from '../components/UI';
import { BookingFlow } from './BookingFlow';
import { IconChevL, IconChevR, IconPin, IconPhone, IconWhatsApp, IconCalendar, IconCopy, TradeMark } from '../components/Icons';

export const money = (n: number) => `GH₵${n}`;

// Details a client chose to keep on this phone, plus their booking codes,
// so a repeat booking takes seconds and their next appointment is easy to find.
const ME_KEY = 'slotted-me';
type Me = { name?: string; phone?: string; codes?: string[] };
export function readMe(): Me {
  try {
    return JSON.parse(localStorage.getItem(ME_KEY) || '{}');
  } catch {
    return {};
  }
}
export function writeMe(me: Me) {
  try {
    localStorage.setItem(ME_KEY, JSON.stringify(me));
  } catch {}
}

// Opens a WhatsApp chat with the business. A sample (demo) business has no real
// number yet, so the button says what would happen instead of opening a stranger's chat.
export function WaButton({ biz, text, className, children }: { biz: Business; text: string; className: string; children: React.ReactNode }) {
  if (biz.phone)
    return (
      <a className={className} href={waLink(biz.phone, text)} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  return (
    <button type="button" className={className} onClick={() => toast(`Demo: on the live page this opens a WhatsApp chat with ${biz.owner}.`, 'plain')}>
      {children}
    </button>
  );
}

// What the client chose on top of the main service, and what it all costs.
export function priceUp(biz: Business, base: { price: number; mins: number } | null, shapeId: string | null, addonIds: string[]) {
  const shape = biz.shapes?.find((x) => x.id === shapeId) || null;
  const adds = (biz.addons || []).filter((x) => addonIds.includes(x.id));
  const picked: Extra[] = [...(shape ? [shape] : []), ...adds];
  const total = (base?.price || 0) + picked.reduce((n, x) => n + x.price, 0);
  const mins = (base?.mins || 0) + picked.reduce((n, x) => n + x.mins, 0);
  // Lower case inside a sentence, except names that keep their capital (French, 3D).
  const lc = (t: string) => (/^(French|3D)/.test(t) ? t : t[0].toLowerCase() + t.slice(1));
  const label = [shape && `${lc(shape.name)} shape`, ...adds.map((a) => lc(a.name))].filter(Boolean).join(', ');
  return { total, mins, label, onTheDay: adds.some((a) => !a.price) };
}

export function BizHeader({ biz }: { biz: Business }) {
  const o = openState(biz);
  const initials = biz.name.replace(/[^A-Za-z ]/g, '').split(' ').map((w) => w[0]).slice(0, 2).join('');
  return (
    <header className={`biz-head${LOGOS[biz.slug] ? '' : ' no-logo'}`} style={brandVars(biz.brand)}>
      <div className="cover" aria-hidden="true">
        {!biz.sample && (
          <div className="cover-marks">
            <TradeMark trade={biz.trade} size={120} />
            <TradeMark trade={biz.trade} size={72} />
            <TradeMark trade={biz.trade} size={180} />
          </div>
        )}
      </div>
      <div className="biz-id">
        {LOGOS[biz.slug] ? (
          <img className="logo-img" src={LOGOS[biz.slug]} alt={`${biz.name} logo`} />
        ) : (
          !biz.sample && <div className="logo-chip" aria-hidden="true">{initials}</div>
        )}
        <h1 className="biz-name">{biz.name}</h1>
        {biz.tagline && <p className="biz-tag">{biz.tagline}</p>}
        <p className="biz-sub">
          <span>{biz.tradeLabel}</span>
          <span className="biz-area"><IconPin size={15} /> {biz.area}</span>
        </p>
        <p className={`open-state${o.open ? ' is-open' : ''}`}>
          <span className="open-dot" aria-hidden="true" /> {o.text}
        </p>
        <div className="biz-actions">
          <WaButton biz={biz} className="btn btn-soft" text={`Hi ${biz.owner}, I have a question about booking.`}>
            <IconWhatsApp size={18} /> Ask on WhatsApp
          </WaButton>
          {biz.phone && <span className="phone-text"><IconPhone size={16} /> {prettyPhone(biz.phone)}</span>}
        </div>
      </div>
    </header>
  );
}

export function HoursList({ biz }: { biz: Business }) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const today = new Date().getDay();
  return (
    <dl className="hours">
      {order.map((d) => {
        const h = biz.hours[d];
        return (
          <div key={d} className={d === today ? 'is-today' : ''}>
            <dt>{WEEKDAYS[d]}{d === today ? ' (today)' : ''}</dt>
            <dd>{h ? `${clockStr(h[0])} – ${clockStr(h[1])}` : 'Closed'}</dd>
          </div>
        );
      })}
    </dl>
  );
}

function StepHead({ n, id, children, done }: { n: number; id: string; children: React.ReactNode; done?: boolean }) {
  return (
    <h2 id={id} className={`sec-h step-h${done ? ' is-done' : ''}`}>
      <span className="step-n" aria-hidden="true">{n}</span>
      <span>
        <span className="sr">Step {n} of 3: </span>
        {children}
      </span>
    </h2>
  );
}

// A sample client demo uses the step-by-step flow; the others keep the one-page booking.
export function BookingPage({ slug }: { slug: string }) {
  const store = useStore();
  const biz = getBusiness(slug, store)!;
  return biz.sample ? <BookingFlow slug={slug} /> : <OnePageBooking slug={slug} />;
}

function OnePageBooking({ slug }: { slug: string }) {
  const store = useStore();
  const biz = getBusiness(slug, store)!;
  const online = useOnline();
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [staff, setStaff] = useState<string>('any');
  const [day, setDay] = useState<number>(dayStart(Date.now()).getTime());
  const [dir, setDir] = useState<'l' | 'r'>('r');
  const [slot, setSlot] = useState<Slot | null>(null);
  const [form, setForm] = useState(false);
  const [made, setMade] = useState<Booking | null>(null);
  const [shape, setShape] = useState<string | null>(biz.shapes?.[0]?.id || null);
  const [addons, setAddons] = useState<string[]>([]);
  const hasExtras = !!(biz.shapes?.length || biz.addons?.length);
  const whenRef = useRef<HTMLElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  useEdgeFade(stripRef, [serviceId]);

  const base = biz.services.find((s) => s.id === serviceId) || null;
  const price = priceUp(biz, base, shape, addons);
  // The service as booked: designs add time, so free times are worked out on the full length.
  const svc = useMemo(() => (base ? { ...base, mins: price.mins } : null), [base, price.mins]);
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(dayStart(Date.now()).getTime(), i)), []);
  // One pass over the 14 days per change, not one per render of each button.
  const counts = useMemo(() => (svc ? days.map((d) => slotsFor(biz, svc, staff, d, store.bookings).length) : days.map(() => 0)), [svc, staff, store.bookings, biz, days]);
  const slots = useMemo(() => (svc ? slotsFor(biz, svc, staff, day, store.bookings) : []), [svc, staff, day, store.bookings, biz]);

  // The client's next booking here, if they made one on this phone.
  const upcoming = useMemo(() => {
    const codes = readMe().codes || [];
    return store.bookings
      .filter((b) => b.biz === slug && codes.includes(b.code) && (b.status === 'pending' || b.status === 'confirmed') && b.end > Date.now())
      .sort((a, b) => a.start - b.start)[0];
  }, [store.bookings, slug, made]);

  useEffect(() => {
    if (!svc) return;
    setSlot(null);
    const i = counts.findIndex((n) => n > 0);
    if (i >= 0) setDay(days[i]);
  }, [serviceId, staff]);

  useEffect(() => {
    if (svc && whenRef.current && window.innerWidth < 900) {
      setTimeout(() => whenRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }), 280);
    }
  }, [serviceId]);

  // Adding a design can make the chosen time too long for the gap; let go of it then.
  useEffect(() => {
    if (slot && !slots.some((s) => s.start === slot.start)) setSlot(null);
  }, [slots]);

  useEffect(() => {
    // Keep the chosen day clear of the faded edges. Scroll only the strip, never the page
    // (scrollIntoView also nudged the strip a few pixels, which faded the first day).
    const strip = stripRef.current;
    const chip = strip?.querySelector<HTMLElement>('.day.is-on');
    if (!strip || !chip) return;
    const EDGE = 52; // the width of the fade at each end
    const x = chip.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
    let to = strip.scrollLeft;
    if (x - EDGE < strip.scrollLeft) to = x - EDGE;
    else if (x + chip.offsetWidth + EDGE > strip.scrollLeft + strip.clientWidth) to = x + chip.offsetWidth + EDGE - strip.clientWidth;
    to = Math.max(0, Math.min(to, strip.scrollWidth - strip.clientWidth));
    if (Math.abs(to - strip.scrollLeft) > 1) strip.scrollTo({ left: to, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [day]);

  const pickDay = (d: number) => {
    setDir(d > day ? 'r' : 'l');
    setDay(d);
    setSlot(null);
  };

  const groups = [
    { name: 'Morning', list: slots.filter((s) => minsOf(s.start) < 720) },
    { name: 'Afternoon', list: slots.filter((s) => minsOf(s.start) >= 720 && minsOf(s.start) < 1020) },
    { name: 'Evening', list: slots.filter((s) => minsOf(s.start) >= 1020) },
  ].filter((g) => g.list.length);

  const nextIdx = counts.findIndex((n, i) => days[i] > day && n > 0);
  const nextOpen = nextIdx >= 0 ? days[nextIdx] : undefined;
  const staffName = (id: string) => biz.staff.find((s) => s.id === id)?.name;

  const res = useResource(`biz:${slug}`);

  const dayLabel = (d: number, n: number) => {
    const dt = new Date(d);
    const h = biz.hours[dt.getDay()];
    if (!h) return 'Closed';
    const isToday = d === days[0];
    if (isToday && minsOf(Date.now()) >= h[1] - 20) return 'Closed';
    return n === 0 ? 'Full' : `${n} free`;
  };

  if (res.state !== 'ready')
    return (
      <div className="bk">
        <OfflineBar text="You're offline. You can look around, but booking needs a connection." />
        <LoadingRegion loading={res.state === 'loading'} label="Loading booking page">
          {res.state === 'error' ? (
            <div className="bk-error">
              <LoadError title="We couldn't load this booking page" message="Check your internet connection and try again." onRetry={res.retry} />
            </div>
          ) : (
            <SkeletonFrame visible={res.showSkeleton}>
              <BookingPageSkeleton services={biz.services.length} />
            </SkeletonFrame>
          )}
        </LoadingRegion>
      </div>
    );

  return (
    <div className={`bk theme-${biz.slug}`} style={brandVars(biz.brand)}>
      <OfflineBar text="You're offline. You can look around, but booking needs a connection." />
      {biz.sample && (
        <p className="demo-bar">
          Demo with sample times and prices. Nothing is booked or paid. <a href={`#dashboard-${biz.slug}`}>See {biz.owner}'s dashboard</a>
        </p>
      )}
      <div className="bk-grid">
        <aside className="bk-side">
          <BizHeader biz={biz} />
          <div className="side-extra">
            <h2 className="mini-h">Opening hours</h2>
            <HoursList biz={biz} />
            <p className="fine">{biz.deposit ? `A ${money(biz.deposit)} deposit secures your time. The rest is paid at your appointment.` : 'Prices are a guide. You pay at the shop, not online.'}</p>
          </div>
        </aside>

        <main className="bk-main">
          {upcoming && (
            <a className="upcoming" href={`#t-${upcoming.code}`}>
              <span>
                <b>{upcoming.status === 'pending' ? 'Requested' : "You're booked"}</b> {dateLong(upcoming.start)}, {clockStr(minsOf(upcoming.start))}
              </span>
              <span className="upcoming-go">View ticket <IconChevR size={16} /></span>
            </a>
          )}

          <section className="bk-sec" aria-labelledby="h-svc">
            <StepHead n={1} id="h-svc" done={!!svc}>Pick a service</StepHead>
            {groupsOf(biz).map(([group, list]) => (
            <div key={group || 'all'} className="svc-group">
            {group && <h3 className="svc-group-h">{group}</h3>}
            <ul className="svc-list">
              {list.map((s) => {
                const on = s.id === serviceId;
                return (
                  <li key={s.id} className={`svc${on ? ' is-on' : ''}${serviceId && !on ? ' is-dim' : ''}`}>
                    <button className="svc-btn" aria-pressed={on} onClick={() => setServiceId(on ? null : s.id)}>
                      <span className="svc-radio" aria-hidden="true" />
                      <span className="svc-name">
                        {s.short || s.name}
                        {s.note && <small>{s.note}</small>}
                      </span>
                      <span className="svc-dur">{durStr(s.mins)}</span>
                      <span className="svc-price">{money(s.price)}</span>
                    </button>
                    {hasExtras && (
                      <div className="svc-more" inert={!on} aria-hidden={!on}>
                        <div className="extras">
                          {!!biz.shapes?.length && (
                            <>
                              <p className="who" id={`shape-${s.id}`}>Shape</p>
                              <div className="chips" role="group" aria-labelledby={`shape-${s.id}`}>
                                {biz.shapes.map((x) => (
                                  <button key={x.id} aria-pressed={shape === x.id} className={`chip${shape === x.id ? ' is-on' : ''}`} onClick={() => setShape(x.id)}>
                                    {x.name}
                                    {x.price > 0 && <span className="chip-price">+{money(x.price)}</span>}
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                          {!!biz.addons?.length && (
                            <>
                              <p className="who" id={`add-${s.id}`}>Design add-ons <span>Pick any</span></p>
                              <div className="chips" role="group" aria-labelledby={`add-${s.id}`}>
                                {biz.addons.map((x) => {
                                  const sel = addons.includes(x.id);
                                  return (
                                    <button key={x.id} aria-pressed={sel} className={`chip${sel ? ' is-on' : ''}`} onClick={() => setAddons(sel ? addons.filter((a) => a !== x.id) : [...addons, x.id])}>
                                      {x.name}
                                      <span className="chip-price">{x.price ? `+${money(x.price)}` : x.note?.split(',')[0]}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </>
                          )}
                          <p className="run-total" aria-live="polite">
                            <span>Total{price.onTheDay ? ', before charms' : ''}</span>
                            <b>{money(price.total)}</b>
                          </p>
                        </div>
                      </div>
                    )}
                    {!hasExtras && biz.staff.length > 1 && (
                      <div className="svc-more" inert={!on} aria-hidden={!on}>
                        <div>
                          <p className="who" id={`who-${s.id}`}>Who would you like?</p>
                          <div className="chips" role="group" aria-labelledby={`who-${s.id}`}>
                            {[{ id: 'any', name: 'Anyone free' }, ...biz.staff].map((st) => (
                              <button key={st.id} aria-pressed={staff === st.id} className={`chip${staff === st.id ? ' is-on' : ''}`} onClick={() => setStaff(st.id)}>
                                {st.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            </div>
            ))}
          </section>

          <section ref={whenRef} className={`bk-sec when${svc ? ' is-ready' : ''}`} aria-labelledby="h-when">
            <StepHead n={2} id="h-when" done={!!slot}>Pick a day and time</StepHead>
            {!svc ? (
              <p className="hint">Choose a service first. Free times depend on how long it takes.</p>
            ) : (
              <>
                <div className="day-strip-wrap">
                  <button className="icon-btn" aria-label="Earlier days" onClick={() => stripRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}>
                    <IconChevL />
                  </button>
                  <div className="day-strip" ref={stripRef} role="group" aria-label="Choose a day">
                    {days.map((d, i) => {
                      const n = counts[i];
                      const dt = new Date(d);
                      const label = dayLabel(d, n);
                      return (
                        <button
                          key={d}
                          aria-pressed={d === day}
                          aria-label={`${i === 0 ? 'Today' : WEEKDAYS[dt.getDay()]} ${dt.getDate()} ${MONTHS[dt.getMonth()]}, ${label}`}
                          disabled={n === 0}
                          className={`day${d === day ? ' is-on' : ''}`}
                          onClick={() => pickDay(d)}
                        >
                          <span className="day-wd">{i === 0 ? 'Today' : WEEKDAYS[dt.getDay()]}</span>
                          <span className="day-n">{dt.getDate()}</span>
                          <span className="day-m">{n > 0 ? MONTHS[dt.getMonth()] : label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button className="icon-btn" aria-label="Later days" onClick={() => stripRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}>
                    <IconChevR />
                  </button>
                </div>
                <p className="sr" aria-live="polite">
                  {slots.length} free {slots.length === 1 ? 'time' : 'times'} on {dateLong(day)}
                </p>

                <div key={`${day}-${serviceId}-${staff}`} className={`slots slide-${dir}`}>
                  {groups.length === 0 ? (
                    <div className="empty">
                      <p>No free times left on {dateLong(day)}.</p>
                      {nextOpen && (
                        <button className="btn btn-soft" onClick={() => pickDay(nextOpen)}>
                          See {dateLong(nextOpen)}
                        </button>
                      )}
                    </div>
                  ) : (
                    groups.map((g) => (
                      <div key={g.name} className="slot-group" role="group" aria-label={g.name}>
                        <h3>{g.name}</h3>
                        <div className="slot-row">
                          {g.list.map((s) => {
                            const c = clock(minsOf(s.start));
                            const on = slot?.start === s.start;
                            return (
                              <button key={s.start} className={`slot${on ? ' is-on' : ''}`} aria-pressed={on} aria-label={`${c.hm} ${c.ap}`} onClick={() => setSlot(s)}>
                                {c.hm}
                                <small aria-hidden="true">{c.ap}</small>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </section>
          <div className="bar-spacer" />
        </main>
      </div>

      <div className={`book-bar${svc ? ' is-up' : ''}`} aria-hidden={!svc}>
        <div className="book-bar-in">
          <div className="bar-sum">
            <strong>{svc ? (hasExtras ? `${svc.name}, ${money(price.total)}` : svc.name) : 'Pick a service'}</strong>
            <span>
              {svc ? (slot ? `${dateLong(slot.start)}${staff === 'any' ? '' : `, with ${staffName(slot.staffId)}`}` : (price.label ? price.label[0].toUpperCase() + price.label.slice(1) : 'Now pick a time')) : ''}
            </span>
          </div>
          <button className="btn btn-primary btn-lg" disabled={!slot || !online} tabIndex={svc ? 0 : -1} onClick={() => setForm(true)}>
            <span key={`${slot?.start || 0}-${online}`} className="morph">{!online ? 'Offline' : slot ? `Book ${clockStr(minsOf(slot.start))}` : 'Pick a time'}</span>
          </button>
        </div>
      </div>

      <DetailsSheet
        open={form}
        biz={biz}
        onClose={() => setForm(false)}
        summary={svc && slot ? `${svc.name}${price.label ? ` with ${price.label}` : ''}, ${dateLong(slot.start)} at ${clockStr(minsOf(slot.start))}` : ''}
        total={hasExtras ? price.total : undefined}
        onTheDay={price.onTheDay}
        onTaken={() => {
          setForm(false);
          setSlot(null);
        }}
        onSubmit={(client, phone, note) => {
          if (!svc || !slot) return 'taken';
          // Re-check against the freshest data: someone else may have taken the time
          // while this client was typing. The real app does this inside a DB transaction.
          const still = slotsFor(biz, svc, staff, dayStart(slot.start).getTime(), freshState().bookings).find((s) => s.start === slot.start);
          if (!still) return 'taken';
          const b = addBooking({
            biz: biz.slug,
            serviceId: svc.id,
            staffId: still.staffId,
            start: slot.start,
            end: slot.start + svc.mins * 60000,
            client,
            phone,
            note,
            status: biz.autoConfirm ? 'confirmed' : 'pending',
            source: 'online',
            ...(hasExtras ? { extras: price.label || undefined, total: price.total } : {}),
          });
          const me = readMe();
          writeMe({ ...me, codes: [...(me.codes || []), b.code].slice(-20) });
          setForm(false);
          setMade(b);
          setSlot(null);
          return 'ok';
        }}
      />

      {made && (
        <PrintedTicket
          booking={made}
          biz={biz}
          onDone={() => {
            setMade(null);
            setServiceId(null);
            setShape(biz.shapes?.[0]?.id || null);
            setAddons([]);
          }}
        />
      )}
    </div>
  );
}

type DetailsProps = {
  total?: number;
  onTheDay?: boolean;
  open: boolean;
  onSubmit: (n: string, p: string, note?: string) => 'ok' | 'taken' | undefined;
  onTaken: () => void;
  summary?: string;
  biz: Business;
};

function DetailsSheet({ onClose, ...p }: DetailsProps & { onClose: () => void }) {
  const initial = useMemo(() => (readMe().name ? '#f-note' : '#f-name'), [p.open]);
  return (
    <Sheet open={p.open} onClose={onClose} title="Step 3: Your details" initial={initial}>
      <DetailsForm {...p} />
    </Sheet>
  );
}

// Name, WhatsApp number, note, policies and the send button. Used in the one-page sheet and
// as the last step of the booking flow (which shows its own summary, so summary is optional).
export function DetailsForm({ open, onSubmit, onTaken, summary, biz, total, onTheDay }: DetailsProps) {
  const saved = useMemo(readMe, [open]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [remember, setRemember] = useState(true);
  const [touched, setTouched] = useState<{ name?: boolean; phone?: boolean; agree?: boolean }>({});
  const [busy, setBusy] = useState(false);
  const [taken, setTaken] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const online = useOnline();
  const needsAgree = !!biz.policies?.length;

  useEffect(() => {
    if (!open) return;
    setName(saved.name || '');
    setPhone(saved.phone ? formatPhone(saved.phone) : '');
    setNote('');
    setTouched({});
    setAgreed(false);
    setBusy(false);
    setTaken(false);
  }, [open]);

  const digits = nationalDigits(phone);
  const nameErr = name.trim().length < 2 ? 'Add your name so they know who is coming.' : '';
  const phoneErr = !digits ? 'Add your WhatsApp number so they can reach you.' : digits.length !== 9 ? 'That number looks short. Ghana numbers have 10 digits, like 024 123 4567.' : '';

  const agreeErr = needsAgree && !agreed ? 'Tick the box to say you have read the booking policies.' : '';
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, phone: true, agree: true });
    if (nameErr || phoneErr || agreeErr) {
      document.getElementById(nameErr ? 'f-name' : phoneErr ? 'f-phone' : 'f-agree')?.focus();
      return;
    }
    setBusy(true);
    // A short pause stands in for the network round trip, so the button can show progress.
    setTimeout(() => {
      const r = onSubmit(name.trim(), `233${digits}`, note.trim() || undefined);
      if (r === 'taken') {
        setBusy(false);
        setTaken(true);
        return;
      }
      if (remember) writeMe({ ...readMe(), name: name.trim(), phone: `233${digits}` });
      else writeMe({ codes: readMe().codes });
    }, 650);
  };

  return (
    <>
      {summary !== undefined && (
      <div className="sheet-sum">
        <p>{summary}</p>
        {total !== undefined && (
          <p className="sum-money">
            {money(total)} total{onTheDay ? ' plus charms' : ''}.
            {biz.deposit ? ` ${money(biz.deposit)} deposit now, ${money(Math.max(0, total - biz.deposit))} at your appointment.` : ''}
          </p>
        )}
      </div>
      )}
      {taken ? (
        <div className="alert" role="alert">
          <p><b>Sorry, that time was just taken.</b> Someone else booked it while you were filling this in.</p>
          <button className="btn btn-primary btn-block" onClick={onTaken}>Choose another time</button>
        </div>
      ) : (
        <form className="form" onSubmit={submit} noValidate>
          <label className="field">
            <span>Your name</span>
            <input
              id="f-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, name: true }))}
              autoComplete="name"
              aria-invalid={touched.name && !!nameErr}
              aria-describedby={touched.name && nameErr ? 'e-name' : undefined}
            />
            {touched.name && nameErr && <em className="err" id="e-name">{nameErr}</em>}
          </label>
          <label className="field">
            <span>WhatsApp number</span>
            <div className="phone-in">
              <span className="cc" aria-hidden="true">+233</span>
              <input
                id="f-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(formatPhone(e.target.value) || e.target.value.replace(/[^\d+ ]/g, ''))}
                onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                autoComplete="tel-national"
                placeholder="024 123 4567"
                aria-invalid={touched.phone && !!phoneErr}
                aria-describedby={touched.phone && phoneErr ? 'e-phone' : 'h-phone'}
              />
            </div>
            {touched.phone && phoneErr ? <em className="err" id="e-phone">{phoneErr}</em> : <small className="help" id="h-phone">{biz.owner} uses this to confirm or remind you.</small>}
          </label>
          <label className="field">
            <span>Note for {biz.owner} <i>(optional)</i></span>
            <textarea id="f-note" rows={2} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder={biz.trade === 'nails' ? 'Colour, shape or design ideas' : 'Anything they should know'} />
          </label>
          <label className="check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Remember my details on this phone
          </label>
          {needsAgree && (
            <section className="policies" aria-labelledby="pol-h">
              <h3 id="pol-h">Before you book</h3>
              <ul>
                {biz.policies!.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              {biz.deposit && (
                <p className="deposit">
                  <b>How to pay the {money(biz.deposit)} deposit.</b> {biz.owner} sends payment details on WhatsApp when she confirms your request. Your time is secured once the deposit is in.
                </p>
              )}
              <label className="check check-agree">
                <input
                  id="f-agree"
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  aria-invalid={touched.agree && !!agreeErr}
                  aria-describedby={touched.agree && agreeErr ? 'e-agree' : undefined}
                />
                I've read the policies
              </label>
              {touched.agree && agreeErr && <em className="err" id="e-agree">{agreeErr}</em>}
            </section>
          )}
          <p className="fine">No account{biz.deposit ? ' and nothing to pay here.' : ' and no payment.'} {biz.autoConfirm ? 'Your time is held as soon as you confirm.' : `${biz.owner} confirms requests on WhatsApp, usually within the hour.`}</p>
          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy || !online} aria-busy={busy}>
            {busy && <span className="spin" aria-hidden="true" />}
            {!online ? 'Offline, try again soon' : busy ? (biz.autoConfirm ? 'Confirming booking…' : 'Sending request…') : biz.autoConfirm ? 'Confirm booking' : 'Send booking request'}
          </button>
        </form>
      )}
    </>
  );
}

// Main service plus whatever the client added, e.g. "Application, long with almond shape, chrome".
export function serviceText(name: string | undefined, b: Pick<Booking, 'extras'>) {
  return `${name || 'Appointment'}${b.extras ? ` with ${b.extras}` : ''}`;
}

// Services under their headings (Application, Stick-ons), in the order the owner listed them.
export function groupsOf(biz: Business): [string, Business['services']][] {
  const out: [string, Business['services']][] = [];
  for (const s of biz.services) {
    const g = s.group || '';
    const hit = out.find((x) => x[0] === g);
    if (hit) hit[1].push(s);
    else out.push([g, [s]]);
  }
  return out;
}

function ticketUrl(code: string) {
  return `${location.href.split('#')[0]}#t-${code}`;
}

export function PrintedTicket({ booking, biz, onDone }: { booking: Booking; biz: Business; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true, onDone, '.print-lead');
  const svc = biz.services.find((s) => s.id === booking.serviceId);
  const st = biz.staff.find((s) => s.id === booking.staffId);
  const when = `${dateLong(booking.start)} at ${clockStr(minsOf(booking.start))}`;
  const what = serviceText(svc?.name, booking);
  return (
    <div className="print-scrim" role="dialog" aria-modal="true" aria-labelledby="print-lead" ref={ref}>
      <div className="print-stage">
        <p className="print-lead" id="print-lead" tabIndex={-1}>
          {booking.status === 'confirmed' ? `You're booked at ${biz.name}.` : biz.deposit ? `Request sent. ${biz.owner} will confirm on WhatsApp and send you how to pay the ${money(biz.deposit)} deposit.` : `Request sent. ${biz.owner} will confirm on WhatsApp.`}
        </p>
        <Ticket bizName={biz.name} brand={biz.brand} service={what} staff={st?.name} start={booking.start} end={booking.end} client={booking.client} code={booking.code} status={booking.status} animate />
        <div className="print-actions">
          <WaButton biz={biz} className="btn btn-wa btn-block" text={`Hi ${biz.owner}, I just booked ${what}${booking.total ? ` (${money(booking.total)})` : ''} for ${when}. My name is ${booking.client}, booking code ${booking.code}.`}>
            <IconWhatsApp size={18} /> Send to {biz.owner} on WhatsApp
          </WaButton>
          <div className="row2">
            <a className="btn btn-soft" href={gcalLink(`${what} at ${biz.name}`, booking.start, booking.end, `Booking code ${booking.code}. Manage: ${ticketUrl(booking.code)}`, biz.area)} target="_blank" rel="noreferrer">
              <IconCalendar size={18} /> Add to calendar
            </a>
            <button className="btn btn-soft" onClick={() => copyText(ticketUrl(booking.code), 'Ticket link copied')}>
              <IconCopy size={18} /> Copy ticket link
            </button>
          </div>
          <button className="btn btn-ghost btn-block" onClick={onDone}>
            Done
          </button>
          <p className="print-note">You can find this ticket again on {biz.name}'s booking page.</p>
        </div>
      </div>
    </div>
  );
}

export function TicketPage({ code }: { code: string }) {
  const store = useStore();
  const b = store.bookings.find((x) => x.code === code);
  const [tearing, setTearing] = useState(false);
  const [ask, setAsk] = useState(false);
  const res = useResource(`ticket:${code}`);
  if (res.state !== 'ready')
    return (
      <LoadingRegion className="ticket-page" loading={res.state === 'loading'} label="Loading your booking">
        {res.state === 'error' ? (
          <LoadError title="We couldn't load your booking" message="Check your internet connection and try again. Your booking is safe." onRetry={res.retry} />
        ) : (
          <SkeletonFrame visible={res.showSkeleton}>
            <TicketSkeleton />
          </SkeletonFrame>
        )}
      </LoadingRegion>
    );
  if (!b)
    return (
      <div className="ticket-page">
        <div className="empty">
          <h1 className="sec-h">We couldn't find that booking</h1>
          <p>The link may be mistyped. Check the code in your WhatsApp message, or book again.</p>
          <a className="btn btn-primary" href="#home">Go to the home page</a>
        </div>
      </div>
    );
  const biz = getBusiness(b.biz, store)!;
  const svc = biz.services.find((s) => s.id === b.serviceId);
  const st = biz.staff.find((s) => s.id === b.staffId);
  const canCancel = (b.status === 'pending' || b.status === 'confirmed') && b.start > Date.now();
  const cancel = () => {
    setAsk(false);
    setTearing(true);
    setTimeout(() => {
      const prev = setStatus(b.id, 'cancelled');
      setTearing(false);
      toast('Booking cancelled', 'plain', { label: 'Undo', onClick: () => prev && setStatus(b.id, prev) });
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650);
  };
  return (
    <div className={`ticket-page theme-${biz.slug}`} style={brandVars(biz.brand)}>
      <a className="back" href={`#${biz.slug}`}>
        <IconChevL size={18} /> {biz.name}
      </a>
      <h1 className="sr">Your booking at {biz.name}</h1>
      <Ticket bizName={biz.name} brand={biz.brand} service={serviceText(svc?.name, b)} staff={st?.name} start={b.start} end={b.end} client={b.client} code={b.code} status={b.status} tearing={tearing} />
      <div className="print-actions">
        {b.status !== 'cancelled' && (
          <WaButton biz={biz} className="btn btn-wa btn-block" text={`Hi ${biz.owner}, about my booking ${b.code} on ${dateLong(b.start)}.`}>
            <IconWhatsApp size={18} /> Message {biz.owner}
          </WaButton>
        )}
        {canCancel && !ask && (
          <button className="btn btn-ghost btn-block" onClick={() => setAsk(true)}>
            Cancel this booking
          </button>
        )}
        {ask && (
          <div className="confirm-box" role="alertdialog" aria-labelledby="cx-q">
            <p id="cx-q">Cancel {svc?.name} on {dateLong(b.start)}? {biz.owner} will see the time is free again.</p>
            <div className="row2">
              <button className="btn btn-danger" onClick={cancel}>Yes, cancel it</button>
              <button className="btn btn-soft" onClick={() => setAsk(false)} autoFocus>Keep it</button>
            </div>
          </div>
        )}
        {b.status === 'cancelled' && (
          <a className="btn btn-primary btn-block" href={`#${biz.slug}`}>
            Book a new time
          </a>
        )}
      </div>
    </div>
  );
}
