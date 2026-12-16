// Rose's admin page (/admin): requests to confirm, what's coming up, and time off.
// One column, big buttons, nothing to pinch or scroll sideways.
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BUSINESSES, type Booking, type WaitEntry } from '../data';
import { prettyPhone, waLink } from '../lib/time';
import { remoteProblem, remoteWarning } from '../lib/remote';
import { useOwner, type OwnerData } from './useOwner';
import Insights from './Insights';
import { priceOf, searchClients, type ClientHit } from './summarise';
import { formatPhone } from '../lib/phone';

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
    document.title = 'Nails Voyage admin';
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

function Shell({ o, children, tabs, top }: { o?: OwnerData; children: ReactNode; tabs?: ReactNode; top?: ReactNode }) {
  const signedIn = o && (o.mode === 'demo' || o.session);
  return (
    <div className={`mine${tabs ? ' has-tabs' : ''}`}>
      <header className="mine-top">
        <div className="mine-top-text">
          <p className="mine-date">
            {/* short date while offline, so the warning stays on this line */}
            {fmt(Date.now(), o?.live === 'offline' ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'long', day: 'numeric', month: 'long' })}
            {o && signedIn && o.live !== 'demo' ? <Synced o={o} /> : null}
          </p>
          <h1>{signedIn ? <>{greeting(Date.now())}, <em>Rose</em></> : 'Nails Voyage'}</h1>
        </div>
        {o && signedIn ? <Profile o={o} /> : null}
      </header>
      {top}
      {remoteProblem ? <p className="mine-error" role="alert">Not connected to the database: {remoteProblem} Bookings below are samples.</p> : null}
      {remoteWarning ? <p className="mine-error" role="alert">{remoteWarning}</p> : null}
      {o?.mode === 'demo' ? <p className="mine-demo">Demo with sample bookings. Real requests show here once the database is connected.</p> : null}
      <main className="mine-body">{children}</main>
      {tabs}
    </div>
  );
}

const useNow = (every = 60000) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
};

