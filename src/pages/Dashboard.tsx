import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { brandVars } from '../lib/color';
import { BUSINESSES, dayStart, randomName, randomPhone, type Booking, type Business, type Status, type WaitEntry } from '../data';
import { useStore, getBusiness, setStatus, addBooking, updateBusiness, resetDemo, moveBooking, removeWait } from '../lib/store';
import { addDays, weekStart, dateLong, timeStr, clockStr, durStr, minsOf, prettyPhone, waLink, slotsFor, WEEKDAYS, MONTHS, sameDay, relDay } from '../lib/time';
import { qrPath } from '../lib/qr';
import { WeekGrid } from './Schedule';
import { readZoom } from '../lib/pinch';
import { FullCal, staffColor } from '../components/FullCal';
import { useResource } from '../lib/load';
import { LoadingRegion, SkeletonFrame, LoadError, SkText, FiltersSkeleton, WeekGridSkeleton, RequestsSkeleton, BoardSkeleton, CardsSkeleton } from '../components/Skeleton';
import { Sheet, Toggle, toast, copyText, useMedia, useNow, useFocusTrap, OfflineBar, formatPhone, nationalDigits, useEdgeFade, SwapIcon } from '../components/UI';
import {
  IconCalendar, IconInbox, IconShare, IconSettings, IconChevL, IconChevR, IconPanel, IconMenu, IconSun, IconMoon, IconPlus, IconSearch, IconWhatsApp, IconFilter,
  IconExternal, IconBolt, IconBoard, IconGrid, IconCheck, IconX, IconCopy, IconPhone, IconMore,
} from '../components/Icons';

type View = 'schedule' | 'requests' | 'share' | 'settings';
const initials = (n: string) => n.split(' ').map((w) => w[0]).slice(0, 2).join('');
const STATUS_LABEL: Record<Status, string> = { pending: 'New request', confirmed: 'Confirmed', done: 'Done', noshow: 'No-show', cancelled: 'Cancelled' };

function ago(ts: number) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  return `${Math.round(h / 24)} days ago`;
}

