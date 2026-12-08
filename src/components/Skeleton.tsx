import React from 'react';

// Reusable skeleton building blocks.
//
// Every skeleton below reuses the *same layout classes* as the component it stands in
// for (biz-head, svc-btn, wk-head, req, ticket-main…), and every line of text is a
// <SkText> that is exactly one line tall in that element's own font (CSS `1lh`).
// That is what keeps the loaded view from jumping: the boxes are already the right size.
//
// All shapes are decorative (aria-hidden). The loading container carries aria-busy and a
// polite live message instead.

export function Bone({ w, h, r, className = '', style }: { w?: number | string; h?: number | string; r?: number | string; className?: string; style?: React.CSSProperties }) {
  return <span aria-hidden="true" className={`sk ${className}`} style={{ width: w, height: h, borderRadius: r, ...style }} />;
}

// One line of text in the surrounding font: full line height, shorter visible bar.
export function SkText({ w = '100%', className = '' }: { w?: number | string; className?: string }) {
  return <span aria-hidden="true" className={`sk-text ${className}`} style={{ width: w }} />;
}

export function LoadingRegion({ loading, label, children, className = '' }: { loading: boolean; label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className} aria-busy={loading}>
      <p className="sr" role="status" aria-live="polite">
        {loading ? label : ''}
      </p>
      {children}
    </div>
  );
}

// Holds the skeleton's space but keeps it invisible until loading has taken 300 ms,
// so fast loads never flash.
export function SkeletonFrame({ visible, children, className = '' }: { visible: boolean; children: React.ReactNode; className?: string }) {
  return (
    <div className={`sk-frame${visible ? ' is-visible' : ''} ${className}`} aria-hidden="true">
      {children}
    </div>
  );
}

