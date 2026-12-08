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

// The booking page: a step-by-step flow (see BookingFlow.tsx).
export function BookingPage({ slug }: { slug: string }) {
  return <BookingFlow slug={slug} />;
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