export function Dashboard() {
  const store = useStore();
  const now = useNow(30000);
  const wide = useMedia('(min-width: 1024px)');
  const slug = BUSINESSES[0].slug; // this branch carries only Haizel Luxe Studio
  const biz = getBusiness(slug, store)!;
  const [view, setView] = useState<View>('schedule');
  // Pinch zoom of the day, week and team grids (height of one hour), kept between visits.
  const [hourPx, setHourPx] = useState<number | null>(readZoom);
  // Calendar views, as in Schedule-X: day (one column per staff member), week, month, plus the board.
  const [mode, setMode] = useState<'day' | 'week' | 'month' | 'team' | 'board'>(() => (typeof matchMedia !== 'undefined' && matchMedia('(min-width: 1024px)').matches ? 'week' : 'day'));
  const [anchor, setAnchor] = useState(dayStart(Date.now()).getTime());
  const [staffOff, setStaffOff] = useState<string[]>([]);
  const [svcOff, setSvcOff] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<{ id: string; rect: DOMRect } | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false); // phones: name, mode, booking page and demo button
  // White or dark mode for the dashboard. Follows the device until the owner picks one.
  const systemDark = useMedia('(prefers-color-scheme: dark)');
  const [theme, setTheme] = useState<'light' | 'dark' | null>(() => {
    try {
      const t = localStorage.getItem('slotted-dash-theme');
      return t === 'light' || t === 'dark' ? t : null;
    } catch {
      return null;
    }
  });
  const dark = theme ? theme === 'dark' : systemDark;
  useLayoutEffect(() => {
    // Set the mode on the page and body as well as the attribute, with priority, so a host page
    // (such as an embedding viewer) can't keep the rest of the dashboard on the device setting.
    const els = [document.documentElement, document.body];
    if (theme) {
      document.documentElement.dataset.theme = theme;
      els.forEach((el) => el.style.setProperty('color-scheme', theme, 'important'));
    } else {
      delete document.documentElement.dataset.theme;
      els.forEach((el) => el.style.removeProperty('color-scheme'));
    }
    return () => {
      delete document.documentElement.dataset.theme;
      els.forEach((el) => el.style.removeProperty('color-scheme'));
    };
  }, [theme]);
  const toggleTheme = () => {
    const next = dark ? 'light' : 'dark';
    setTheme(next);
    try {
      localStorage.setItem('slotted-dash-theme', next);
    } catch {}
  };
  // Desktop: the filters column can be folded away to give the calendar the full width.
  const [sideOpen, setSideOpen] = useState(() => {
    try {
      return localStorage.getItem('slotted-side') !== 'closed';
    } catch {
      return true;
    }
  });
  // Desktop: the left menu can be hidden completely, for the widest calendar.
  const [railOpen, setRailOpen] = useState(() => {
    try {
      return localStorage.getItem('slotted-rail') !== 'closed';
    } catch {
      return true;
    }
  });
  const toggleRail = () =>
    setRailOpen((o) => {
      try {
        localStorage.setItem('slotted-rail', o ? 'closed' : 'open');
      } catch {}
      return !o;
    });
  const toggleSide = () =>
    setSideOpen((o) => {
      try {
        localStorage.setItem('slotted-side', o ? 'closed' : 'open');
      } catch {}
      return !o;
    });
  const [tips, setTips] = useState(() => {
    try {
      return localStorage.getItem('slotted-tips') !== 'seen';
    } catch {
      return true;
    }
  });
  const hideTips = () => {
    setTips(false);
    try {
      localStorage.setItem('slotted-tips', 'seen');
    } catch {}
  };

  useEffect(() => {
    setStaffOff([]);
    setSvcOff([]);
    setSel(null);
  }, [slug]);

  // Week view needs a wide screen; on a phone it falls back to the day view.
  useEffect(() => {
    if (!wide && mode === 'week') setMode('day');
  }, [wide, mode]);
  const ws = weekStart(anchor);
  const days = mode === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(ws, i)) : [anchor];
  const step = (dir: number) => {
    if (mode === 'month') {
      const d = new Date(anchor);
      d.setDate(1);
      d.setMonth(d.getMonth() + dir);
      setAnchor(dayStart(d.getTime()).getTime());
    } else setAnchor(addDays(anchor, dir * (mode === 'day' || mode === 'team' ? 1 : 7)));
  };
  const unit = mode === 'month' ? 'month' : mode === 'day' || mode === 'team' ? 'day' : 'week';
  const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const rangeLabel =
    mode === 'month'
      ? `${FULL_MONTHS[new Date(anchor).getMonth()]} ${new Date(anchor).getFullYear()}`
      : mode === 'day' || mode === 'team'
        ? `${relDay(anchor, now)}, ${dateLong(anchor).split(' ').slice(1).join(' ')}`
        : `${new Date(ws).getDate()} ${MONTHS[new Date(ws).getMonth()]} – ${new Date(addDays(ws, 6)).getDate()} ${MONTHS[new Date(addDays(ws, 6)).getMonth()]}`;
  const mine = store.bookings.filter((b) => b.biz === slug);
  const shown = mine.filter(
    (b) => b.status !== 'cancelled' && !staffOff.includes(b.staffId) && !svcOff.includes(b.serviceId) && (!q || b.client.toLowerCase().includes(q.toLowerCase())),
  );
  // This business's bookings: fetched once, then cached (switching back is instant).
  const res = useResource(`dash:${slug}`);
  const loading = res.state !== 'ready';
  const sk = (node: React.ReactNode) => (res.state === 'error' ? null : <SkeletonFrame visible={res.showSkeleton}>{node}</SkeletonFrame>);
  const errorBox = <LoadError title={`Couldn't load ${biz.name}'s bookings`} message="Check your internet connection and try again. Nothing you've saved is lost." onRetry={res.retry} />;
  const pending = mine.filter((b) => b.status === 'pending' && b.end > now).sort((a, b) => a.start - b.start);
  const selected = sel ? mine.find((b) => b.id === sel.id) : null;

  const weekList = mine.filter((b) => b.start >= ws && b.start < addDays(ws, 7));
  const stats = {
    booked: weekList.filter((b) => b.status !== 'cancelled').length,
    noshow: (() => {
      const past = weekList.filter((b) => b.status === 'done' || b.status === 'noshow');
      return past.length ? Math.round((past.filter((b) => b.status === 'noshow').length / past.length) * 100) : 0;
    })(),
    today: mine.filter((b) => sameDay(b.start, now) && b.status !== 'cancelled').length,
  };

  const simulate = () => {
    const svc = biz.services[Math.floor(Math.random() * biz.services.length)];
    for (let i = 0; i < 10; i++) {
      const d = addDays(dayStart(now).getTime(), i);
      const sl = slotsFor(biz, svc, 'any', d, store.bookings, now + 3600000);
      if (sl.length) {
        const s = sl[Math.floor(Math.random() * Math.min(sl.length, 8))];
        const b = addBooking({
          biz: slug, serviceId: svc.id, staffId: s.staffId, start: s.start, end: s.start + svc.mins * 60000,
          client: randomName(), phone: randomPhone(), status: biz.autoConfirm ? 'confirmed' : 'pending', source: 'online',
        });
        setView('schedule');
        setMode((m) => (m === 'board' || m === 'month' ? (wide ? 'week' : 'day') : m));
        setAnchor(dayStart(s.start).getTime());
        toast(`New booking: ${b.client}, ${relDay(b.start)} ${timeStr(b.start)}`, 'new');
        return;
      }
    }
    toast('No free times in the next 10 days.');
  };

  // Every status change can be undone for a few seconds. Confirming instead offers
  // the natural next step: telling the client on WhatsApp.
  const act = (b: Booking, s: Status, msg: string) => {
    const prev = setStatus(b.id, s);
    const first = b.client.split(' ')[0];
    if (s === 'confirmed' && prev === 'pending') {
      const svc = biz.services.find((x) => x.id === b.serviceId);
      toast(msg, 'ok', { label: `Tell ${first} on WhatsApp`, href: waLink(b.phone, `Hi ${first}, ${biz.owner} here from ${biz.name}. Your ${svc?.name || 'appointment'} on ${dateLong(b.start)} at ${timeStr(b.start)} is confirmed. Code ${b.code}.`) });
    } else {
      toast(msg, s === 'done' ? 'ok' : 'plain', { label: 'Undo', onClick: () => prev && setStatus(b.id, prev) });
    }
  };

  const nav = [
    { id: 'schedule' as View, label: 'Schedule', icon: <IconCalendar /> },
    { id: 'requests' as View, label: 'Requests', icon: <IconInbox />, badge: pending.length },
    { id: 'share' as View, label: 'Share link', icon: <IconShare /> },
    { id: 'settings' as View, label: 'Settings', icon: <IconSettings /> },
  ];

  const filters = (
    <div className="filters">
      <section>
        <h3 className="mini-h">Team</h3>
        {biz.staff.map((s) => (
          <label key={s.id} className="check">
            <input type="checkbox" checked={!staffOff.includes(s.id)} onChange={() => setStaffOff((o) => (o.includes(s.id) ? o.filter((x) => x !== s.id) : [...o, s.id]))} />
            <span className="swatch" style={{ background: staffColor(biz, s.id) }} />
            {s.name}
          </label>
        ))}
      </section>
      <section>
        <h3 className="mini-h">Services</h3>
        {biz.services.map((s) => (
          <label key={s.id} className="check">
            <input type="checkbox" checked={!svcOff.includes(s.id)} onChange={() => setSvcOff((o) => (o.includes(s.id) ? o.filter((x) => x !== s.id) : [...o, s.id]))} />
            {s.name}
          </label>
        ))}
      </section>
      <section>
        <h3 className="mini-h">
          Requests <span className="count">{pending.length}</span>
        </h3>
        {pending.length === 0 ? (
          <p className="fine">No new requests. They show up here the moment someone books.</p>
        ) : (
          <ul className="queue">
            {pending.slice(0, 6).map((b) => (
              <li key={b.id}>
                <span className="av av-lg">{initials(b.client)}</span>
                <span className="q-txt">
                  <strong>{b.client}</strong>
                  <small>
                    {relDay(b.start, now)} {timeStr(b.start)}, {biz.services.find((s) => s.id === b.serviceId)?.name}
                  </small>
                </span>
                <button className="icon-btn ok" aria-label={`Confirm ${b.client}`} onClick={() => act(b, 'confirmed', `Confirmed ${b.client}`)}>
                  <IconCheck size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );

  return (
    <div className={`dash${wide && !railOpen ? ' is-rail-off' : ''}`} data-mode={theme || undefined}>
      {/* No top bar: her name, the mode switch and the demo buttons live in the side menu
          (on phones, under More), and search sits in the calendar toolbar. */}
      <nav className="rail" aria-label="Dashboard" inert={wide && !railOpen}>
        <div className="rail-me">
          <span className="tb-av" aria-hidden="true">{biz.name.trim()[0]}</span>
          <span className="rail-me-txt">
            <b className="rail-name biz-fixed">{biz.name}</b>
            <span className="tb-sub">{loading ? `Hi ${biz.owner}.` : `Hi ${biz.owner}. ${stats.today} booked today.`}</span>
          </span>
        </div>
        {/* At the top, where most apps put it, so it is easy to find. */}
        <button className="rail-hide" onClick={toggleRail} aria-label="Hide menu" title="Hide this menu for a wider calendar">
          <IconChevL size={16} />
          <span>Hide menu</span>
        </button>
        {nav.map((n) => (
          <button key={n.id} className={`rail-btn${view === n.id ? ' is-on' : ''}`} onClick={() => setView(n.id)} aria-label={n.label} title={n.label} aria-current={view === n.id ? 'page' : undefined}>
            {n.icon}
            <span className="rail-label">{n.label}</span>
            {!!n.badge && !loading && <span className="badge">{n.badge}</span>}
          </button>
        ))}
        <div className="rail-foot">
          <button className="rail-btn rail-sim" onClick={simulate} title="Demo: pretend a client just booked">
            <IconBolt size={18} />
            <span className="rail-label">Simulate a booking</span>
          </button>
          <a className="rail-btn rail-new-schedule" href="#schedule" title="Try the new schedule board (Panelo UI)">
            <IconCalendar size={18} />
            <span className="rail-label">New schedule (preview)</span>
          </a>
          <a className="rail-btn rail-book" href={`#${slug}`}>
            <IconExternal size={18} />
            <span className="rail-label">Booking page</span>
          </a>
          <button className="rail-btn tb-mode" onClick={toggleTheme} aria-pressed={!dark} aria-label={dark ? 'Switch to white mode' : 'Switch to dark mode'}>
            <SwapIcon on={!dark} a={<IconMoon size={18} />} b={<IconSun size={18} />} />
            <span className="rail-label">{dark ? 'White mode' : 'Dark mode'}</span>
          </button>
        </div>
      </nav>

      <LoadingRegion className="dash-main" loading={res.state === 'loading'} label={`Loading ${biz.name} bookings`}>
        <h1 className="sr">{biz.name} dashboard</h1>
        {wide && !railOpen && view !== 'schedule' && (
          <button className="icon-btn tb-menu tb-menu-float" onClick={toggleRail} aria-label="Show menu" title="Show menu">
            <IconMenu size={18} />
          </button>
        )}
        <OfflineBar text="You're offline. Changes will sync when you're back online." />
        {tips && view === 'schedule' && (
          <div className="tips" role="note">
            <p>
              <b>Quick tour.</b> Tap any booking to confirm it, message the client or mark it done. New requests also wait under Requests. Every change can be undone for a few seconds.
            </p>
            <button className="btn btn-soft btn-sm" onClick={hideTips}>Got it</button>
          </div>
        )}
        {view === 'schedule' && (
          <div className={`sched${wide && !sideOpen ? ' is-side-off' : ''}`}>
            {wide && (
              <aside className="sched-side" id="sched-side" aria-label="Filters" inert={!sideOpen}>
                <div className="sched-side-in">{loading ? sk(<FiltersSkeleton />) : filters}</div>
              </aside>
            )}
            <section className="panel">
              <div className="panel-bar">
                <div className="range">
                  {wide && !railOpen && (
                    <button className="icon-btn tb-menu" onClick={toggleRail} aria-label="Show menu" title="Show menu">
                      <IconMenu size={18} />
                    </button>
                  )}
                  {wide && (
                    <button className="icon-btn side-toggle" onClick={toggleSide} aria-expanded={sideOpen} aria-controls="sched-side" aria-label={sideOpen ? 'Hide filters' : 'Show filters'} title={sideOpen ? 'Hide filters' : 'Show filters'}>
                      <IconPanel />
                    </button>
                  )}
                  <button className="btn btn-soft btn-sm sx-today" onClick={() => setAnchor(dayStart(now).getTime())} disabled={mode !== 'month' ? days.some((d) => sameDay(d, now)) : new Date(anchor).getMonth() === new Date(now).getMonth()}>
                    Today
                  </button>
                  <button className="icon-btn" aria-label={`Previous ${unit}`} onClick={() => step(-1)}>
                    <IconChevL />
                  </button>
                  <button className="icon-btn" aria-label={`Next ${unit}`} onClick={() => step(1)}>
                    <IconChevR />
                  </button>
                  <h2 className="range-label">{rangeLabel}</h2>
                </div>
                <label className="search">
                  <IconSearch size={18} />
                  <span className="sr">Search clients</span>
                  <input type="search" placeholder="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />
                </label>
                <div className="stats" aria-label="This week">
                  {loading ? (
                    <SkText w={190} />
                  ) : (
                    <>
                      <span><b>{stats.booked}</b> this week</span>
                      <span><b>{stats.noshow}%</b> no-shows</span>
                    </>
                  )}
                </div>
                <label className="sx-view">
                  <span className="sr">View</span>
                  <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
                    <option value="day">Day</option>
                    {wide && <option value="week">Week</option>}
                    <option value="month">Month</option>
                    <option value="team">Team</option>
                    <option value="board">Board</option>
                  </select>
                </label>
                {!wide && (
                  <button className="icon-btn" aria-label="Filters" onClick={() => setFiltersOpen(true)}>
                    <IconFilter />
                  </button>
                )}
                <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
                  <IconPlus size={18} /> <span className="hide-xs">Add booking</span>
                </button>
              </div>

              {!wide && (mode === 'day' || mode === 'team') && (
                <div className="mini-week">
                  {Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map((d) => {
                    const n = loading ? 0 : shown.filter((b) => sameDay(b.start, d)).length;
                    return (
                      <button key={d} className={`mw${sameDay(d, anchor) ? ' is-on' : ''}${sameDay(d, now) ? ' is-today' : ''}`} onClick={() => setAnchor(d)}>
                        <span>{WEEKDAYS[new Date(d).getDay()][0]}</span>
                        <b>{new Date(d).getDate()}</b>
                        <i style={{ opacity: n ? 1 : 0 }}>{n}</i>
                      </button>
                    );
                  })}
                </div>
              )}

              {q && shown.filter((b) => b.start >= ws && b.start < addDays(ws, 7)).length === 0 && (
                <div className="no-match" role="status">
                  No bookings this week match “{q}”.
                  <button className="btn btn-soft btn-sm" onClick={() => setQ('')}>Clear search</button>
                </div>
              )}
              {res.state === 'error' ? (
                errorBox
              ) : loading ? (
                sk(mode === 'board' ? <BoardSkeleton /> : <WeekGridSkeleton days={days.length} />)
              ) : mode === 'day' || mode === 'week' || mode === 'month' ? (
                <FullCal
                  biz={biz}
                  mode={mode}
                  date={anchor}
                  bookings={shown}
                  now={now}
                  fresh={store.fresh}
                  selected={sel?.id}
                  onPick={(b, el) => setSel({ id: b.id, rect: el.getBoundingClientRect() })}
                  onMove={(b, start) => {
                    moveBooking(b.id, start, b.staffId);
                    toast(`${b.client} moved to ${relDay(start, now)}, ${timeStr(start)}`);
                  }}
                  onDay={(d) => { setAnchor(d); setMode('day'); }}
                  hourPx={hourPx}
                  onHourPx={setHourPx}
                />
              ) : mode === 'team' ? (
                <WeekGrid biz={biz} days={[anchor]} bookings={shown} now={now} fresh={store.fresh} selected={sel?.id} onPick={(b, el) => setSel({ id: b.id, rect: el.getBoundingClientRect() })} staffCols={biz.staff.filter((st) => !staffOff.includes(st.id))} hourPx={hourPx} onHourPx={setHourPx} />
              ) : (
                <Board biz={biz} list={shown.filter((b) => b.start >= ws && b.start < addDays(ws, 7))} fresh={store.fresh} now={now} onPick={(b, el) => setSel({ id: b.id, rect: el.getBoundingClientRect() })} act={act} />
              )}
            </section>
          </div>
        )}

        {view === 'requests' &&
          (loading ? (
            <div className="page-pad">
              <div className="page-head">
                <h1 className="page-h">Requests</h1>
                <p className="lede">Confirm a time and the client gets a WhatsApp message from you.</p>
              </div>
              {res.state === 'error' ? errorBox : sk(<RequestsSkeleton />)}
            </div>
          ) : (
            <Requests biz={biz} list={pending} act={act} now={now} waitlist={store.waitlist.filter((w) => w.biz === biz.slug && w.day + 86400000 > now).sort((a, b) => a.day - b.day)} />
          ))}
        {view === 'share' && (loading ? (res.state === 'error' ? <div className="page-pad">{errorBox}</div> : <div className="page-pad">{sk(<CardsSkeleton cards={2} />)}</div>) : <ShareKit biz={biz} />)}
        {view === 'settings' && (loading ? (res.state === 'error' ? <div className="page-pad">{errorBox}</div> : <div className="page-pad">{sk(<CardsSkeleton cards={3} />)}</div>) : <Settings biz={biz} />)}
      </LoadingRegion>

      <nav className="tabs" aria-label="Dashboard">
        {nav.map((n) => (
          <button key={n.id} className={view === n.id ? 'is-on' : ''} onClick={() => setView(n.id)} aria-current={view === n.id ? 'page' : undefined}>
            {n.icon}
            <span>{n.id === 'share' ? 'Share' : n.label}</span>
            {!!n.badge && !loading && <span className="badge">{n.badge}</span>}
          </button>
        ))}
        <button className={moreOpen ? 'is-on' : ''} onClick={() => setMoreOpen(true)} aria-haspopup="dialog">
          <IconMore />
          <span>More</span>
        </button>
      </nav>
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={biz.name}>
        <div className="more">
          <p className="more-hi">{loading ? `Hi ${biz.owner}.` : `Hi ${biz.owner}. ${stats.today} booked today.`}</p>
          <a className="more-row" href={`#${slug}`}>
            <IconExternal size={18} /> Booking page
          </a>
          <button className="more-row" onClick={() => { setMoreOpen(false); simulate(); }}>
            <IconBolt size={18} /> Simulate a booking
          </button>
          <button className="more-row tb-mode" onClick={toggleTheme} aria-pressed={!dark}>
            <SwapIcon on={!dark} a={<IconMoon size={18} />} b={<IconSun size={18} />} /> {dark ? 'Switch to white mode' : 'Switch to dark mode'}
          </button>
        </div>
      </Sheet>

      {selected && sel && <Popover b={selected} biz={biz} rect={sel.rect} onClose={() => setSel(null)} act={act} />}
      <AddBooking open={addOpen} onClose={() => setAddOpen(false)} biz={biz} day={anchor} onAdded={(b) => setAnchor(dayStart(b.start).getTime())} />
      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filter schedule">
        {filters}
      </Sheet>
    </div>
  );
}

function Actions({ b, biz, act, after }: { b: Booking; biz: Business; act: (b: Booking, s: Status, m: string) => void; after?: () => void }) {
  const svc = biz.services.find((s) => s.id === b.serviceId);
  const first = b.client.split(' ')[0];
  const remind = waLink(b.phone, `Hi ${first}, this is ${biz.owner} from ${biz.name}. Just a reminder of your ${svc?.name} on ${dateLong(b.start)} at ${timeStr(b.start)}. See you then.`);
  const run = (s: Status, m: string) => {
    act(b, s, m);
    after?.();
  };
  const past = b.start < Date.now();
  return (
    <div className="acts">
      {b.status === 'pending' && (
        <>
          <button className="btn btn-primary" onClick={() => run('confirmed', `Confirmed ${b.client}`)}>
            <IconCheck size={18} /> Confirm
          </button>
          <button className="btn btn-soft" onClick={() => run('cancelled', `Declined ${b.client}`)}>
            Decline
          </button>
        </>
      )}
      {b.status === 'confirmed' && (
        <>
          {past ? (
            <>
              <button className="btn btn-primary" onClick={() => run('done', `Marked done`)}>
                <IconCheck size={18} /> Mark done
              </button>
              <button className="btn btn-soft" onClick={() => run('noshow', `Marked as no-show`)}>
                No-show
              </button>
            </>
          ) : (
            <a className="btn btn-wa" href={remind} target="_blank" rel="noreferrer">
              <IconWhatsApp size={18} /> Send reminder
            </a>
          )}
          <button className="btn btn-ghost" onClick={() => run('cancelled', `Cancelled ${b.client}`)}>
            Cancel booking
          </button>
        </>
      )}
      {(b.status === 'done' || b.status === 'noshow') && (
        <button className="btn btn-soft" onClick={() => run('confirmed', 'Moved back to confirmed')}>
          Undo
        </button>
      )}
    </div>
  );
}

function Popover({ b, biz, rect, onClose, act }: { b: Booking; biz: Business; rect: DOMRect; onClose: () => void; act: (b: Booking, s: Status, m: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; origin: string } | null>(null);
  const small = useMedia('(max-width: 700px)');
  const svc = biz.services.find((s) => s.id === b.serviceId)!;
  const st = biz.staff.find((s) => s.id === b.staffId)!;

  useLayoutEffect(() => {
    if (small || !ref.current) return;
    const w = ref.current.offsetWidth;
    const h = ref.current.offsetHeight;
    const right = rect.right + 12 + w < window.innerWidth - 12;
    const left = right ? rect.right + 12 : Math.max(12, rect.left - w - 12);
    const top = Math.min(Math.max(12, rect.top - 8), window.innerHeight - h - 12);
    setPos({ left, top, origin: right ? 'left top' : 'right top' });
  }, [b.id, rect, small]);

  useFocusTrap(ref, true, onClose);
  useEffect(() => {
    const m = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest('.blk,.bcard')) onClose();
    };
    window.addEventListener('mousedown', m);
    return () => window.removeEventListener('mousedown', m);
  }, [b.id]);

  const steps = [
    { t: b.createdAt, label: b.source === 'walkin' ? 'Added by you' : 'Booked online', done: true },
    { t: null, label: b.status === 'pending' ? 'New request, not confirmed yet' : b.status === 'cancelled' ? 'Cancelled' : 'Confirmed', done: b.status !== 'pending' },
    { t: b.start, label: svc.name, done: b.status === 'done', miss: b.status === 'noshow' },
  ];

  const body = (
    <>
      <div className="pop-head">
        <span className={`av av-xl tone-${st.tone}`}>{initials(b.client)}</span>
        <div>
          <h2>{b.client}</h2>
          <p className="pop-contact">
            <IconPhone size={15} /> {prettyPhone(b.phone)}
          </p>
        </div>
        <button className="icon-btn" aria-label="Close" onClick={onClose}>
          <IconX />
        </button>
      </div>
      <dl className="pop-grid">
        <div><dt>Service</dt><dd>{svc.name}{b.extras && <small className="pop-extras">With {b.extras}</small>}</dd></div>
        {b.total !== undefined && <div><dt>Total</dt><dd>GH₵{b.total}{biz.deposit ? `, GH₵${biz.deposit} deposit` : ''}</dd></div>}
        <div><dt>With</dt><dd><span className={`swatch tone-${st.tone}`} /> {st.name}</dd></div>
        <div><dt>When</dt><dd>{dateLong(b.start)}, {timeStr(b.start)} – {timeStr(b.end)}</dd></div>
        <div><dt>Status</dt><dd><span className={`status st-${b.status}`}>{STATUS_LABEL[b.status]}</span></dd></div>
      </dl>
      {b.note && <p className="pop-note">“{b.note}”</p>}
      <ol className="trail">
        {steps.map((s, i) => (
          <li key={i} className={`${s.done ? 'is-done' : ''}${s.miss ? ' is-miss' : ''}`}>
            <span className="trail-t">{s.t ? (i === 0 ? ago(s.t) : timeStr(s.t)) : ''}</span>
            <span className="trail-dot" />
            <span>{s.label}</span>
          </li>
        ))}
      </ol>
      <Actions b={b} biz={biz} act={act} after={onClose} />
    </>
  );

  if (small)
    return (
      <div className="sheet-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div className="sheet pop-sheet" role="dialog" aria-modal="true" aria-label={b.client} ref={ref} tabIndex={-1}>
          {body}
        </div>
      </div>
    );
  return (
    <div className="pop" role="dialog" aria-modal="true" aria-label={`Booking: ${b.client}`} ref={ref} tabIndex={-1} style={{ left: pos?.left ?? -9999, top: pos?.top ?? 0, transformOrigin: pos?.origin, visibility: pos ? 'visible' : 'hidden' }}>
      {body}
    </div>
  );
}

function Board({ biz, list, fresh, now, onPick, act }: { biz: Business; list: Booking[]; fresh: string[]; now: number; onPick: (b: Booking, el: HTMLElement) => void; act: (b: Booking, s: Status, m: string) => void }) {
  const cols: { id: string; title: string; items: Booking[]; empty: string }[] = [
    { id: 'pending', title: 'Requests', items: list.filter((b) => b.status === 'pending'), empty: 'No requests waiting.' },
    { id: 'confirmed', title: 'Confirmed', items: list.filter((b) => b.status === 'confirmed'), empty: 'Nothing confirmed this week yet.' },
    { id: 'done', title: 'Done', items: list.filter((b) => b.status === 'done'), empty: 'Finished appointments land here.' },
    { id: 'noshow', title: 'No-shows', items: list.filter((b) => b.status === 'noshow'), empty: 'Nobody missed. Nice.' },
  ];
  const boardRef = useRef<HTMLDivElement>(null);
  useEdgeFade(boardRef);
  return (
    <div className="board" ref={boardRef}>
      {cols.map((c) => (
        <section key={c.id} className={`bcol bcol-${c.id}`}>
          <h3>
            {c.title} <span className="count">{c.items.length}</span>
          </h3>
          <div className="bcol-list">
            {c.items.length === 0 && <p className="fine">{c.empty}</p>}
            {c.items
              .sort((a, b) => a.start - b.start)
              .map((b) => {
                const st = biz.staff.find((s) => s.id === b.staffId)!;
                return (
                  <div key={`${b.id}-${b.status}`} className={`bcard tone-${st.tone}${fresh.includes(b.id) ? ' is-fresh' : ''}`}>
                    <button className="bcard-main" onClick={(e) => onPick(b, e.currentTarget)}>
                      <span className="bcard-when">
                        {relDay(b.start, now)} {timeStr(b.start)}
                      </span>
                      <strong>{b.client}</strong>
                      <span>{biz.services.find((s) => s.id === b.serviceId)?.name}</span>
                      <span className="bcard-staff">
                        <span className={`swatch tone-${st.tone}`} /> {st.name}
                      </span>
                    </button>
                    {b.status === 'pending' && (
                      <button className="bcard-go" onClick={() => act(b, 'confirmed', `Confirmed ${b.client}`)}>
                        <IconCheck size={16} /> Confirm
                      </button>
                    )}
                    {b.status === 'confirmed' && b.start < now && (
                      <button className="bcard-go" onClick={() => act(b, 'done', 'Marked done')}>
                        <IconCheck size={16} /> Mark done
                      </button>
                    )}
                  </div>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}

function Requests({ biz, list, act, now, waitlist }: { biz: Business; list: Booking[]; act: (b: Booking, s: Status, m: string) => void; now: number; waitlist: WaitEntry[] }) {
  return (
    <div className="page-pad">
      <div className="page-head">
        <h1 className="page-h">Requests</h1>
        <p className="lede">
          {biz.autoConfirm ? 'Auto-confirm is on, so most bookings skip this list. ' : ''}
          Confirm a time and the client gets a WhatsApp message from you.
        </p>
      </div>
      {list.length === 0 ? (
        <div className="empty big-empty">
          <p>You're all caught up. New requests appear here the moment someone books.</p>
        </div>
      ) : (
        <ul className="req-list">
          {list.map((b) => {
            const st = biz.staff.find((s) => s.id === b.staffId)!;
            const svc = biz.services.find((s) => s.id === b.serviceId)!;
            return (
              <li key={b.id} className="req">
                <div className="req-when">
                  <span>{relDay(b.start, now)}</span>
                  <b>{timeStr(b.start)}</b>
                </div>
                <div className="req-who">
                  <strong>{b.client}</strong>
                  <span>
                    {svc.name}{b.extras ? ` with ${b.extras}` : ''}, {durStr(Math.round((b.end - b.start) / 60000))}{biz.staff.length > 1 ? `, with ${st.name}` : ''}
                  </span>
                  {b.note && <em>“{b.note}”</em>}
                  <small>Requested {ago(b.createdAt)}</small>
                </div>
                <Actions b={b} biz={biz} act={act} />
              </li>
            );
          })}
        </ul>
      )}
      {waitlist.length > 0 && (
        <section className="waitlist" aria-labelledby="waitlist-h">
          <h2 id="waitlist-h" className="sec-h">Waitlist <span className="count">{waitlist.length}</span></h2>
          <p className="fine">Clients who want a time on a fully booked day. Message them if one opens up.</p>
          <ul className="req-list">
            {waitlist.map((w) => {
              const svc = biz.services.find((s) => s.id === w.serviceId);
              const first = w.client.split(' ')[0];
              return (
                <li key={w.id} className="req">
                  <div className="req-when">
                    <span>Wants</span>
                    <b>{relDay(w.day, now)}</b>
                  </div>
                  <div className="req-who">
                    <strong>{w.client}</strong>
                    <span>{svc?.name}, {prettyPhone(w.phone)}</span>
                    <small>Joined {ago(w.createdAt)}</small>
                  </div>
                  <div className="acts">
                    <a className="btn btn-primary" target="_blank" rel="noreferrer" href={waLink(w.phone, `Hi ${first}, this is ${biz.owner} from ${biz.name}. A time has opened up on ${dateLong(w.day)}. Would you like it?`)}>Message {first}</a>
                    <button className="btn btn-soft" onClick={() => { removeWait(w.id); toast(`Removed ${w.client} from the waitlist`); }}>Remove</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function ShareKit({ biz }: { biz: Business }) {
  const link = `${location.href.split('#')[0]}#${biz.slug}`;
  const pretty = `slotted.app/${biz.slug}`;
  const qr = useMemo(() => qrPath(`https://${pretty}`), [pretty]);
  const texts = [
    { id: 'ig', title: 'Instagram bio', where: 'Paste into Edit profile, then Links.', text: `${biz.tradeLabel} in ${biz.area.split(',')[0]} ✂︎ Book your time here 👇\n${pretty}` },
    { id: 'wa', title: 'WhatsApp Business greeting', where: 'Settings, Business tools, Greeting message.', text: `Hi! Thanks for messaging ${biz.name}. To book, pick a time that works for you here: ${pretty}\nYou'll get a confirmation straight away.` },
    { id: 'away', title: 'WhatsApp away message', where: 'For after hours. Business tools, Away message.', text: `We're closed right now, but you can still book: ${pretty}\nWe'll see your booking first thing.` },
    { id: 'status', title: 'Status or story caption', where: 'Post with a photo of your work.', text: `Fresh slots open this week. Book in 1 minute, no app needed: ${pretty}` },
  ];
  return (
    <div className="page-pad share">
      <div className="page-head">
        <h1 className="page-h">Share your booking link</h1>
        <p className="lede">One link for everywhere your clients already find you.</p>
      </div>
      <div className="share-grid">
        <section className="share-link card">
          <h2 className="mini-h">Your link</h2>
          <div className="link-box">
            <span>{pretty}</span>
            <button className="btn btn-primary btn-sm" onClick={() => copyText(link, 'Link copied')}>
              <IconCopy size={16} /> Copy
            </button>
          </div>
          <p className="fine">In this demo the link opens the sample booking page. Live accounts get the short address above.</p>
          <div className="qr-wrap">
            <svg viewBox={`-2 -2 ${qr.n + 4} ${qr.n + 4}`} className="qr" role="img" aria-label={`QR code for ${pretty}`}>
              <rect x="-2" y="-2" width={qr.n + 4} height={qr.n + 4} fill="#fff" />
              <path d={qr.d} fill="#16203A" />
            </svg>
            <div>
              <strong>Window sticker</strong>
              <p className="fine">Print this and stick it by your door or mirror. Clients scan it and book without calling.</p>
              <a className="btn btn-soft btn-sm" href={`#${biz.slug}`}>
                <IconExternal size={16} /> Preview booking page
              </a>
            </div>
          </div>
        </section>
        <section className="share-texts">
          {texts.map((t) => (
            <div key={t.id} className="card text-card">
              <div className="text-head">
                <div>
                  <h2 className="mini-h">{t.title}</h2>
                  <p className="fine">{t.where}</p>
                </div>
                <button className="btn btn-soft btn-sm" onClick={() => copyText(t.text, `${t.title} copied`)}>
                  <IconCopy size={16} /> Copy
                </button>
              </div>
              <p className={`bubble${t.id === 'ig' ? ' bubble-ig' : ''}`}>{t.text}</p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

const SWATCHES = ['#FFB81C', '#D94F8A', '#2F7DE1', '#13915F', '#7B5CE0', '#E2552B'];

function Settings({ biz }: { biz: Business }) {
  const [saved, setSaved] = useState(0);
  const [nameDraft, setNameDraft] = useState(biz.name);
  useEffect(() => setNameDraft(biz.name), [biz.slug]);
  const set = (p: Partial<Business>) => {
    updateBusiness(biz.slug, p);
    setSaved(Date.now());
  };
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(0), 1800);
    return () => clearTimeout(t);
  }, [saved]);
  const removeService = (i: number) => {
    const before = biz.services;
    const gone = before[i];
    set({ services: before.filter((_, j) => j !== i) });
    toast(`Removed ${gone.name}`, 'plain', { label: 'Undo', onClick: () => updateBusiness(biz.slug, { services: before }) });
  };
  const order = [1, 2, 3, 4, 5, 6, 0];
  const times = Array.from({ length: 33 }, (_, i) => 360 + i * 30); // 6:00 to 22:00
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <div className="page-pad settings">
      <div className="page-head">
        <h1 className="page-h">Settings</h1>
        <p className="lede">
          Changes save as you go and show on your booking page straight away.{' '}
          <span className={`saved${saved ? ' is-on' : ''}`} role="status">{saved ? 'Saved' : ''}</span>
        </p>
      </div>
      <div className="set-grid">
        <section className="card">
          <h2 className="mini-h">Look</h2>
          <p className="fine">Your colour is used for buttons, selected times and the stamp on tickets.</p>
          <div className="swatches" role="radiogroup" aria-label="Brand colour">
            {SWATCHES.map((c) => (
              <button key={c} role="radio" aria-checked={biz.brand.toLowerCase() === c.toLowerCase()} aria-label={c} className="sw" style={{ background: c }} onClick={() => set({ brand: c })} />
            ))}
            <label className="sw sw-custom" aria-label="Custom colour">
              <input type="color" value={biz.brand} onChange={(e) => set({ brand: e.target.value })} />+
            </label>
          </div>
          <label className="field">
            <span>Business name</span>
            <input
              value={nameDraft}
              aria-invalid={!nameDraft.trim()}
              aria-describedby={!nameDraft.trim() ? 'e-bizname' : undefined}
              onChange={(e) => {
                setNameDraft(e.target.value);
                if (e.target.value.trim()) set({ name: e.target.value });
              }}
            />
            {!nameDraft.trim() && <em className="err" id="e-bizname">Your business needs a name. Clients see it at the top of your page.</em>}
          </label>
          <div className="preview-mini" style={brandVars(biz.brand)}>
            <span className="slot is-on">10:45<small>am</small></span>
            <span className="btn btn-primary btn-sm">Book 10:45 am</span>
          </div>
        </section>

        <section className="card">
          <h2 className="mini-h">Bookings</h2>
          <Toggle checked={biz.autoConfirm} onChange={(v) => set({ autoConfirm: v })} label="Confirm bookings automatically" />
          <p className="fine">{biz.autoConfirm ? 'Clients get a confirmed ticket straight away.' : 'New bookings wait in Requests until you confirm them.'}</p>
        </section>

        <section className="card span2">
          <h2 className="mini-h">Services</h2>
          <div className="svc-edit">
            <div className="svc-edit-head" aria-hidden="true">
              <span>Name</span><span>Length</span><span>Price (GH₵)</span><span />
            </div>
            {biz.services.map((s, i) => (
              <div key={s.id} className="svc-edit-row">
                <input aria-label="Service name" value={s.name} onChange={(e) => set({ services: biz.services.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                <select aria-label="Length" value={s.mins} onChange={(e) => set({ services: biz.services.map((x, j) => (j === i ? { ...x, mins: +e.target.value } : x)) })}>
                  {[...new Set([15, 20, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 210, 240, 300, s.mins])].sort((a, b) => a - b).map((m) => (
                    <option key={m} value={m}>{durStr(m)}</option>
                  ))}
                </select>
                <input aria-label="Price" inputMode="numeric" value={s.price} onChange={(e) => set({ services: biz.services.map((x, j) => (j === i ? { ...x, price: +e.target.value.replace(/\D/g, '') || 0 } : x)) })} />
                <button className="icon-btn" aria-label={`Remove ${s.name}`} disabled={biz.services.length < 2} onClick={() => removeService(i)}>
                  <IconX size={18} />
                </button>
              </div>
            ))}
          </div>
          <button className="btn btn-soft btn-sm" onClick={() => set({ services: [...biz.services, { id: `s${Date.now()}`, name: 'New service', mins: 30, price: 50 }] })}>
            <IconPlus size={16} /> Add a service
          </button>
        </section>

        <section className="card span2">
          <h2 className="mini-h">Opening hours</h2>
          <div className="hours-edit">
            {order.map((d) => {
              const h = biz.hours[d];
              return (
                <div key={d} className="hours-row">
                  <Toggle checked={!!h} onChange={(v) => set({ hours: { ...biz.hours, [d]: v ? [540, 1080] : null } })} label={WEEKDAYS[d]} />
                  {h ? (
                    <div className="hours-sel">
                      <select aria-label={`${WEEKDAYS[d]} opens`} value={h[0]} onChange={(e) => set({ hours: { ...biz.hours, [d]: [+e.target.value, Math.max(+e.target.value + 60, h[1])] } })}>
                        {times.map((t) => <option key={t} value={t}>{clockStr(t)}</option>)}
                      </select>
                      <span>to</span>
                      <select aria-label={`${WEEKDAYS[d]} closes`} value={h[1]} onChange={(e) => set({ hours: { ...biz.hours, [d]: [h[0], +e.target.value] } })}>
                        {times.filter((t) => t > h[0]).map((t) => <option key={t} value={t}>{clockStr(t)}</option>)}
                      </select>
                    </div>
                  ) : (
                    <span className="fine">Closed</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="card span2 danger-zone">
          <h2 className="mini-h">Demo data</h2>
          <p className="fine">Puts back the sample businesses and bookings. Anything you booked or changed is cleared.</p>
          {confirmReset ? (
            <div className="row2">
              <button className="btn btn-danger" onClick={() => { resetDemo(); setConfirmReset(false); toast('Demo data reset', 'ok'); }}>Reset demo data</button>
              <button className="btn btn-soft" onClick={() => setConfirmReset(false)}>Keep my changes</button>
            </div>
          ) : (
            <button className="btn btn-ghost" onClick={() => setConfirmReset(true)}>Reset demo data</button>
          )}
        </section>
      </div>
    </div>
  );
}

function AddBooking({ open, onClose, biz, day, onAdded }: { open: boolean; onClose: () => void; biz: Business; day: number; onAdded: (b: Booking) => void }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [svcId, setSvcId] = useState(biz.services[0].id);
  const [staffId, setStaffId] = useState(biz.staff[0].id);
  const [d, setD] = useState(day);
  const [t, setT] = useState<number | ''>('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setSvcId(biz.services[0].id);
      setStaffId(biz.staff[0].id);
      setD(Math.max(day, dayStart(Date.now()).getTime()));
      setT('');
      setName('');
      setPhone('');
    }
  }, [open, biz.slug]);
  const svc = biz.services.find((s) => s.id === svcId) || biz.services[0];
  const slots = slotsFor(biz, svc, staffId, d, store.bookings, Date.now() - 20 * 60000);
  const days = Array.from({ length: 14 }, (_, i) => addDays(dayStart(Date.now()).getTime(), i));
  const pd = nationalDigits(phone);
  const phoneBad = pd.length > 0 && pd.length !== 9;
  // Smart default: the earliest free time is preselected; the owner can change it.
  useEffect(() => {
    if (open && t === '' && slots.length) setT(slots[0].start);
  }, [open, svcId, staffId, d, slots.length]);
  const ok = name.trim().length > 1 && t !== '' && !phoneBad;
  return (
    <Sheet open={open} onClose={onClose} title="Add a booking">
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok || busy) return;
          setBusy(true);
          // A submit gets a disabled button with a spinner and status text, never a skeleton.
          setTimeout(() => {
          setBusy(false);
          const digits = nationalDigits(phone);
          const b = addBooking({ biz: biz.slug, serviceId: svc.id, staffId, start: t as number, end: (t as number) + svc.mins * 60000, client: name.trim(), phone: digits ? `233${digits}` : biz.phone, status: 'confirmed', source: 'walkin' });
          toast(`Added ${b.client} at ${timeStr(b.start)}`, 'ok');
          onAdded(b);
          onClose();
          }, 500);
        }}
      >
        <p className="fine">For walk-ins and bookings that came by phone.</p>
        <label className="field">
          <span>Client name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>Phone <i>(optional)</i></span>
          <div className="phone-in">
            <span className="cc" aria-hidden="true">+233</span>
            <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(formatPhone(e.target.value) || e.target.value)} placeholder="024 123 4567" aria-invalid={phoneBad} />
          </div>
          {phoneBad && <em className="err">That number looks short. Ghana numbers have 10 digits, like 024 123 4567.</em>}
        </label>
        <div className="row2">
          <label className="field">
            <span>Service</span>
            <select value={svcId} onChange={(e) => { setSvcId(e.target.value); setT(''); }}>
              {biz.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>With</span>
            <select value={staffId} onChange={(e) => { setStaffId(e.target.value); setT(''); }}>
              {biz.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>
        <div className="row2">
          <label className="field">
            <span>Day</span>
            <select value={d} onChange={(e) => { setD(+e.target.value); setT(''); }}>
              {days.map((x) => <option key={x} value={x}>{relDay(x)} {new Date(x).getDate()} {MONTHS[new Date(x).getMonth()]}{biz.hours[new Date(x).getDay()] ? '' : ' (closed)'}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Time</span>
            <select value={t} onChange={(e) => setT(+e.target.value)} disabled={!slots.length}>
              <option value="">{slots.length ? 'Pick a time' : 'No free times'}</option>
              {slots.map((s) => <option key={s.start} value={s.start}>{timeStr(s.start)}</option>)}
            </select>
          </label>
        </div>
        <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={!ok || busy} aria-busy={busy}>
          {busy && <span className="spin" aria-hidden="true" />}
          {busy ? 'Adding booking…' : 'Add booking'}
        </button>
      </form>
    </Sheet>
  );
}