const ago = (ms: number, now: number) => {
  const m = Math.max(0, Math.round((now - ms) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ${h === 1 ? 'hour' : 'hours'} ago`;
  const d = Math.round(h / 24);
  return `${d} ${d === 1 ? 'day' : 'days'} ago`;
};

// How fresh the lists are, as quiet text after the date. Colour only when something is wrong.
function Synced({ o }: { o: OwnerData }) {
  const now = useNow();
  const at = o.syncedAt ? time(o.syncedAt) : '';
  const [text, tone] =
    o.live === 'offline' ? [at ? `Offline since ${at}` : 'Offline', 'off']
    : !o.syncedAt ? ['updating…', '']
    : o.live === 'connecting' ? [`updated ${at} · reconnecting…`, '']
    : [now - o.syncedAt < 60000 ? 'updated just now' : `updated ${at}`, ''];
  return (
    <span className={`mine-synced ${tone}`} role="status">
      {tone ? <OffIcon /> : <span className="mine-dot" aria-hidden="true">·</span>}
      {text}
    </span>
  );
}

const OffIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 3l18 18" /><path d="M8.5 8.5A5 5 0 0 0 6 18h11" /><path d="M10 6.2A6 6 0 0 1 17.6 11 4 4 0 0 1 20 17.3" />
  </svg>
);

const MenuIcon = ({ d }: { d: ReactNode }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);
const MENU_ICON = {
  open: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  done: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  out: <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  x: <path d="m7 7 10 10M17 7 7 17" />,
};

const bookingLink = () => new URL('../', location.href).href;
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = text;
    t.style.cssText = 'position:fixed;opacity:0';
    document.body.append(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}

// Rose's round initial, opening her menu: the booking page, its link, and Sign out apart at the end.
function Profile({ o }: { o: OwnerData }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<'' | 'ok' | 'no'>('');
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = (focus = true) => {
    setOpen(false);
    setCopied('');
    if (focus) button.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close();
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
      const i = items.indexOf(document.activeElement as HTMLElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [open]);
  const signedIn = o.mode === 'live' && o.session;
  return (
    <div className="mine-profile">
      <button ref={button} type="button" className="mine-avatar" aria-haspopup="menu" aria-expanded={open} aria-label="Rose’s menu" onClick={() => (open ? close() : setOpen(true))}>
        R
      </button>
      {open ? (
        <>
          <div className="mine-scrim" onClick={() => close(false)} />
          <div ref={menu} className="mine-menu" role="menu" aria-label="Rose’s menu">
            <div className="mine-menu-who">
              <span className="mine-avatar" aria-hidden="true">R</span>
              <div>
                <strong>Rose</strong>
                <span>{signedIn ? o.session!.user.email || 'Signed in' : 'Nails Voyage · demo'}</span>
              </div>
            </div>
            <a role="menuitem" className="mine-menu-item" href="../"><MenuIcon d={MENU_ICON.open} />View booking page</a>
            <button role="menuitem" type="button" className="mine-menu-item" onClick={async () => setCopied((await copyText(bookingLink())) ? 'ok' : 'no')}>
              <MenuIcon d={copied === 'ok' ? MENU_ICON.done : MENU_ICON.link} />
              {copied === 'ok' ? 'Link copied' : 'Copy booking link'}
            </button>
            {copied ? (
              <p className="mine-menu-hint" role="status">
                {copied === 'ok' ? 'Paste it in WhatsApp or your bio.' : `Couldn’t copy. The link is ${bookingLink()}`}
              </p>
            ) : null}
            {signedIn ? (
              <>
                <div className="mine-menu-sep" />
                <button role="menuitem" type="button" className="mine-menu-item out" onClick={() => { close(false); o.signOut(); }}>
                  <MenuIcon d={MENU_ICON.out} />Sign out
                </button>
              </>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Search({ q, setQ }: { q: string; setQ: (q: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // "/" jumps to search from anywhere but a field.
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA|SELECT/.test(t.tagName)) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  return (
    <div className="mine-search" role="search">
      <MenuIcon d={MENU_ICON.search} />
      <input ref={input} type="search" enterKeyHint="search" aria-label="Search clients by name or phone" placeholder="Search clients by name or phone" value={q}
        onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQ('')} />
      {q ? (
        <button type="button" className="mine-search-clear" aria-label="Clear search" onClick={() => { setQ(''); input.current?.focus(); }}>
          <MenuIcon d={MENU_ICON.x} />
        </button>
      ) : <kbd className="mine-kbd" aria-hidden="true">/</kbd>}
    </div>
  );
}

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
const when = (ms: number) => `${dayKey(ms) === dayKey(Date.now()) ? 'today' : dayKey(ms) === dayKey(Date.now() + DAY) ? 'tomorrow' : fmt(ms, { weekday: 'short', day: 'numeric', month: 'short' })}, ${time(ms)}`;

function Mark({ text, q }: { text: string; q: string }) {
  const i = q ? text.toLowerCase().indexOf(q.trim().toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  const n = q.trim().length;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + n)}</mark>{text.slice(i + n)}</>;
}

function ClientResults({ hits, q }: { hits: ClientHit[]; q: string }) {
  if (!hits.length)
    return <p className="mine-empty" role="status">No clients match “{q.trim()}”. Check the spelling, or search by phone number.</p>;
  return (
    <section className="mine-results" aria-labelledby="results-h">
      <h2 id="results-h" role="status">{hits.length} {hits.length === 1 ? 'client' : 'clients'}</h2>
      <ul className="mine-list">
        {hits.map((h) => {
          const status = h.next
            ? `${h.next.status === 'pending' ? 'Request' : 'Booked'} ${when(h.next.start)}`
            : h.waiting ? `Waiting for a space ${fmt(h.waiting.day, { weekday: 'short', day: 'numeric' })}`
            : h.last ? `Last visit ${short(h.last.start)}` : '';
          return (
            <li key={h.key} className="mine-client">
              <span className="mine-avatar quiet" aria-hidden="true">{initials(h.client)}</span>
              <div className="mine-client-info">
                <h3><Mark text={h.client} q={q} /></h3>
                <p>{h.phone ? <a href={`tel:+${h.phone.replace(/\D/g, '')}`}>{formatPhone(h.phone)}</a> : 'No phone'}{h.visits ? ` · ${h.visits} ${h.visits === 1 ? 'visit' : 'visits'}` : ''}</p>
                {status ? <p>{status}</p> : null}
              </div>
              {h.phone ? (
                <a className="mine-btn icon" href={waLink(h.phone, `Hi ${first(h.client)}, this is Rose from Nails Voyage.`)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${h.client}`}>
                  <Wa />
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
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
          {remoteWarning ? (
            <p className="signin-error" role="alert"><SignInIcon d={ICON.alert} /><span>{remoteWarning}</span></p>
          ) : null}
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
  const [tab, setTabState] = useState<Tab>(() => (location.hash.includes('upcoming') ? 'upcoming' : location.hash.includes('insights') ? 'insights' : 'requests'));
  const [q, setQ] = useState('');
  const now = useNow();
  const requests = useMemo(() => o.bookings.filter((b) => b.status === 'pending' && b.end > now).sort((a, b) => a.start - b.start), [o.bookings, now]);
  const fresh = o.newIds.filter((id) => requests.some((b) => b.id === id));
  const setTab = (t: Tab) => {
    if (t === 'requests' || tab === 'requests') o.seenRequests(); // she has looked at the list
    setTabState(t);
    setQ('');
    window.scrollTo(0, 0);
  };
  const hits = useMemo(() => searchClients(o.bookings, o.waitlist, q, now), [o.bookings, o.waitlist, q, now]);
  const off = o.live === 'offline';
  const todays = o.bookings.filter((b) => (b.status === 'confirmed' || b.status === 'pending') && dayKey(b.start) === dayKey(now));
  const next = o.bookings.filter((b) => (b.status === 'confirmed' || b.status === 'pending') && b.start > now).sort((a, b) => a.start - b.start)[0];
  const oldest = requests.reduce((m, b) => Math.min(m, b.createdAt || m), Infinity);
  const top = (
    <>
      <Search q={q} setQ={setQ} />
      {!q && !o.loading ? (
        <button type="button" className={`mine-banner${requests.length ? ' has-wait' : ''}`} onClick={() => setTab(requests.length ? 'requests' : 'upcoming')}>
          <span className="mine-banner-icon" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
          </span>
          <span className="mine-banner-text">
            <small>{next && dayKey(next.start) === dayKey(now) ? `Today · next at ${time(next.start)}` : 'Today'}</small>
            <strong>
              {requests.length ? `${requests.length} ${requests.length === 1 ? 'request' : 'requests'} waiting for you`
                : todays.length ? 'Your schedule is looking great!'
                : 'A quiet day so far'}
              {fresh.length ? <span className="mine-new">{fresh.length} new</span> : null}
            </strong>
            <span>
              {requests.length ? `Oldest sent ${ago(oldest, now)}. ${todays.length ? `You have ${todays.length} ${todays.length === 1 ? 'appointment' : 'appointments'} today.` : 'Nothing booked today yet.'}`
                : todays.length ? `You have ${todays.length} ${todays.length === 1 ? 'appointment' : 'appointments'} today.`
                : next ? `Nothing booked today. Next visit ${when(next.start)}.` : 'Nothing booked yet. New requests show here.'}
            </span>
          </span>
        </button>
      ) : null}
      {off ? <p className="mine-offline" role="status">No connection. You can read your bookings, but changes are off until you’re back online.</p> : null}
    </>
  );
  const tabs = (
    <nav className="mine-tabs" role="tablist" aria-label="Sections">
      {([
        ['requests', 'Requests', requests.length],
        ['upcoming', 'Upcoming', 0],
        ['off', 'Time off', 0],
        ['insights', 'Insights', 0],
      ] as const).map(([id, label, n]) => (
        <button key={id} role="tab" type="button" aria-selected={!q && tab === id} onClick={() => setTab(id)}>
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
    <Shell o={o} tabs={tabs} top={top}>
      {o.error ? <p className="mine-error" role="alert">{o.error}</p> : null}
      {q ? <ClientResults hits={hits} q={q} />
        : o.loading ? <p className="mine-quiet">Loading…</p>
        : tab === 'requests' ? <Requests o={o} list={requests} fresh={fresh} off={off} />
        : tab === 'upcoming' ? <Upcoming o={o} now={now} off={off} />
        : tab === 'off' ? <TimeOff o={o} off={off} />
        : <Insights bookings={o.bookings} now={now} />}
    </Shell>
  );
}

/* --------------------------------- Requests -------------------------------- */

function Requests({ o, list, fresh, off }: { o: OwnerData; list: Booking[]; fresh: string[]; off: boolean }) {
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
  const now = Date.now();
  const next = o.bookings.filter((b) => b.status === 'confirmed' && b.end > now).sort((a, b) => a.start - b.start)[0];
  return (
    <>
      {next ? <NextUp b={next} /> : null}
      {next && shown.length ? <h2 className="mine-list-head">Waiting for you</h2> : null}
      {shown.length ? (
        <ul className="mine-list">
          {shown.map((b) => {
            const d = done[b.id];
            return (
              <li key={b.id} className={d ? 'mine-card is-done' : 'mine-req'}>
                {d ? (
                  <>
                    <Card b={b} status={false} />
                    <div className="mine-after" role="status">
                      <p>{d === 'confirmed' ? 'Confirmed.' : 'Declined.'} Let {first(b.client)} know:</p>
                      <div className="mine-actions">
                        {b.phone ? (
                          <a className="mine-btn primary" href={waLink(b.phone, d === 'confirmed' ? confirmText(b) : declineText(b))} target="_blank" rel="noreferrer">
                            <Wa /> Send on WhatsApp
                          </a>
                        ) : null}
                        <button type="button" className="mine-btn" disabled={off} onClick={() => undo(b)}>Undo</button>
                      </div>
                    </div>
                  </>
                ) : (
                  <ReqRow b={b} fresh={fresh.includes(b.id)} off={off} onAct={(st) => act(b, st)} />
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mine-empty">No requests waiting. New ones appear here as soon as a client sends them.</p>
      )}
      <Waitlist o={o} off={off} />
    </>
  );
}

// One request on one line: who, when and what, then a cross and a tick. Tap the line for phone, code and note.
function ReqRow({ b, fresh, off, onAct }: { b: Booking; fresh: boolean; off: boolean; onAct: (st: 'confirmed' | 'cancelled') => void }) {
  return (
    <>
      <details className="mine-req-item">
        <summary>
          <span className="mine-avatar quiet" aria-hidden="true">{initials(b.client)}</span>
          <span className="mine-req-info">
            <strong>{b.client}{fresh ? <span className="mine-new">New</span> : null}</strong>
            <span>{when(b.start).replace(/^./, (c) => c.toUpperCase())} · {serviceName(b.serviceId)}</span>
          </span>
          <span className="mine-row-price">{priceOf(b) == null ? '' : `GH₵${priceOf(b)!.toLocaleString('en-GB')}`}</span>
        </summary>
        <div className="mine-req-more">
          <dl>
            {b.extras ? (<><dt>Extras</dt><dd>{b.extras}</dd></>) : null}
            <dt>Takes</dt>
            <dd>{dur(b)}</dd>
            {b.phone ? (<><dt>Phone</dt><dd><a href={`tel:+${b.phone.replace(/\D/g, '')}`}>{prettyPhone(b.phone)}</a></dd></>) : null}
            <dt>Code</dt>
            <dd>{b.code}</dd>
            {b.note ? (<><dt>Note</dt><dd>{b.note}</dd></>) : null}
            <dt>Requested</dt>
            <dd>{b.createdAt ? `${short(b.createdAt)}, ${time(b.createdAt)}` : '—'}</dd>
          </dl>
          {b.phone ? (
            <div className="mine-actions">
              <a className="mine-btn" href={waLink(b.phone, helloText(b))} target="_blank" rel="noreferrer"><Wa /> WhatsApp {first(b.client)}</a>
            </div>
          ) : null}
        </div>
      </details>
      <div className="mine-req-acts">
        <button type="button" className="mine-round" disabled={off} onClick={() => onAct('cancelled')} aria-label={`Decline ${b.client}`} title="Decline">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <button type="button" className="mine-round ok" disabled={off} onClick={() => onAct('confirmed')} aria-label={`Confirm ${b.client}`} title="Confirm">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
        </button>
      </div>
    </>
  );
}

function Waitlist({ o, off }: { o: OwnerData; off: boolean }) {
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
              <button type="button" className="mine-btn" disabled={off} onClick={() => o.removeWait(w.id)}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* --------------------------------- Upcoming -------------------------------- */

function Upcoming({ o, now, off }: { o: OwnerData; now: number; off: boolean }) {
  // Past visits from the last week that still need an outcome, then everything ahead by day.
  const toMark = o.bookings.filter((b) => b.status === 'confirmed' && b.end <= now && b.end > now - 7 * DAY).sort((a, b) => b.start - a.start);
  const ahead = o.bookings.filter((b) => (b.status === 'confirmed' || b.status === 'pending') && b.end > now).sort((a, b) => a.start - b.start);
  const next = ahead[0];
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
                  <button type="button" className="mine-btn primary" disabled={off} onClick={() => o.setStatus(b.id, 'done')}>Done</button>
                  <button type="button" className="mine-btn" disabled={off} onClick={() => o.setStatus(b.id, 'noshow')}>No-show</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {next ? <NextUp b={next} /> : null}
      <Week o={o} now={now} ahead={ahead} />
    </>
  );
}

/* A week strip and one day's timeline: visits, time off and the free gaps inside her opening hours. */
const dayStart = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }; // Accra is UTC all year
const mins = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`);
type Slot = { kind: 'visit'; b: Booking } | { kind: 'off'; start: number; end: number; reason?: string } | { kind: 'free'; start: number; end: number };

function Week({ o, now, ahead }: { o: OwnerData; now: number; ahead: Booking[] }) {
  const today = dayStart(now);
  const week = Array.from({ length: 7 }, (_, i) => today + i * DAY);
  const [pick, setPick] = useState(() => week.find((d) => ahead.some((b) => dayStart(b.start) === d)) ?? today);
  const day = week.includes(pick) ? pick : today;
  const hrs = BIZ.hours[new Date(day).getUTCDay()];
  const visits = ahead.filter((b) => dayStart(b.start) === day);
  const offs = o.blocks.filter((x) => x.end > day && x.start < day + DAY);
  const slots: Slot[] = [...visits.map((b) => ({ kind: 'visit' as const, b })), ...offs.map((x) => ({ kind: 'off' as const, start: Math.max(x.start, day), end: Math.min(x.end, day + DAY), reason: x.reason }))]
    .sort((x, y) => (x.kind === 'visit' ? x.b.start : x.start) - (y.kind === 'visit' ? y.b.start : y.start));
  // Free gaps of 30 minutes or more inside opening hours, from now on.
  const line: Slot[] = [];
  if (hrs) {
    let t = Math.max(day + hrs[0] * 60000, day === today ? Math.ceil(now / 900000) * 900000 : 0);
    const close = day + hrs[1] * 60000;
    for (const x of slots) {
      const st = x.kind === 'visit' ? x.b.start : x.start;
      const en = x.kind === 'visit' ? x.b.end : x.end;
      if (st - t >= 30 * 60000 && t < close) line.push({ kind: 'free', start: t, end: Math.min(st, close) });
      line.push(x);
      t = Math.max(t, en);
    }
    if (close - t >= 30 * 60000) line.push({ kind: 'free', start: t, end: close });
  } else line.push(...slots);
  const total = visits.reduce((n, b) => n + (priceOf(b) ?? 0), 0);
  return (
    <section className="mine-section" aria-label="This week">
      <div className="mine-week" role="tablist" aria-label="Pick a day">
        {week.map((d) => {
          const n = ahead.filter((b) => dayStart(b.start) === d).length;
          const shut = !BIZ.hours[new Date(d).getUTCDay()];
          return (
            <button key={d} type="button" role="tab" aria-selected={d === day} className={shut ? 'shut' : ''} onClick={() => setPick(d)}
              aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}${n ? `, ${n} ${n === 1 ? 'visit' : 'visits'}` : shut ? ', closed' : ''}`}>
              <small>{fmt(d, { weekday: 'short' })}</small>
              <strong>{fmt(d, { day: 'numeric' })}</strong>
              <i className={n ? 'on' : ''} />
            </button>
          );
        })}
      </div>
      <h2 className="mine-day">
        {dayName(day)}
        <span className="mine-day-count">
          {hrs ? (visits.length ? `${visits.length} ${visits.length === 1 ? 'visit' : 'visits'} · GH₵${total.toLocaleString('en-GB')}` : `Open ${time(day + hrs[0] * 60000)} – ${time(day + hrs[1] * 60000)}`) : 'Closed'}
        </span>
      </h2>
      {line.length ? (
        <ol className="mine-line">
          {line.map((x) => (
            <li key={x.kind === 'visit' ? x.b.id : `${x.kind}${x.start}`} className={`mine-slot ${x.kind}${x.kind === 'visit' && x.b.status === 'pending' ? ' pending' : ''}`}>
              <span className="mine-slot-time">{time(x.kind === 'visit' ? x.b.start : x.start)}</span>
              {x.kind === 'visit' ? (
                <div className="mine-slot-box"><Row b={x.b} /></div>
              ) : x.kind === 'off' ? (
                <div className="mine-slot-box">{x.reason || 'Time off'} · until {time(x.end)}</div>
              ) : (
                <div className="mine-slot-box">Free · {mins(Math.round((x.end - x.start) / 60000))}</div>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mine-empty">{hrs ? 'Nothing booked. The whole day is free.' : 'Closed on this day.'}</p>
      )}
    </section>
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

// Six weeks from this Monday. Tap days to pick or unpick them; closed days and past days can't be picked.
function DayPicker({ today, days, setDays }: { today: number; days: number[]; setDays: (d: number[]) => void }) {
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY;
  const cells = Array.from({ length: 42 }, (_, i) => monday + i * DAY);
  const toggle = (d: number) => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d]);
  const picked = [...days].sort((a, b) => a - b);
  return (
    <div className="mine-pick">
      <div className="mine-pick-head">
        <span>Days</span>
        {picked.length ? <button type="button" className="mine-btn quiet" onClick={() => setDays([])}>Clear</button> : null}
      </div>
      <div className="mine-cal" role="group" aria-label="Pick the days to block">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => <span key={i} className="mine-cal-wd" aria-hidden="true">{w}</span>)}
        {cells.map((d, i) => {
          const shut = !BIZ.hours[new Date(d).getUTCDay()];
          const past = d < today;
          const on = days.includes(d);
          const date = new Date(d).getUTCDate();
          return (
            <button key={d} type="button" aria-pressed={on} disabled={past || shut} onClick={() => toggle(d)}
              className={`${on ? 'on' : ''} ${d === today ? 'today' : ''}`}
              aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}${shut ? ', closed' : ''}`}>
              {date === 1 || i === 0 ? <small>{fmt(d, { month: 'short' })}</small> : null}
              {date}
            </button>
          );
        })}
      </div>
      <p className="mine-pick-sum" aria-live="polite">
        {picked.length ? `${picked.length} ${picked.length === 1 ? 'day' : 'days'}: ${picked.map((d) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })).join(', ')}` : 'Tap the days you’re off. Pick as many as you like.'}
      </p>
    </div>
  );
}

function TimeOff({ o, off }: { o: OwnerData; off: boolean }) {
  const today = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`); // Accra is on UTC all year
  const [days, setDays] = useState<number[]>([]);
  const [whole, setWhole] = useState(true);
  const [from, setFrom] = useState(9 * 60);
  const [to, setTo] = useState(13 * 60);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const list = [...o.blocks].filter((b) => b.end > Date.now()).sort((a, b) => a.start - b.start);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!days.length) return setMsg('Pick at least one day.');
    if (!whole && to <= from) return setMsg('The end time must be after the start time.');
    const spans = [...days].sort((a, b) => a - b).map((base) => ({ start: whole ? base : base + from * 60000, end: whole ? base + DAY : base + to * 60000 })).filter((x) => x.end > Date.now());
    if (!spans.length) return setMsg('That time has already passed.');
    const clash = o.bookings.filter((b) => (b.status === 'confirmed' || b.status === 'pending') && spans.some((x) => b.start < x.end && b.end > x.start));
    setBusy(true);
    try {
      for (const x of spans) await o.addBlock({ ...x, reason: reason.trim() || undefined });
      setReason('');
      setDays([]);
      const what = spans.length === 1 ? 'that time' : `those ${spans.length} days`;
      setMsg(clash.length ? `Added. You already have ${clash.length} ${clash.length === 1 ? 'booking' : 'bookings'} in ${what}: check Upcoming.` : `Added. Clients can’t book ${what}.`);
    } catch {
      setMsg('That didn’t save. Try again.');
    }
    setBusy(false);
  };
  return (
    <>
      <form className="mine-form" onSubmit={submit} noValidate>
        <h2>Block time off</h2>
        <DayPicker today={today} days={days} setDays={setDays} />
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
        <button className="mine-btn primary" disabled={busy || off}>{busy ? 'Saving…' : days.length > 1 ? `Block ${days.length} days` : 'Block this time'}</button>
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
                  <button type="button" className="mine-btn" disabled={off} onClick={() => o.removeBlock(b.id)}>Remove</button>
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