export function LoadError({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) {
  return (
    <div className="load-error" role="alert">
      <span className="load-error-icon" aria-hidden="true">!</span>
      <div>
        <h2>{title}</h2>
        <p>{message}</p>
      </div>
      <button className="btn btn-primary" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/* ---------- Client booking flow ---------- */

// The studio page (first screen of the booking flow), shape for shape: name, tagline,
// open state and area, the WhatsApp pill, then service cards with their Book pills.
export function FlowHomeSkeleton({ groups = [3, 2] }: { groups?: number[] }) {
  return (
    <>
      <main className="fl-page fl-home">
        <header className="fl-hero">
          <h1 className="fl-name"><SkText w="78%" /></h1>
          <p className="fl-tag"><SkText w={230} /></p>
          <p className="fl-meta"><SkText w={260} /></p>
          <Bone className="fl-pill" w={190} h={44} r={999} />
        </header>
        <section className="fl-sec">
          <h2 className="fl-h2"><SkText w={120} /></h2>
          {groups.map((n, g) => (
            <div key={g} className="fl-group">
              <h3 className="fl-h3"><SkText w={96} /></h3>
              <ul className="fl-cards">
                {Array.from({ length: n }, (_, i) => (
                  <li key={i} className="fl-card">
                    <span className="fl-card-txt">
                      <span className="fl-card-name"><SkText w={`${[62, 48, 70][i % 3]}%`} /></span>
                      <span className="fl-card-dur"><SkText w={70} /></span>
                      <span className="fl-card-price"><SkText w={64} /></span>
                    </span>
                    <Bone w={66} h={40} r={999} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </main>
      <div className="fl-bar">
        <div className="fl-bar-in">
          <span className="fl-bar-sum">
            <span><SkText w={110} /></span>
            <small><SkText w={80} /></small>
          </span>
          <Bone w={132} h={52} r={999} />
        </div>
      </div>
    </>
  );
}

// Free times for a day: rounded time pills under Morning and Afternoon.
export function SlotsSkeleton() {
  return (
    <>
      {[6, 3].map((n, g) => (
        <div key={g} className="slot-group">
          <h3><SkText w={80} /></h3>
          <div className="slot-row">
            {Array.from({ length: n }, (_, i) => (
              <Bone key={i} className="sk-slot" r={999} />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

/* ---------- Ticket page ---------- */

export function TicketSkeleton() {
  return (
    <>
      <span className="back"><SkText w={130} /></span>
      <div className="ticket-wrap sk-ticket">
        <div className="ticket">
          <div className="ticket-main">
            <div className="ticket-biz"><SkText w={120} /></div>
            <div className="ticket-time"><span className="t-hm"><SkText w={170} /></span></div>
            <div className="ticket-date"><SkText w={130} /></div>
            <dl className="ticket-meta">
              {[0, 1, 2].map((i) => (
                <div key={i}>
                  <dt><SkText w="60%" /></dt>
                  <dd><SkText w="80%" /></dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="ticket-perf" />
          <div className="ticket-stub">
            <div>
              <div className="stub-label"><SkText w={40} /></div>
              <div className="stub-val"><SkText w={120} /></div>
            </div>
            <div>
              <div className="stub-label"><SkText w={80} /></div>
              <div className="stub-val stub-code"><SkText w={70} /></div>
            </div>
            <Bone className="stamp sk-stamp" />
          </div>
        </div>
      </div>
      <div className="print-actions">
        <Bone h={44} r={12} />
        <Bone h={44} r={12} />
      </div>
    </>
  );
}

/* ---------- Owner dashboard ---------- */

export function FiltersSkeleton() {
  return (
    <div className="filters">
      {[3, 5].map((n, s) => (
        <section key={s}>
          <h3 className="mini-h"><SkText w={70} /></h3>
          {Array.from({ length: n }, (_, i) => (
            <div key={i} className="check">
              <Bone w={18} h={18} r={4} />
              <SkText w={`${[50, 70, 60, 80, 45][i % 5]}%`} />
            </div>
          ))}
        </section>
      ))}
      <section>
        <h3 className="mini-h"><SkText w={90} /></h3>
        {[0, 1].map((i) => (
          <div key={i} className="queue-sk">
            <Bone className="av av-lg sk-round" />
            <span className="q-txt"><SkText w="80%" /><SkText w="60%" /></span>
          </div>
        ))}
      </section>
    </div>
  );
}

export function WeekGridSkeleton({ days }: { days: number }) {
  const hours = 10;
  return (
    <div className={`wk${days === 1 ? ' is-day' : ''}`} style={{ ['--cols' as any]: days }}>
      <div className="wk-head">
        <div className="wk-tz"><SkText w={28} /></div>
        {Array.from({ length: days }, (_, i) => (
          <div key={i} className="wk-day">
            <span className="wk-wd"><SkText w={26} /></span>
            <Bone className="wk-n sk-round" />
          </div>
        ))}
      </div>
      <div className="wk-body">
        <div className="wk-inner" style={{ height: hours * 76 }}>
          <div className="wk-axis">
            {Array.from({ length: hours }, (_, h) => (
              <div key={h} className="wk-hour" style={{ top: h * 76 }}>
                <SkText w={34} />
              </div>
            ))}
          </div>
          {Array.from({ length: days }, (_, d) => (
            <div key={d} className="wk-col">
              {Array.from({ length: hours }, (_, h) => (
                <div key={h} className="wk-line" style={{ top: h * 76 }} />
              ))}
              {[0, 1, 2].map((k) => {
                const top = ((d * 37 + k * 211) % 560) + 12;
                return <Bone key={k} className="sk-blk" style={{ top, height: 54 + ((d + k) % 3) * 22 }} />;
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function RequestsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <ul className="req-list">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="req">
          <div className="req-when">
            <SkText w={60} />
            <b><SkText w={80} /></b>
          </div>
          <div className="req-who">
            <strong><SkText w="45%" /></strong>
            <SkText w="70%" />
            <small><SkText w="30%" /></small>
          </div>
          <div className="acts">
            <Bone w={112} h={44} r={12} />
            <Bone w={96} h={44} r={12} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function BoardSkeleton() {
  return (
    <div className="board">
      {[2, 3, 3, 1].map((n, c) => (
        <section key={c} className="bcol">
          <h3><SkText w={110} /></h3>
          <div className="bcol-list">
            {Array.from({ length: n }, (_, i) => (
              <div key={i} className="bcard">
                <div className="bcard-main">
                  <span className="bcard-when sk-pill"><SkText w={110} /></span>
                  <strong><SkText w="60%" /></strong>
                  <SkText w="50%" />
                  <span className="bcard-staff"><SkText w="35%" /></span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function CardsSkeleton({ cards = 2 }: { cards?: number }) {
  return (
    <div className="set-grid">
      {Array.from({ length: cards }, (_, i) => (
        <section key={i} className="card">
          <h2 className="mini-h"><SkText w={90} /></h2>
          <p className="fine"><SkText w="90%" /><SkText w="65%" /></p>
          <Bone h={48} r={10} />
          <Bone h={48} r={10} />
        </section>
      ))}
    </div>
  );
}
