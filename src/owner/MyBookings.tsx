// Rose's phone page (#mine): requests to confirm, what's coming up, and time off.
// One column, big buttons, nothing to pinch or scroll sideways.
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { BUSINESSES, type Booking, type WaitEntry } from '../data';
import { prettyPhone, waLink } from '../lib/time';
import { remoteProblem } from '../lib/remote';
import { useOwner, type OwnerData } from './useOwner';
import Insights from './Insights';
import { priceOf } from './summarise';

const BIZ = BUSINESSES[0];
const DAY = 86400000;
const TZ = 'Africa/Accra';
type Tab = 'requests' | 'upcoming' | 'off' | 'insights';

const fmt = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: TZ }).format(ms);
const time = (ms: number) => fmt(ms, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', '').toLowerCase();
const dayKey = (ms: number) => fmt(ms, { year: 'numeric', month: '2-digit', day: '2-digit' });
const dayName = (ms: number) => {
  const k = dayKey(ms);
  if (k === dayKey(Date.now())) return 'Today';
  if (k === dayKey(Date.now() + DAY)) return 'Tomorrow';
  return fmt(ms, { weekday: 'long', day: 'numeric', month: 'long' });
};
const short = (ms: number) => fmt(ms, { weekday: 'short', day: 'numeric', month: 'short' });
const first = (name: string) => name.trim().split(/\s+/)[0];
const serviceName = (id: string) => BIZ.services.find((s) => s.id === id)?.name ?? 'Nail appointment';

const Price = ({ n }: { n?: number }) => (n == null ? null : <span className="mine-price">GH₵{n.toLocaleString('en-GB')}</span>);
const Wa = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5 5 0 0 0 1.1 2.7 11.5 11.5 0 0 0 4.4 3.9c1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>
);

const confirmText = (b: Booking) =>
  `Hi ${first(b.client)}, this is Rose from Nails Voyage. Your ${serviceName(b.serviceId)} on ${short(b.start)} at ${time(b.start)} is confirmed. Booking code ${b.code}. Transport is charged separately. See you then!`;
const declineText = (b: Booking) =>
  `Hi ${first(b.client)}, this is Rose from Nails Voyage. Sorry, I can't do ${short(b.start)} at ${time(b.start)}. Would another time suit you?`;
const helloText = (b: Booking) => `Hi ${first(b.client)}, this is Rose from Nails Voyage about your booking on ${short(b.start)} at ${time(b.start)}.`;

export default function MyBookings() {
  const o = useOwner();
  useEffect(() => {
    document.title = 'My bookings · Nails Voyage';
  }, []);
  if (o.mode === 'live' && o.session === undefined) return <Shell><p className="mine-quiet">Loading…</p></Shell>;
  if (o.mode === 'live' && (!o.session || o.recovering)) return <SignIn o={o} />;
  if (!o.linked)
    return (
      <Shell o={o}>
        <p className="mine-note">This login isn’t linked to Nails Voyage yet. See the setup steps in supabase/README.md.</p>
      </Shell>
    );
  return <Board o={o} />;
}

