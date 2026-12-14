// Rose's Insights tab: how the business is doing, in a few numbers and small charts.
import { useMemo, useState } from 'react';
import type { Booking } from '../data';
import { waLink } from '../lib/time';
import { PERIODS, change, groupColour, summarise, type Bar, type Period, type Row } from './summarise';

const ghs = (n: number) => `GH₵${Math.round(n).toLocaleString('en-GB')}`;
const fmt = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(ms);
const pct = (n: number) => `${Math.round(n * 100)}%`;

export default function Insights({ bookings, now }: { bookings: Booking[]; now: number }) {
  const [period, setPeriod] = useState<Period>('month');
  const s = useMemo(() => summarise(bookings, period, now), [bookings, period, now]);
  const p = PERIODS[period];
  const delta = change(s.earned, s.prevEarned);
  const svcTotal = s.services.reduce((n, r) => n + r.earned, 0);

  return (
    <div className="ins">
      <div className="ins-periods" role="radiogroup" aria-label="Period">
        {(Object.keys(PERIODS) as Period[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={period === k} onClick={() => setPeriod(k)}>
            {k === 'week' ? '7 days' : k === 'month' ? '4 weeks' : '12 weeks'}
          </button>
        ))}
      </div>

      <section className="ins-hero" aria-labelledby="ins-earned">
        <p className="ins-kicker" id="ins-earned">Earned, {p.label.toLowerCase()}</p>
        <p className="ins-big">{ghs(s.earned)}</p>
        {delta ? (
          <p className="ins-sub">
            <span className={`ins-delta ${delta.startsWith('−') ? 'down' : 'up'}`}>{delta.replace(' on', '')}</span> on {p.prev}
          </p>
        ) : null}
        {s.aheadCount ? (
          <p className="ins-ahead">
            <span>Booked ahead</span>
            <strong>{ghs(s.aheadValue)}</strong>
            <span className="ins-meta">{s.aheadCount} confirmed {s.aheadCount === 1 ? 'visit' : 'visits'}</span>
          </p>
        ) : null}
      </section>

      <dl className="ins-tiles">
        <div><dt>Done</dt><dd>{s.done}</dd></div>
        <div><dt>No-shows</dt><dd>{s.noshowRate == null ? '—' : pct(s.noshowRate)}</dd></div>
        <div><dt>Cancelled</dt><dd>{s.cancelled}</dd></div>
      </dl>

      {s.done === 0 ? (
        <p className="mine-empty">No completed appointments in the {p.label.toLowerCase()} yet. Mark visits as Done in Upcoming and they’ll show here.</p>
      ) : (
        <>
          <section className="ins-block" aria-labelledby="ins-trend">
            <div className="ins-head">
              <h2 id="ins-trend">Earnings {period === 'week' ? 'by day' : 'by week'}</h2>
              <p className="ins-legend" aria-hidden="true"><i className="cur" />This period <i className="prev" />Before</p>
            </div>
            <Bars bars={s.bars} daily={period === 'week'} />
          </section>

          <section className="ins-block" aria-labelledby="ins-svc">
            <div className="ins-head"><h2 id="ins-svc">Services</h2></div>
            <div className="ins-mix" aria-hidden="true">
              {s.services.map((r) => (
                <span key={r.label} style={{ flexGrow: r.earned / svcTotal, background: groupColour(r.label) }} />
              ))}
            </div>
            <ul className="ins-rows">
              {s.services.map((r) => (
                <li key={r.label}>
                  <span className="ins-dot" style={{ background: groupColour(r.label) }} aria-hidden="true" />
                  <span className="ins-name">{r.label}</span>
                  <span className="ins-meta">{r.count} done</span>
                  <span className="ins-num">{ghs(r.earned)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="ins-block" aria-labelledby="ins-days">
            <div className="ins-head"><h2 id="ins-days">Busiest days</h2></div>
            <Days rows={s.weekdays} />
          </section>

          <section className="ins-block" aria-labelledby="ins-clients">
            <div className="ins-head"><h2 id="ins-clients">Clients</h2></div>
            <dl className="ins-tiles two">
              <div><dt>New</dt><dd>{s.newClients}</dd></div>
              <div><dt>Coming back</dt><dd>{s.returning}</dd></div>
            </dl>
            {s.regulars.length ? (
              <ul className="ins-regulars" aria-label="Regulars this period">
                {s.regulars.map((r) => (
                  <li key={r.phone || r.client}>
                    <div>
                      <p className="ins-name">{r.client}</p>
                      <p className="ins-meta">{r.visits} visits · {ghs(r.earned)}</p>
                    </div>
                    {r.phone ? (
                      <a className="mine-btn quiet" href={waLink(r.phone, `Hi ${r.client.split(' ')[0]}, this is Rose from Nails Voyage. Thank you for coming back!`)} target="_blank" rel="noreferrer">
                        Say thanks
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </>
      )}

      {s.requests ? (
        <section className="ins-block" aria-labelledby="ins-req">
          <div className="ins-head"><h2 id="ins-req">Online requests</h2></div>
          <div className="ins-meter" aria-hidden="true"><span style={{ width: pct(s.accepted / s.requests) }} /></div>
          <p className="ins-meta ins-req">
            <strong>{pct(s.accepted / s.requests)}</strong> of {s.requests} went ahead · {s.turnedDown} cancelled or declined
          </p>
        </section>
      ) : null}
    </div>
  );
}

// Earnings per day or week: this period in blue, the same slot one period earlier in pale blue beside it.
// Tap a pair to read it; the best one is read out to start with.
function Bars({ bars, daily }: { bars: Bar[]; daily: boolean }) {
  const [pick, setPick] = useState<number | null>(null);
  const W = 320, H = 140, top = 8, base = H - 22;
  const max = Math.max(1, ...bars.map((b) => Math.max(b.earned, b.prevEarned)));
  const slot = W / bars.length;
  const gap = 2;
  const bw = Math.max(4, Math.min(22, (slot - 10) / 2));
  const best = bars.reduce((bi, b, i) => (b.earned > bars[bi].earned ? i : bi), 0);
  const label = (b: Bar) => (daily ? fmt(b.from, { weekday: 'short' }) : fmt(b.from, { day: 'numeric', month: 'short' }));
  const showX = (i: number) => bars.length <= 7 || i === 0 || i === bars.length - 1 || i === Math.floor(bars.length / 2);
  const shown = pick ?? best;
  const sb = bars[shown];
  const col = (x: number, v: number, cls: string) => {
    const h = v ? Math.max(3, ((base - top) * v) / max) : 0;
    if (!h) return null;
    const y = base - h, r = Math.min(3, bw / 2, h);
    return <path className={cls} d={`M${x},${base} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${base} Z`} />;
  };
  return (
    <>
      <p className="ins-readout" aria-live="polite">
        <span>{daily ? fmt(sb.from, { weekday: 'long', day: 'numeric', month: 'short' }) : `Week of ${label(sb)}`}</span>
        <strong>{ghs(sb.earned)}</strong>
        <span className="ins-meta">{sb.visits} {sb.visits === 1 ? 'visit' : 'visits'} · before {ghs(sb.prevEarned)}</span>
      </p>
      <svg className="ins-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Earnings ${daily ? 'by day' : 'by week'}, this period and the one before`}>
        {[0.5, 1].map((f) => <line key={f} x1="0" x2={W} y1={base - (base - top) * f} y2={base - (base - top) * f} className="ins-grid" />)}
        <line x1="0" x2={W} y1={base + 0.5} y2={base + 0.5} className="ins-axis" />
        {bars.map((b, i) => {
          const x0 = i * slot + (slot - (bw * 2 + gap)) / 2;
          return (
            <g key={b.from} className={`ins-bar${i === shown ? ' on' : ''}`} onClick={() => setPick(i)}>
              <rect x={i * slot} y={0} width={slot} height={H} className="ins-hit" />
              {col(x0, b.prevEarned, 'prev')}
              {col(x0 + bw + gap, b.earned, 'cur')}
              {showX(i) ? <text x={i * slot + slot / 2} y={H - 6} textAnchor="middle" className="ins-x">{label(b)}</text> : null}
            </g>
          );
        })}
      </svg>
      <table className="mine-sr">
        <caption>Earnings {daily ? 'by day' : 'by week'}</caption>
        <thead><tr><th>{daily ? 'Day' : 'Week of'}</th><th>This period</th><th>Before</th></tr></thead>
        <tbody>
          {bars.map((b) => (
            <tr key={b.from}><th scope="row">{label(b)}</th><td>{ghs(b.earned)}</td><td>{ghs(b.prevEarned)}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Days({ rows }: { rows: Row[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="ins-days">
      {rows.map((r) => (
        <li key={r.label} className={r.count === max ? 'is-top' : ''}>
          <span className="ins-col" aria-hidden="true"><span style={{ height: `${(r.count / max) * 100}%` }} /></span>
          <strong>{r.count}</strong>
          <span className="ins-meta">{r.label}</span>
        </li>
      ))}
    </ul>
  );
}
