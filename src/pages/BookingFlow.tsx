// Client booking as a short flow, one decision per screen:
//   home (the business) → pick a service (+ its options) → pick a time → review and send.
// White and minimal. The phone's back button steps back through the flow.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { brandVars } from '../lib/color';
import { useStore, getBusiness, addBooking, freshState } from '../lib/store';
import { slotsFor, clock, clockStr, minsOf, dateLong, durStr, openState, addDays, WEEKDAYS, MONTHS, type Slot } from '../lib/time';
import { dayStart, type Booking } from '../data';
import { LOGOS } from '../logos';
import { useResource, type LoadState } from '../lib/load';
import { LoadingRegion, SkeletonFrame, LoadError, FlowHomeSkeleton, SlotsSkeleton } from '../components/Skeleton';
import { Sheet, useOnline, OfflineBar, useEdgeFade } from '../components/UI';
import { IconChevL, IconChevR, IconX, IconPlus, IconCheck, IconPin, IconWhatsApp, IconClock } from '../components/Icons';
import { money, readMe, writeMe, WaButton, HoursList, groupsOf, priceUp, PrintedTicket, DetailsForm } from './Booking';

type Step = 'home' | 'services' | 'time' | 'review';
const STEPS: Step[] = ['services', 'time', 'review'];
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function BookingFlow({ slug }: { slug: string }) {
  const store = useStore();
  const biz = getBusiness(slug, store)!;
  const online = useOnline();
  const res = useResource(`biz:${slug}`);

  const [step, setStep] = useState<Step>('home');
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [shape, setShape] = useState<string | null>(biz.shapes?.[0]?.id || null);
  const [addons, setAddons] = useState<string[]>([]);
  const [staff, setStaff] = useState('any');
  const [day, setDay] = useState(dayStart(Date.now()).getTime());
  const [slot, setSlot] = useState<Slot | null>(null);
  const [made, setMade] = useState<Booking | null>(null);
  // The options sheet works on a draft, so closing it without "Add" changes nothing.
  const [opt, setOpt] = useState<{ id: string; shape: string | null; addons: string[] } | null>(null);

  // Free times come from the server per day (here a simulated fetch): the time step shows
  // a skeleton for a day not loaded yet, and a day already loaded opens instantly.
  const dayRes = useResource(`day:${slug}:${day}`);

  const base = biz.services.find((s) => s.id === serviceId) || null;
  const price = priceUp(biz, base, shape, addons);
  const svc = useMemo(() => (base ? { ...base, mins: price.mins } : null), [base, price.mins]);
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(dayStart(Date.now()).getTime(), i)), []);
  const counts = useMemo(() => (svc ? days.map((d) => slotsFor(biz, svc, staff, d, store.bookings).length) : days.map(() => 0)), [svc, staff, store.bookings, biz, days]);
  const slots = useMemo(() => (svc ? slotsFor(biz, svc, staff, day, store.bookings) : []), [svc, staff, day, store.bookings, biz]);

  // Steps live in the browser history, so the phone's back gesture goes back one step.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => setStep((e.state && e.state.flow) || 'home');
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);
  const go = (s: Step) => {
    history.pushState({ flow: s }, '');
    setStep(s);
  };
  const back = () => (history.state && history.state.flow ? history.back() : setStep('home'));
  const close = () => {
    history.replaceState(null, '');
    setStep('home');
  };
  useEffect(() => {
    scrollTo({ top: 0, behavior: 'auto' });
    document.querySelector<HTMLElement>('.fl-title')?.focus({ preventScroll: true });
  }, [step]);

  // A new service or length: start at the first day with room, and drop a time that no longer fits.
  useEffect(() => {
    if (!svc) return;
    const i = counts.findIndex((n) => n > 0);
    if (i >= 0 && !counts[days.indexOf(day)]) setDay(days[i]);
  }, [serviceId, price.mins, staff]);
  // On the time step only: on the review step the send re-checks and explains instead,
  // so the form never vanishes under the client.
  useEffect(() => {
    if (step === 'time' && slot && !slots.some((s) => s.start === slot.start)) setSlot(null);
  }, [slots, step]);

  const openOptions = (id: string) => {
    const has = !!(biz.shapes?.length || biz.addons?.length);
    if (!has) {
      setServiceId(id);
      return;
    }
    setOpt(id === serviceId ? { id, shape, addons } : { id, shape: biz.shapes?.[0]?.id || null, addons: [] });
  };
  const commit = () => {
    if (!opt) return;
    setServiceId(opt.id);
    setShape(opt.shape);
    setAddons(opt.addons);
    setOpt(null);
  };

  const groups = groupsOf(biz);
  const upcoming = useMemo(() => {
    const codes = readMe().codes || [];
    return store.bookings
      .filter((b) => b.biz === slug && codes.includes(b.code) && (b.status === 'pending' || b.status === 'confirmed') && b.end > Date.now())
      .sort((a, b) => a.start - b.start)[0];
  }, [store.bookings, slug, made]);

  if (res.state !== 'ready')
    return (
      <div className={`bk fl theme-${biz.slug}`} style={brandVars(biz.brand)}>
        <OfflineBar text="You're offline. You can look around, but booking needs a connection." />
        {biz.sample && (
          <p className="demo-bar">
            Demo with sample times and prices. Nothing is booked or paid. <a href={`#dashboard-${biz.slug}`}>See {biz.owner}'s dashboard</a>
          </p>
        )}
        <LoadingRegion loading={res.state === 'loading'} label="Loading booking page">
          {res.state === 'error' ? (
            <div className="fl-page fl-home">
              <LoadError title="We couldn't load this booking page" message="Check your internet connection and try again." onRetry={res.retry} />
            </div>
          ) : (
            <SkeletonFrame visible={res.showSkeleton}>
              <FlowHomeSkeleton groups={groupsOf(biz).map(([, l]) => Math.min(l.length, 3))} />
            </SkeletonFrame>
          )}
        </LoadingRegion>
      </div>
    );

  const o = openState(biz);
  const stepNo = STEPS.indexOf(step) + 1;
  const from = Math.min(...biz.services.map((s) => s.price));

  const Top = ({ title }: { title: string }) => (
    <header className="fl-top">
      <div className="fl-top-row">
        <button className="fl-icon" onClick={back} aria-label="Back">
          <IconChevL />
        </button>
        <span className="fl-top-name">{biz.name}</span>
        <button className="fl-icon" onClick={close} aria-label="Close booking">
          <IconX />
        </button>
      </div>
      <div className="fl-progress" aria-hidden="true">
        {STEPS.map((s, i) => (
          <span key={s} className={i < stepNo ? 'is-on' : ''} />
        ))}
      </div>
      <h1 className="fl-title" tabIndex={-1}>
        <span className="sr">Step {stepNo} of 3: </span>
        {title}
      </h1>
    </header>
  );

  return (
    <div className={`bk fl theme-${biz.slug}`} style={brandVars(biz.brand)}>
      <OfflineBar text="You're offline. You can look around, but booking needs a connection." />

      {step === 'home' && (
        <>
          {biz.sample && (
            <p className="demo-bar">
              Demo with sample times and prices. Nothing is booked or paid. <a href={`#dashboard-${biz.slug}`}>See {biz.owner}'s dashboard</a>
            </p>
          )}
          <main className="fl-page fl-home">
            <header className="fl-hero">
              {LOGOS[biz.slug] && <img className="fl-logo" src={LOGOS[biz.slug]} alt={`${biz.name} logo`} />}
              <h1 className="fl-name">{biz.name}</h1>
              {biz.tagline && <p className="fl-tag">{biz.tagline}</p>}
              <p className="fl-meta">
                <span className={`fl-open${o.open ? ' is-open' : ''}`}>
                  <span className="open-dot" aria-hidden="true" /> {o.text}
                </span>
                <span className="fl-area">
                  <IconPin size={15} /> {biz.area}
                </span>
              </p>
              <WaButton biz={biz} className="fl-pill" text={`Hi ${biz.owner}, I have a question about booking.`}>
                <IconWhatsApp size={17} /> Ask on WhatsApp
              </WaButton>
            </header>

            {upcoming && (
              <a className="upcoming" href={`#t-${upcoming.code}`}>
                <span>
                  <b>{upcoming.status === 'pending' ? 'Requested' : "You're booked"}</b> {dateLong(upcoming.start)}, {clockStr(minsOf(upcoming.start))}
                </span>
                <span className="upcoming-go">
                  View ticket <IconChevR size={16} />
                </span>
              </a>
            )}

            <section className="fl-sec" aria-labelledby="fl-svc-h">
              <h2 id="fl-svc-h" className="fl-h2">Services</h2>
              {groups.map(([g, list]) => (
                <div key={g || 'all'} className="fl-group">
                  {g && <h3 className="fl-h3">{g}</h3>}
                  <ul className="fl-cards">
                    {list.map((s) => (
                      <li key={s.id} className="fl-card">
                        <div className="fl-card-txt">
                          <span className="fl-card-name">{s.short && g ? `${g}, ${s.short.toLowerCase()}` : s.name}</span>
                          <span className="fl-card-dur">{durStr(s.mins)}</span>
                          <span className="fl-card-price">{money(s.price)}</span>
                        </div>
                        <button
                          className="fl-pill fl-pill-sm"
                          onClick={() => {
                            go('services');
                            openOptions(s.id);
                          }}
                          aria-label={`Book ${s.name}`}
                        >
                          Book
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>

            <section className="fl-sec" aria-labelledby="fl-hours-h">
              <h2 id="fl-hours-h" className="fl-h2">Opening hours</h2>
              <HoursList biz={biz} />
            </section>
            {!!biz.policies?.length && (
              <section className="fl-sec" aria-labelledby="fl-pol-h">
                <h2 id="fl-pol-h" className="fl-h2">Good to know</h2>
                <ul className="fl-notes">
                  {biz.policies.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </section>
            )}
          </main>
          <div className="fl-bar">
            <div className="fl-bar-in">
              <span className="fl-bar-sum">
                <span>{biz.services.length} services</span>
                <small>from {money(from)}</small>
              </span>
              <button className="fl-cta" onClick={() => go('services')}>
                Book now
              </button>
            </div>
          </div>
        </>
      )}

      {step === 'services' && (
        <>
          <main className="fl-page">
            <Top title="Select a service" />
            {groups.length > 1 && (
              <nav className="fl-chips" aria-label="Service groups">
                {groups.map(([g]) => (
                  <button key={g} className="fl-chip" onClick={() => document.getElementById(`g-${g}`)?.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' })}>
                    {g}
                  </button>
                ))}
              </nav>
            )}
            {groups.map(([g, list]) => (
              <section key={g || 'all'} className="fl-group" id={`g-${g}`} aria-labelledby={`gh-${g}`}>
                {g && <h2 className="fl-h3" id={`gh-${g}`}>{g}</h2>}
                <ul className="fl-cards">
                  {list.map((s) => {
                    const on = s.id === serviceId;
                    return (
                      <li key={s.id} className={`fl-card fl-card-pick${on ? ' is-on' : ''}`}>
                        <button className="fl-card-btn" onClick={() => openOptions(s.id)} aria-pressed={on} aria-label={`${s.name}, ${durStr(s.mins)}, ${money(s.price)}${on ? ', selected' : ''}`}>
                          <span className="fl-card-txt">
                            <span className="fl-card-name">{s.short || s.name}</span>
                            <span className="fl-card-dur">{durStr(on ? price.mins : s.mins)}</span>
                            {on && price.label && <span className="fl-card-extra">{price.label[0].toUpperCase() + price.label.slice(1)}</span>}
                            <span className="fl-card-price">{money(on ? price.total : s.price)}</span>
                          </span>
                          <span className="fl-add" aria-hidden="true">{on ? <IconCheck size={18} /> : <IconPlus size={18} />}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </main>
          <Bar
            show={!!svc}
            title={svc ? `${money(price.total)}${price.onTheDay ? ' + charms' : ''}` : ''}
            sub={svc ? `1 service, ${durStr(price.mins)}` : ''}
            label="Continue"
            onGo={() => go('time')}
          />
        </>
      )}

      {step === 'time' && svc && (
        <>
          <main className="fl-page">
            <Top title="Select a time" />
            {biz.staff.length > 1 && (
              <div className="fl-chips" role="group" aria-label="Who would you like?">
                {[{ id: 'any', name: 'Anyone free' }, ...biz.staff].map((st) => (
                  <button key={st.id} className={`fl-chip${staff === st.id ? ' is-on' : ''}`} aria-pressed={staff === st.id} onClick={() => setStaff(st.id)}>
                    {st.name}
                  </button>
                ))}
              </div>
            )}
            <TimePicker biz={biz} days={days} counts={counts} day={day} setDay={(d) => (setDay(d), setSlot(null))} slots={slots} slot={slot} setSlot={setSlot} load={dayRes} />
          </main>
          <Bar
            show
            title={slot ? `${dateLong(slot.start)}, ${clockStr(minsOf(slot.start))}` : `${money(price.total)}${price.onTheDay ? ' + charms' : ''}`}
            sub={slot ? `${base!.name}, ${money(price.total)}` : `${base!.name}, ${durStr(price.mins)}`}
            label="Continue"
            disabled={!slot || dayRes.state !== 'ready'}
            onGo={() => go('review')}
          />
        </>
      )}

      {step === 'review' && svc && slot && (
        <main className="fl-page fl-review">
          <Top title="Review and send" />
          <section className="fl-sum" aria-label="Your booking">
            <p className="fl-sum-when">
              <IconClock size={18} />
              <span>
                <b>{dateLong(slot.start)}</b>
                <span>
                  {clockStr(minsOf(slot.start))} – {clockStr(minsOf(slot.start) + price.mins)} ({durStr(price.mins)})
                </span>
              </span>
            </p>
            <dl className="fl-lines">
              <div>
                <dt>{base!.name}</dt>
                <dd>{money(base!.price)}</dd>
              </div>
              {[...(biz.shapes || []).filter((x) => x.id === shape), ...(biz.addons || []).filter((x) => addons.includes(x.id))].map((x) => (
                <div key={x.id} className="is-extra">
                  <dt>{biz.shapes?.some((y) => y.id === x.id) ? `${x.name} shape` : x.name}</dt>
                  <dd>{x.price ? money(x.price) : x.note?.split(',')[0] || 'Free'}</dd>
                </div>
              ))}
              <div className="is-total">
                <dt>Total{price.onTheDay ? ', before charms' : ''}</dt>
                <dd>{money(price.total)}</dd>
              </div>
              {!!biz.deposit && (
                <div className="is-dep">
                  <dt>Deposit to secure your time</dt>
                  <dd>{money(biz.deposit)}</dd>
                </div>
              )}
              {!!biz.deposit && (
                <div className="is-dep">
                  <dt>Paid at your appointment</dt>
                  <dd>{money(Math.max(0, price.total - biz.deposit))}</dd>
                </div>
              )}
            </dl>
            <button className="fl-link" onClick={() => go('services')}>Change service</button>
          </section>
          <h2 className="fl-h2">Your details</h2>
          <div className="fl-form">
            <DetailsForm
              open
              biz={biz}
              total={price.total}
              onTheDay={price.onTheDay}
              onTaken={() => {
                setSlot(null);
                back();
              }}
              onSubmit={(client, phone, note) => {
                // Re-check against the freshest data: someone may have taken the time meanwhile.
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
                  extras: price.label || undefined,
                  total: price.total,
                });
                const me = readMe();
                writeMe({ ...me, codes: [...(me.codes || []), b.code].slice(-20) });
                setMade(b);
                return 'ok';
              }}
            />
          </div>
          {!online && <p className="fine">You're offline. Sending needs a connection.</p>}
        </main>
      )}

      {opt && (
        <OptionsSheet
          biz={biz}
          draft={opt}
          setDraft={setOpt}
          isUpdate={opt.id === serviceId}
          onClose={() => setOpt(null)}
          onAdd={commit}
        />
      )}

      {made && (
        <PrintedTicket
          booking={made}
          biz={biz}
          onDone={() => {
            setMade(null);
            setServiceId(null);
            setShape(biz.shapes?.[0]?.id || null);
            setAddons([]);
            setSlot(null);
            close();
          }}
        />
      )}
    </div>
  );
}

function Bar({ show, title, sub, label, disabled, onGo }: { show: boolean; title: string; sub: string; label: string; disabled?: boolean; onGo: () => void }) {
  return (
    <div className={`fl-bar${show ? ' is-up' : ''}`} aria-hidden={!show} inert={!show}>
      <div className="fl-bar-in">
        <span className="fl-bar-sum" aria-live="polite">
          <span>{title}</span>
          <small>{sub}</small>
        </span>
        <button className="fl-cta" disabled={disabled} onClick={onGo}>
          {label}
        </button>
      </div>
    </div>
  );
}

type Draft = { id: string; shape: string | null; addons: string[] };
function OptionsSheet({ biz, draft, setDraft, isUpdate, onClose, onAdd }: { biz: ReturnType<typeof getBusiness> & {}; draft: Draft; setDraft: (d: Draft) => void; isUpdate: boolean; onClose: () => void; onAdd: () => void }) {
  const s = biz.services.find((x) => x.id === draft.id)!;
  const p = priceUp(biz, s, draft.shape, draft.addons);
  const [open, setOpen] = useState(true);
  const done = (f: () => void) => {
    setOpen(false);
    setTimeout(f, 200);
  };
  return (
    <Sheet open={open} onClose={() => done(onClose)} title={s.name}>
      <div className="opt">
        <p className="opt-base">
          {durStr(s.mins)} · {money(s.price)}
        </p>
        {!!biz.shapes?.length && (
          <fieldset className="opt-set">
            <legend>
              Shape <small>Required</small>
            </legend>
            {biz.shapes.map((x) => (
              <label key={x.id} className="opt-row">
                <span className="opt-name">{x.name}</span>
                <span className="opt-price">{x.price ? `+${money(x.price)}` : 'Included'}</span>
                <input type="radio" name="opt-shape" checked={draft.shape === x.id} onChange={() => setDraft({ ...draft, shape: x.id })} />
              </label>
            ))}
          </fieldset>
        )}
        {!!biz.addons?.length && (
          <fieldset className="opt-set">
            <legend>
              Design add-ons <small>Optional, pick any</small>
            </legend>
            {biz.addons.map((x) => {
              const on = draft.addons.includes(x.id);
              return (
                <label key={x.id} className="opt-row">
                  <span className="opt-name">
                    {x.name}
                    {x.note && <small>{x.note}</small>}
                  </span>
                  <span className="opt-price">{x.price ? `+${money(x.price)}` : 'On the day'}</span>
                  <input type="checkbox" checked={on} onChange={() => setDraft({ ...draft, addons: on ? draft.addons.filter((a) => a !== x.id) : [...draft.addons, x.id] })} />
                </label>
              );
            })}
          </fieldset>
        )}
        <div className="opt-foot">
          <span className="opt-total" aria-live="polite">
            <b>{money(p.total)}</b>
            <small>{durStr(p.mins)}{p.onTheDay ? ', charms extra' : ''}</small>
          </span>
          <button className="fl-cta" onClick={() => done(onAdd)}>
            {isUpdate ? 'Update' : 'Add'}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function TimePicker({ biz, days, counts, day, setDay, slots, slot, setSlot, load }: { biz: ReturnType<typeof getBusiness> & {}; days: number[]; counts: number[]; day: number; setDay: (d: number) => void; slots: Slot[]; slot: Slot | null; setSlot: (s: Slot) => void; load: { state: LoadState; showSkeleton: boolean; retry: () => void } }) {
  const stripRef = useRef<HTMLDivElement>(null);
  useEdgeFade(stripRef, []);
  // Keep the chosen day clear of the faded ends, scrolling only the strip.
  useEffect(() => {
    const strip = stripRef.current;
    const chip = strip?.querySelector<HTMLElement>('.day.is-on');
    if (!strip || !chip) return;
    const EDGE = 52;
    const x = chip.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
    let to = strip.scrollLeft;
    if (x - EDGE < strip.scrollLeft) to = x - EDGE;
    else if (x + chip.offsetWidth + EDGE > strip.scrollLeft + strip.clientWidth) to = x + chip.offsetWidth + EDGE - strip.clientWidth;
    to = Math.max(0, Math.min(to, strip.scrollWidth - strip.clientWidth));
    if (Math.abs(to - strip.scrollLeft) > 1) strip.scrollTo({ left: to, behavior: reduce() ? 'auto' : 'smooth' });
  }, [day]);

  const label = (d: number, n: number) => {
    const h = biz.hours[new Date(d).getDay()];
    if (!h || (d === days[0] && minsOf(Date.now()) >= h[1] - 20)) return 'Closed';
    return n === 0 ? 'Full' : `${n} free`;
  };
  const groups = [
    { name: 'Morning', list: slots.filter((s) => minsOf(s.start) < 720) },
    { name: 'Afternoon', list: slots.filter((s) => minsOf(s.start) >= 720 && minsOf(s.start) < 1020) },
    { name: 'Evening', list: slots.filter((s) => minsOf(s.start) >= 1020) },
  ].filter((g) => g.list.length);
  const nextIdx = counts.findIndex((n, i) => days[i] > day && n > 0);

  return (
    <>
      <div className="day-strip-wrap">
        <button className="icon-btn" aria-label="Earlier days" onClick={() => stripRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}>
          <IconChevL />
        </button>
        <div className="day-strip" ref={stripRef} role="group" aria-label="Choose a day">
          {days.map((d, i) => {
            const n = counts[i];
            const dt = new Date(d);
            const l = label(d, n);
            return (
              <button
                key={d}
                aria-pressed={d === day}
                aria-label={`${i === 0 ? 'Today' : WEEKDAYS[dt.getDay()]} ${dt.getDate()} ${MONTHS[dt.getMonth()]}, ${l}`}
                disabled={n === 0}
                className={`day${d === day ? ' is-on' : ''}`}
                onClick={() => setDay(d)}
              >
                <span className="day-wd">{i === 0 ? 'Today' : WEEKDAYS[dt.getDay()]}</span>
                <span className="day-n">{dt.getDate()}</span>
                <span className="day-m">{n > 0 ? MONTHS[dt.getMonth()] : l}</span>
              </button>
            );
          })}
        </div>
        <button className="icon-btn" aria-label="Later days" onClick={() => stripRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}>
          <IconChevR />
        </button>
      </div>
      <p className="sr" aria-live="polite">
        {load.state === 'ready' ? `${slots.length} free ${slots.length === 1 ? 'time' : 'times'} on ${dateLong(day)}` : ''}
      </p>
      <LoadingRegion className="fl-slots" loading={load.state === 'loading'} label={`Loading free times for ${dateLong(day)}`}>
        {load.state === 'error' ? (
          <LoadError title="We couldn't load the free times" message="Check your internet connection and try again." onRetry={load.retry} />
        ) : load.state === 'loading' ? (
          <SkeletonFrame visible={load.showSkeleton}>
            <SlotsSkeleton />
          </SkeletonFrame>
        ) : groups.length === 0 ? (
          <div className="empty">
            <p>No free times left on {dateLong(day)}.</p>
            {nextIdx >= 0 && (
              <button className="fl-pill" onClick={() => setDay(days[nextIdx])}>
                See {dateLong(days[nextIdx])}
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
      </LoadingRegion>
    </>
  );
}