const greeting = (ms: number) => {
  const h = new Date(ms).getUTCHours(); // Accra is on UTC
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

function Shell({ o, children, tabs, today }: { o?: OwnerData; children: ReactNode; tabs?: ReactNode; today?: ReactNode }) {
  const signedIn = o && (o.mode === 'demo' || o.session);
  return (
    <div className={`mine${tabs ? ' has-tabs' : ''}`}>
      <header className="mine-top">
        <div>
          <p className="mine-date">{fmt(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>{signedIn ? `${greeting(Date.now())}, Rose` : 'Nails Voyage'}</h1>
        </div>
        <div className="mine-top-actions">
          <a className="mine-link" href="../">Booking page</a>
          {o?.mode === 'live' && o.session ? (
            <button type="button" className="mine-link" onClick={() => o.signOut()}>Sign out</button>
          ) : null}
        </div>
      </header>
      {today}
      {remoteProblem ? <p className="mine-error" role="alert">Not connected to the database: {remoteProblem} Bookings below are samples.</p> : null}
      {o?.mode === 'demo' ? <p className="mine-demo">Demo with sample bookings. Real requests show here once the database is connected.</p> : null}
      <main className="mine-body">{children}</main>
      {tabs}
    </div>
  );
}

const TabIcon = ({ id }: { id: Tab }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {id === 'requests' ? <><path d="M4 13h4l1.5 3h5L16 13h4" /><path d="M5.5 6.5 4 13v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5l-1.5-6.5A1.5 1.5 0 0 0 17 5H7a1.5 1.5 0 0 0-1.5 1.5Z" /></>
      : id === 'upcoming' ? <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>
      : id === 'off' ? <><circle cx="12" cy="12" r="8.5" /><path d="M6 6l12 12" /></>
      : <><path d="M4 20h16" /><path d="M7 16v-5M12 16V6M17 16v-8" /></>}
  </svg>
);

const SignInIcon = ({ d, size = 18 }: { d: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);

const ICON = {
  mail: <><path d="M4 6h16v12H4z" /><path d="m4 7 8 6 8-6" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5v.01" /></>,
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  back: <path d="M15 6l-6 6 6 6" />,
};

type SignInView = 'signin' | 'forgot' | 'sent' | 'new';
const LINK_EXPIRED = 'That reset link has expired or was already used. Send yourself a new one.';

// Rose's sign-in, with the password reset: ask for a link, check your email, then set a new password.
function SignIn({ o }: { o: OwnerData }) {
  const [view, setView] = useState<SignInView>(o.recovering ? 'new' : o.resetExpired ? 'forgot' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(o.resetExpired ? LINK_EXPIRED : '');
  useEffect(() => {
    if (o.recovering) setView('new');
  }, [o.recovering]);
  const go = (v: SignInView) => {
    setView(v);
    setMsg('');
    setPassword('');
    setShow(false);
  };
  const run = async (check: string, act: () => Promise<string>, next?: SignInView) => {
    if (check) return setMsg(check);
    setBusy(true);
    const m = await act();
    setBusy(false);
    setMsg(m);
    if (!m && next) setView(next);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (view === 'signin') run(!email.trim() || !password ? 'Enter your email and password.' : '', () => o.signIn(email, password));
    if (view === 'forgot') run(/^\S+@\S+\.\S+$/.test(email.trim()) ? '' : 'Enter the email you sign in with.', () => o.sendReset(email), 'sent');
    if (view === 'new') run(password.length < 8 ? 'Use at least 8 characters.' : '', () => o.setPassword(password));
  };
  const bad = msg && msg !== LINK_EXPIRED ? ' bad' : ''; // an expired link is not the field's fault
  const described = { 'aria-invalid': !!bad, 'aria-describedby': msg ? 'signin-error' : undefined };
  const emailField = (
    <label className="signin-field">
      <span>Email</span>
      <span className={`signin-box${bad}`}>
        <SignInIcon d={ICON.mail} />
        <input type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" value={email} {...described}
          onChange={(e) => { setEmail(e.target.value); setMsg(''); }} />
      </span>
    </label>
  );
  const passwordField = (label: string, auto: string, placeholder: string) => (
    <label className="signin-field">
      <span>{label}</span>
      <span className={`signin-box${bad}`}>
        <SignInIcon d={ICON.lock} />
        <input type={show ? 'text' : 'password'} autoComplete={auto} placeholder={placeholder} value={password} {...described}
          onChange={(e) => { setPassword(e.target.value); setMsg(''); }} />
        <button type="button" className="signin-show" aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>
          {show ? 'Hide' : 'Show'}
        </button>
      </span>
    </label>
  );
  const head = {
    signin: ['Welcome back', 'Sign in to see your requests and bookings.'],
    forgot: ['Reset your password', 'Enter your email and we’ll send you a link to choose a new password.'],
    sent: ['Check your email', `If ${email.trim()} is your sign-in email, a reset link is on its way. Open it on this phone.`],
    new: ['Choose a new password', 'Use at least 8 characters. You’ll stay signed in on this phone.'],
  }[view];
  const button = { signin: ['Sign in', 'Signing in…'], forgot: ['Send reset link', 'Sending…'], new: ['Save password', 'Saving…'], sent: ['', ''] }[view];
  return (
    <div className="signin">
      <div className="signin-top">
        <a className="signin-back" href="../"><SignInIcon size={16} d={ICON.back} />Booking page</a>
      </div>
      <main className="signin-main">
        <p className="signin-brand">Nails Voyage</p>
        <form className="signin-card" onSubmit={submit} noValidate>
          {view === 'sent' ? <span className="signin-badge"><SignInIcon size={22} d={ICON.mail} /></span> : null}
          <h1>{head[0]}</h1>
          <p className="signin-sub">{head[1]}</p>
          {msg ? (
            <p className="signin-error" role="alert" id="signin-error">
              <SignInIcon d={ICON.alert} />
              <span>{msg}</span>
            </p>
          ) : null}
          {view === 'signin' || view === 'forgot' ? emailField : null}
          {view === 'signin' ? passwordField('Password', 'current-password', 'Your password') : null}
          {view === 'new' ? passwordField('New password', 'new-password', 'At least 8 characters') : null}
          {view === 'signin' ? (
            <div className="signin-row"><button type="button" className="signin-link" onClick={() => go('forgot')}>Forgot password?</button></div>
          ) : null}
          {view === 'sent' ? (
            <>
              <p className="signin-hint">No email after a few minutes? Check your spam folder, or send it again.</p>
              <button type="button" className="signin-btn" onClick={() => go('signin')}>Back to sign in</button>
              <button type="button" className="signin-link signin-again" onClick={() => go('forgot')}>Send it again</button>
            </>
          ) : (
            <button className="signin-btn" disabled={busy}>
              {busy ? button[1] : <>{button[0]} <SignInIcon d={ICON.arrow} /></>}
            </button>
          )}
          {view === 'forgot' ? <button type="button" className="signin-link signin-again" onClick={() => go('signin')}>Back to sign in</button> : null}
          {view === 'new' ? <button type="button" className="signin-link signin-again" onClick={() => o.signOut().then(() => go('signin'))}>Cancel</button> : null}
        </form>
        <p className="signin-foot">For Rose only. Clients book from the booking page.</p>
      </main>
    </div>
  );
}

function Board({ o }: { o: OwnerData }) {
  const [tab, setTab] = useState<Tab>(() => (location.hash.includes('upcoming') ? 'upcoming' : location.hash.includes('insights') ? 'insights' : 'requests'));
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);
  const requests = useMemo(() => o.bookings.filter((b) => b.status === 'pending' && b.end > now).sort((a, b) => a.start - b.start), [o.bookings, now]);
  const todays = o.bookings.filter((b) => (b.status === 'confirmed' || b.status === 'pending') && dayKey(b.start) === dayKey(now)).sort((a, b) => a.start - b.start);
  const next = todays.find((b) => b.end > now);
  const today = o.loading ? null : (
    <p className="mine-today">
      <strong>{todays.length ? `${todays.length} ${todays.length === 1 ? 'visit' : 'visits'} today` : 'Nothing booked today'}</strong>
      {next ? <span>Next {time(next.start)}, {first(next.client)}</span> : null}
      {requests.length ? <span>{requests.length} {requests.length === 1 ? 'request' : 'requests'} waiting</span> : null}
    </p>
  );
  const tabs = (
    <nav className="mine-tabs" role="tablist" aria-label="Sections">
      {([
        ['requests', 'Requests', requests.length],
        ['upcoming', 'Upcoming', 0],
        ['off', 'Time off', 0],
        ['insights', 'Insights', 0],
      ] as const).map(([id, label, n]) => (
        <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => { setTab(id); window.scrollTo(0, 0); }}>
          <span className="mine-tab-icon">
            <TabIcon id={id} />
            {n ? <span className="mine-count" aria-label={`, ${n} waiting`}>{n}</span> : null}
          </span>
          {label}
        </button>
      ))}
    </nav>
  );
  return (
    <Shell o={o} tabs={tabs} today={today}>
      {o.error ? <p className="mine-error" role="alert">{o.error}</p> : null}
      {o.loading ? <p className="mine-quiet">Loading…</p> : tab === 'requests' ? <Requests o={o} list={requests} /> : tab === 'upcoming' ? <Upcoming o={o} now={now} /> : tab === 'off' ? <TimeOff o={o} /> : <Insights bookings={o.bookings} now={now} />}
    </Shell>
  );
}

/* --------------------------------- Requests -------------------------------- */

function Requests({ o, list }: { o: OwnerData; list: Booking[] }) {
  // After Confirm or Decline the card stays for a moment with the next step and an Undo.
  const [done, setDone] = useState<Record<string, 'confirmed' | 'cancelled'>>({});
  const kept = o.bookings.filter((b) => done[b.id] && !list.includes(b));
  const shown = [...list, ...kept].sort((a, b) => a.start - b.start);
  const act = async (b: Booking, st: 'confirmed' | 'cancelled') => {
    setDone((d) => ({ ...d, [b.id]: st }));
    try {
      await o.setStatus(b.id, st);
    } catch {
      setDone((d) => {
        const n = { ...d };
        delete n[b.id];
        return n;
      });
    }
  };
  const undo = async (b: Booking) => {
    await o.setStatus(b.id, 'pending');
    setDone((d) => {
      const n = { ...d };
      delete n[b.id];
      return n;
    });
  };
  return (
    <>
      {shown.length ? (
        <ul className="mine-list">
          {shown.map((b) => {
            const d = done[b.id];
            return (
              <li key={b.id} className={`mine-card ${d ? 'is-done' : ''}`}>
                <Card b={b} status={false} />
                {d ? (
                  <div className="mine-after" role="status">
                    <p>{d === 'confirmed' ? 'Confirmed.' : 'Declined.'} Let {first(b.client)} know:</p>
                    <div className="mine-actions">
                      {b.phone ? (
                        <a className="mine-btn primary" href={waLink(b.phone, d === 'confirmed' ? confirmText(b) : declineText(b))} target="_blank" rel="noreferrer">
                          <Wa /> Send on WhatsApp
                        </a>
                      ) : null}
                      <button type="button" className="mine-btn" onClick={() => undo(b)}>Undo</button>
                    </div>
                  </div>
                ) : (
                  <div className="mine-actions">
                    <button type="button" className="mine-btn primary" onClick={() => act(b, 'confirmed')}>Confirm</button>
                    <button type="button" className="mine-btn" onClick={() => act(b, 'cancelled')}>Decline</button>
                    {b.phone ? (
                      <a className="mine-btn icon" href={waLink(b.phone, helloText(b))} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${b.client}`}>
                        <Wa />
                      </a>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mine-empty">No requests waiting. New ones appear here as soon as a client sends them.</p>
      )}
      <Waitlist o={o} />
    </>
  );
}

function Waitlist({ o }: { o: OwnerData }) {
  const list = o.waitlist.filter((w) => w.day + DAY > Date.now()).sort((a, b) => a.day - b.day);
  if (!list.length) return null;
  return (
    <section className="mine-section" aria-labelledby="wait-h">
      <h2 id="wait-h">Waiting for a space</h2>
      <ul className="mine-list">
        {list.map((w: WaitEntry) => (
          <li key={w.id} className="mine-card slim">
            <div className="mine-card-main">
              <p className="mine-time"><strong>{fmt(w.day, { weekday: 'short', day: 'numeric' })}</strong><span>Any time</span></p>
              <div className="mine-info">
                <h3>{w.client}</h3>
                <p className="mine-what">{serviceName(w.serviceId)}</p>
              </div>
            </div>
            <div className="mine-actions">
              <a className="mine-btn" href={waLink(w.phone, `Hi ${first(w.client)}, this is Rose from Nails Voyage. A space has opened on ${fmt(w.day, { weekday: 'long', day: 'numeric', month: 'long' })}. Would you like it?`)} target="_blank" rel="noreferrer">
                <Wa /> Offer a time
              </a>
              <button type="button" className="mine-btn" onClick={() => o.removeWait(w.id)}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* --------------------------------- Upcoming -------------------------------- */

function Upcoming({ o, now }: { o: OwnerData; now: number }) {
  // Past visits from the last week that still need an outcome, then everything ahead by day.
  const toMark = o.bookings.filter((b) => b.status === 'confirmed' && b.end <= now && b.end > now - 7 * DAY).sort((a, b) => b.start - a.start);
  const ahead = o.bookings.filter((b) => (b.status === 'confirmed' || b.status === 'pending') && b.end > now).sort((a, b) => a.start - b.start);
  const next = ahead[0];
  const days: [string, Booking[]][] = [];
  for (const b of ahead) {
    const name = dayName(b.start);
    const last = days[days.length - 1];
    if (last && last[0] === name) last[1].push(b);
    else days.push([name, [b]]);
  }
  return (
    <>
      {toMark.length ? (
        <section className="mine-section" aria-labelledby="mark-h">
          <h2 id="mark-h">How did these go?</h2>
          <ul className="mine-list">
            {toMark.map((b) => (
              <li key={b.id} className="mine-card">
                <Card b={b} status={false} />
                <div className="mine-actions">
                  <button type="button" className="mine-btn primary" onClick={() => o.setStatus(b.id, 'done')}>Done</button>
                  <button type="button" className="mine-btn" onClick={() => o.setStatus(b.id, 'noshow')}>No-show</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {next ? <NextUp b={next} /> : null}
      {days.length ? (
        days.map(([name, list]) => (
          <section key={name} className="mine-section" aria-label={name}>
            <h2 className="mine-day">
              {name}
              <span className="mine-day-count">
                {list.length} {list.length === 1 ? 'visit' : 'visits'} · GH₵{list.reduce((n, b) => n + (priceOf(b) ?? 0), 0).toLocaleString('en-GB')}
              </span>
            </h2>
            <ul className="mine-agenda">
              {list.map((b) => (
                <li key={b.id}>
                  <Row b={b} />
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p className="mine-empty">Nothing booked ahead yet.</p>
      )}
    </>
  );
}

// The one visit to think about now: bigger, with its actions ready.
function NextUp({ b }: { b: Booking }) {
  return (
    <section className="mine-next" aria-labelledby="next-h">
      <p className="mine-next-label" id="next-h">Next up · {dayName(b.start)}</p>
      <div className="mine-next-main">
        <p className="mine-next-time">{time(b.start)}<span> – {time(b.end)}</span></p>
        <Price n={priceOf(b)} />
      </div>
      <p className="mine-next-who">{b.client}</p>
      <p className="mine-what">{serviceName(b.serviceId)}{b.extras ? <span className="mine-extras"> · {b.extras}</span> : null}</p>
      {b.status === 'pending' ? <p><span className="mine-status wait">Not confirmed</span></p> : null}
      {b.phone ? (
        <div className="mine-actions">
          <a className="mine-btn primary" href={waLink(b.phone, helloText(b))} target="_blank" rel="noreferrer"><Wa /> WhatsApp</a>
          <a className="mine-btn" href={`tel:+${b.phone.replace(/\D/g, '')}`}>Call</a>
        </div>
      ) : null}
    </section>
  );
}

// One line per visit: time, who and what, price. Tap it for the phone, code, note and contact buttons.
function Row({ b }: { b: Booking }) {
  return (
    <details className="mine-row-item">
      <summary>
        <span className="mine-row-time">{time(b.start)}<small>{dur(b)}</small></span>
        <span className="mine-row-info">
          <strong>{b.client}</strong>
          <span>{serviceName(b.serviceId)}</span>
          {b.status === 'pending' ? <span className="mine-status wait">Not confirmed</span> : null}
        </span>
        <span className="mine-row-price">{priceOf(b) == null ? '' : `GH₵${priceOf(b)!.toLocaleString('en-GB')}`}</span>
      </summary>
      <div className="mine-row-more">
        <dl>
          {b.extras ? (<><dt>Extras</dt><dd>{b.extras}</dd></>) : null}
          {b.phone ? (<><dt>Phone</dt><dd>{prettyPhone(b.phone)}</dd></>) : null}
          <dt>Code</dt>
          <dd>{b.code}</dd>
          {b.note ? (<><dt>Note</dt><dd>{b.note}</dd></>) : null}
        </dl>
        {b.phone ? (
          <div className="mine-actions">
            <a className="mine-btn" href={waLink(b.phone, helloText(b))} target="_blank" rel="noreferrer"><Wa /> WhatsApp</a>
            <a className="mine-btn" href={`tel:+${b.phone.replace(/\D/g, '')}`}>Call</a>
          </div>
        ) : null}
      </div>
    </details>
  );
}

const STATUS: Record<Booking['status'], [string, string]> = {
  pending: ['Not confirmed', 'wait'],
  confirmed: ['Confirmed', 'ok'],
  done: ['Done', 'ok'],
  noshow: ['No-show', 'bad'],
  cancelled: ['Declined', 'bad'],
};
const dur = (b: Booking) => {
  const m = Math.round((b.end - b.start) / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
};

function Card({ b, withTime, status = true }: { b: Booking; showDay?: boolean; withTime?: boolean; status?: boolean }) {
  const [label, tone] = STATUS[b.status];
  const near = dayKey(b.start) === dayKey(Date.now()) ? 'Today' : dayKey(b.start) === dayKey(Date.now() + DAY) ? 'Tomorrow' : fmt(b.start, { weekday: 'short', day: 'numeric' });
  return (
    <>
      <div className="mine-card-main">
        <p className="mine-time">
          {withTime ? <><strong>{time(b.start)}</strong><span>{dur(b)}</span></> : <><strong>{near}</strong><span>{time(b.start)}</span></>}
        </p>
        <div className="mine-info">
          <h3>{b.client}</h3>
          <p className="mine-what">{serviceName(b.serviceId)}</p>
          {b.extras ? <p className="mine-extras">{b.extras}</p> : null}
        </div>
        <div className="mine-side">
          <Price n={priceOf(b)} />
          {status ? <span className={`mine-status ${tone}`}>{label}</span> : null}
        </div>
      </div>
      <details className="mine-more">
        <summary>Details</summary>
        <dl>
          {b.phone ? (<><dt>Phone</dt><dd><a href={`tel:+${b.phone.replace(/\D/g, '')}`}>{prettyPhone(b.phone)}</a></dd></>) : null}
          <dt>Code</dt>
          <dd>{b.code}</dd>
          {b.note ? (<><dt>Note</dt><dd>{b.note}</dd></>) : null}
          <dt>Requested</dt>
          <dd>{b.createdAt ? `${short(b.createdAt)}, ${time(b.createdAt)}` : '—'}</dd>
        </dl>
      </details>
    </>
  );
}

/* --------------------------------- Time off -------------------------------- */

const HOURS = Array.from({ length: 29 }, (_, i) => 7 * 60 + i * 30); // 7:00am → 9:00pm
const hm = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}${m < 720 ? 'am' : 'pm'}`;

function TimeOff({ o }: { o: OwnerData }) {
  const todayKey = new Date().toISOString().slice(0, 10);
  const [day, setDay] = useState(todayKey);
  const [whole, setWhole] = useState(true);
  const [from, setFrom] = useState(9 * 60);
  const [to, setTo] = useState(13 * 60);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const list = [...o.blocks].filter((b) => b.end > Date.now()).sort((a, b) => a.start - b.start);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const base = Date.parse(`${day}T00:00:00Z`); // Accra is on UTC all year
    if (Number.isNaN(base)) return setMsg('Pick a day.');
    if (!whole && to <= from) return setMsg('The end time must be after the start time.');
    const start = whole ? base : base + from * 60000;
    const end = whole ? base + DAY : base + to * 60000;
    if (end <= Date.now()) return setMsg('That time has already passed.');
    const clash = o.bookings.filter((b) => (b.status === 'confirmed' || b.status === 'pending') && b.start < end && b.end > start);
    setBusy(true);
    try {
      await o.addBlock({ start, end, reason: reason.trim() || undefined });
      setReason('');
      setMsg(clash.length ? `Added. You already have ${clash.length} ${clash.length === 1 ? 'booking' : 'bookings'} in that time: check Upcoming.` : 'Added. Clients can’t book that time.');
    } catch {
      setMsg('That didn’t save. Try again.');
    }
    setBusy(false);
  };
  return (
    <>
      <form className="mine-form" onSubmit={submit} noValidate>
        <h2>Block time off</h2>
        <label>
          Day
          <input type="date" min={todayKey} value={day} onChange={(e) => setDay(e.target.value)} />
        </label>
        <label className="mine-check">
          <input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> The whole day
        </label>
        {!whole ? (
          <div className="mine-row">
            <label>
              From
              <select value={from} onChange={(e) => setFrom(Number(e.target.value))}>
                {HOURS.map((m) => <option key={m} value={m}>{hm(m)}</option>)}
              </select>
            </label>
            <label>
              To
              <select value={to} onChange={(e) => setTo(Number(e.target.value))}>
                {HOURS.map((m) => <option key={m} value={m}>{hm(m)}</option>)}
              </select>
            </label>
          </div>
        ) : null}
        <label>
          Note (only you see this)
          <input value={reason} maxLength={80} placeholder="e.g. Wedding" onChange={(e) => setReason(e.target.value)} />
        </label>
        {msg ? <p className="mine-note" role="status">{msg}</p> : null}
        <button className="mine-btn primary" disabled={busy}>{busy ? 'Saving…' : 'Block this time'}</button>
      </form>
      <section className="mine-section" aria-labelledby="off-h">
        <h2 id="off-h">Coming up</h2>
        {list.length ? (
          <ul className="mine-list">
            {list.map((b) => {
              const wholeDay = b.end - b.start === DAY && b.start % DAY === 0;
              return (
                <li key={b.id} className="mine-card slim row">
                  <div className="mine-card-main">
                    <p className="mine-time"><strong>{fmt(b.start, { weekday: 'short', day: 'numeric' })}</strong><span>{fmt(b.start, { month: 'short' })}</span></p>
                    <div className="mine-info">
                      <h3>{wholeDay ? 'Whole day' : `${time(b.start)} – ${time(b.end)}`}</h3>
                      {b.reason ? <p className="mine-what">{b.reason}</p> : null}
                    </div>
                  </div>
                  <button type="button" className="mine-btn" onClick={() => o.removeBlock(b.id)}>Remove</button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mine-empty">No time off planned.</p>
        )}
      </section>
    </>
  );
}
