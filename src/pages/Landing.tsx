import React, { useEffect, useRef, useState } from 'react';
import { useParallax } from '../lib/parallax';
import { qrPath } from '../lib/qr';
import { RevealText } from '../components/RevealText';
import { PHOTOS } from '../photos';
import { brandVars } from '../lib/color';
import { BUSINESSES, dayStart } from '../data';
import { useStore, getBusiness } from '../lib/store';
import { Ticket } from '../components/Ticket';
import { WeekGrid } from './Schedule';
import { addDays, openState } from '../lib/time';
import { TradeMark, IconChat, IconCamera, IconNote, IconShare, IconCalendar, IconQr } from '../components/Icons';
import { SALES_WHATSAPP, SALES_INSTAGRAM, TESTIMONIALS, SHOW_PLACEHOLDERS } from '../config';
import { HeroStory } from './HeroStory';
import { LandingNav, goTo } from '../components/LandingNav';
import { useResource } from '../lib/load';
import { LoadingRegion, SkeletonFrame, LoadError, BizCardSkeleton } from '../components/Skeleton';

function Feature({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <li className="sq-feat">
      <h3>{title}</h3>
      <p>{typeof children === 'string' ? <RevealText text={children} /> : children}</p>
    </li>
  );
}

// Giant outlined word that slides sideways behind a section as it scrolls past.
// With `bulb`, the word is lit like an old shop sign with a dying bulb: most letters
// glow steadily, one stutters, and one has nearly given out.
const BULB_FX: Record<number, string> = { 2: 'is-stutter', 5: 'is-dying' };
const PxWord = ({ children, reverse, bulb }: { children: string; reverse?: boolean; bulb?: boolean }) => (
  <span className={`px-word${reverse ? ' is-rev' : ''}${bulb ? ' is-bulb' : ''}`} aria-hidden="true">
    {bulb ? [...children].map((c, i) => <span key={i} className={`bulb ${BULB_FX[i] || ''}`}>{c}</span>) : children}
  </span>
);

function Section({ sid, id, label, title, art, children, flip, word, bulb }: { sid: string; id: string; label: string; title: string; art: React.ReactNode; children: React.ReactNode; flip?: boolean; word: string; bulb?: boolean }) {
  return (
    <section id={sid} data-px className={`sq-sec${flip ? ' is-flip' : ''}`} aria-labelledby={id}>
      <PxWord reverse={flip} bulb={bulb}>{word}</PxWord>
      <div className="sq-sec-head">
        <p className="sq-label">{label}</p>
        <h2 id={id} className="sq-h2"><RevealText text={title} /></h2>
      </div>
      <div className="sq-sec-body">
        <div className="sq-art">{art}</div>
        <ul className="sq-feats">{children}</ul>
      </div>
    </section>
  );
}

const CTA_LABEL = 'Get your booking page';
const WA_HREF = SALES_WHATSAPP ? `https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent('Hi, I want a booking link for my business.')}` : undefined;

// The one main action. Opens WhatsApp to you once SALES_WHATSAPP is set; until then it
// scrolls to the setup section, where the placeholder shows what is missing.
function MainCta({ className = 'sq-btn sq-btn-white sq-btn-lg' }: { className?: string }) {
  return WA_HREF ? (
    <a href={WA_HREF} target="_blank" rel="noreferrer" className={className}>{CTA_LABEL}</a>
  ) : (
    <button className={className} onClick={() => goTo('pricing')}>{CTA_LABEL}</button>
  );
}

const TRUST = ['Built in Accra for Ghanaian shops', 'Clients book in under a minute', 'No app for your clients', 'Set up for you'];

const PAINS = [
  { pain: '“You free tomorrow?” all day', fix: 'Clients see your free times and book themselves, so you stop replying mid-cut.' },
  { pain: 'Two clients, one chair', fix: 'Taken times disappear and each booking is checked again before it saves. No double bookings.' },
  { pain: 'Clients who never show', fix: 'One-tap WhatsApp reminders, and no-shows marked on each booking.' },
];

// Places the booking link works. `logo` takes an official logo file from each brand's
// press or brand-resources page (drop it in src/assets and import it here); until then a
// plain generic icon stands in.
const WORKS_WITH: { name: string; logo?: string; icon: React.ReactNode }[] = [
  { name: 'WhatsApp', icon: <IconChat size={22} /> },
  { name: 'Instagram', icon: <IconCamera size={22} /> },
  { name: 'TikTok', icon: <IconNote size={22} /> },
  { name: 'Facebook', icon: <IconShare size={22} /> },
  { name: 'Google Calendar', icon: <IconCalendar size={22} /> },
  { name: 'QR codes', icon: <IconQr size={22} /> },
];

// The "Works with" row scrolls sideways on a loop. The list is drawn twice so the loop is
// seamless; the copy is hidden from screen readers. It pauses on hover and stays still
// for reduced motion.
function WorksWith() {
  const row = (copy: boolean) => (
    <ul className="sq-marquee-row" aria-hidden={copy || undefined}>
      {WORKS_WITH.map((w) => (
        <li key={w.name}>
          {w.logo ? <img src={w.logo} alt="" height={22} /> : <span className="sq-works-ic">{w.icon}</span>}
          {w.name}
        </li>
      ))}
    </ul>
  );
  return (
    <div className="sq-works">
      <p className="sq-label" id="works-label">Share your link on</p>
      <div className="sq-marquee" role="group" aria-labelledby="works-label">
        <div className="sq-marquee-track">
          {row(false)}
          {row(true)}
        </div>
      </div>
    </div>
  );
}

const SETUP_STEPS = [
  { t: 'Send us your price list and opening hours', d: 'A photo of your price board on WhatsApp is enough.' },
  { t: 'We build your booking page', d: 'Your services, prices, staff and hours, in your colours.' },
  { t: 'Share your link', d: 'We help you add it to your Instagram bio, WhatsApp auto-replies and a QR sticker.' },
];

const FAQS = [
  { q: 'Does it sync with my calendar?', a: 'Your Slotted dashboard is your calendar, with every booking and walk-in in one week view. Clients can add their booking to Google Calendar from their ticket.' },
  { q: 'Can clients cancel? Do you take deposits?', a: 'Clients can cancel from their booking ticket, and the time opens up again. Slotted does not take deposits or payments; clients pay you at the shop.' },
  { q: 'How long does setup take?', a: 'We set everything up for you. Once we have your price list and opening hours, your page is usually ready the same week.' },
  { q: 'Do my clients need an app or an account?', a: 'No. They open your link, pick a service and a time, and enter their name and phone number. It works on any phone.' },
  { q: 'What if two people try to book the same time?', a: 'Only free times are shown, and each booking is checked again just before it is saved. If someone got there first, the second person is told and picks another time.' },
  { q: 'Do I have to use WhatsApp?', a: 'No, but it helps. Clients leave a phone number, and you can confirm or remind them on WhatsApp with one tap.' },
  { q: 'How does billing work?', a: 'We are setting up shops one by one for now. You get a simple monthly price on WhatsApp before anything is set up, and nothing is charged until you agree.' },
  { q: 'Can I stop any time?', a: 'Yes. Message us and we switch your page off.' },
];

const LINK_QR = qrPath('https://slotted.app/kofi-cuts');

export function Landing() {
  const store = useStore();
  // Black by default; white mode is remembered on this device.
  const [light, setLight] = useState(() => {
    try {
      return localStorage.getItem('slotted-landing-mode') !== 'dark';
    } catch {
      return true;
    }
  });
  const toggleMode = () => setLight((l) => !l);
  useEffect(() => {
    try {
      localStorage.setItem('slotted-landing-mode', light ? 'light' : 'dark');
    } catch {}
  }, [light]);
  const kofi = getBusiness('kofi-cuts', store)!;
  const dir = useResource('directory');
  const pageRef = useRef<HTMLDivElement>(null);
  // Re-scan once the examples grid has loaded so its cards get parallax too.
  useParallax(pageRef, [dir.state]);
  const today = dayStart(Date.now()).getTime();
  const tomorrow = addDays(today, 1) + (14 * 60 + 30) * 60000;

  return (
    <div className={`sq${light ? ' is-light' : ''}`} ref={pageRef}>
      <LandingNav light={light} onToggle={toggleMode} cta={{ href: WA_HREF, label: CTA_LABEL }} />

      <HeroStory
        biz={kofi}
        bookings={store.bookings.filter((b) => b.biz === 'kofi-cuts' && b.status !== 'cancelled')}
        copy={
          <>
            <p className="sq-label">
              For barbers, braiders and nail techs
            </p>
            <h1 className="sq-h1">
              <span>Clients book themselves</span>
              <span>while you work</span>
            </h1>
            <p className="sq-lede">
              Put one booking link in your Instagram bio and WhatsApp. Clients pick a free time in under a minute, with no app and no back-and-forth.
            </p>
            <div className="sq-ctas">
              <MainCta />
              <a href="#kofi-cuts" className="sq-btn sq-btn-ghost sq-btn-lg">Try a sample booking</a>
            </div>
            <p className="sq-fine">No app for your clients. We set it up for you.</p>
          </>
        }
      />

      <ul className="sq-trust" aria-label="Why Slotted">
        {TRUST.map((t) => <li key={t}>{t}</li>)}
      </ul>

      <section id="problem" className="sq-sec sq-problem" aria-labelledby="s-problem">
        <div className="sq-sec-head">
          <p className="sq-label">The problem</p>
          <h2 id="s-problem" className="sq-h2"><RevealText text="Less time on WhatsApp, more time working" /></h2>
        </div>
        <ul className="sq-pains">
          {PAINS.map((p) => (
            <li key={p.pain} className="sq-pain">
              <h3>{p.pain}</h3>
              <p>{p.fix}</p>
            </li>
          ))}
        </ul>
      </section>

      <Section
        sid="how"
        word="One link"
        id="s-channels"
        label="Step 1"
        title="Share one link everywhere"
        art={
          <div className="sq-onelink" aria-hidden="true">
            <div className="sq-onelink-head">
              <b>Kofi Cuts</b>
              <span>Scan to book</span>
            </div>
            <svg className="sq-onelink-qr" viewBox={`-1 -1 ${LINK_QR.n + 2} ${LINK_QR.n + 2}`} shapeRendering="crispEdges">
              <path d={LINK_QR.d} fill="#16203a" />
            </svg>
            <p className="sq-onelink-url">slotted.app/<b>kofi-cuts</b></p>
          </div>
        }
      >
        <Feature title="Instagram bio">Followers book straight from your profile.</Feature>
        <Feature title="WhatsApp auto-reply">Every new chat gets the link, so you stop typing out free times.</Feature>
        <Feature title="QR sticker on your door">Walk-ins scan it and book their next visit.</Feature>
      </Section>

      <Section
        sid="clients"
        word="1 minute"
        bulb
        id="s-clients"
        label="Step 2"
        title="Clients book in under a minute"
        flip
        art={
          <div className="sq-ticket">
            <Ticket bizName="Adjoa's Braid Studio" brand="#D94F8A" service="Cornrows" staff="Selasi" start={tomorrow} end={tomorrow + 90 * 60000} client="Efua Boateng" code="R4T8KD" status="confirmed" />
          </div>
        }
      >
        <Feature title="Only free times">Clients see real openings for each worker, so nobody gets double booked.</Feature>
        <Feature title="No app, no account">A name and a WhatsApp number is all it takes. Works on any phone.</Feature>
        <Feature title="A ticket they keep">Every booking ends with a ticket they can add to their calendar or send to you on WhatsApp.</Feature>
      </Section>

      <Section
        sid="owners"
        word="Your week"
        id="s-owners"
        label="Step 3"
        title="Run your week from one screen"
        art={
          <div className="sq-shot" inert>
            <WeekGrid biz={kofi} days={[today, addDays(today, 1), addDays(today, 2)]} bookings={store.bookings.filter((b) => b.biz === 'kofi-cuts' && b.status !== 'cancelled')} now={Date.now()} fresh={[]} onPick={() => {}} />
          </div>
        }
      >
        <Feature title="A colour for each worker">See who is busy and who is free at a glance, across the whole week.</Feature>
        <Feature title="Confirm with one tap">Accept new requests, send a WhatsApp reminder or mark a no-show from the booking itself.</Feature>
        <Feature title="Walk-ins too">Add phone and walk-in bookings so your calendar stays the single source of truth.</Feature>
      </Section>

      <WorksWith />

      <section id="examples" data-px className="sq-sec" aria-labelledby="s-demos">
        <PxWord reverse>Any trade</PxWord>
        <div className="sq-sec-head">
          <p className="sq-label">Use cases</p>
          <h2 id="s-demos" className="sq-h2"><RevealText text="Built for barbers to lash techs" /></h2>
        </div>
        <LoadingRegion loading={dir.state === 'loading'} label="Loading sample businesses">
        {dir.state === 'error' ? (
          <LoadError title="Couldn't load the sample businesses" message="Check your internet connection and try again." onRetry={dir.retry} />
        ) : dir.state === 'loading' ? (
          <div className="sq-demos">
            <SkeletonFrame visible={dir.showSkeleton}>
              {BUSINESSES.map((b) => <BizCardSkeleton key={b.slug} />)}
            </SkeletonFrame>
          </div>
        ) : BUSINESSES.length === 0 ? (
          <p className="sq-empty">No sample businesses to show yet.</p>
        ) : (
        <div className="sq-demos">
          {BUSINESSES.map((b0) => {
            const b = getBusiness(b0.slug, store)!;
            const o = openState(b);
            return (
              <a key={b.slug} className="sq-demo" href={`#${b.slug}`} style={brandVars(b.brand)}>
                {PHOTOS[b.slug] ? (
                  <span className="sq-demo-art has-photo">
                    <img src={PHOTOS[b.slug].src} alt={PHOTOS[b.slug].alt} loading="lazy" decoding="async" />
                  </span>
                ) : (
                  <span className="sq-demo-art">
                    <TradeMark trade={b.trade} size={64} />
                  </span>
                )}
                <b>{b.name}</b>
                <span>{b.tradeLabel}, {b.area}</span>
                <small className={o.open ? 'is-open' : ''}>{o.text}</small>
              </a>
            );
          })}
        </div>
        )}
        </LoadingRegion>
      </section>

      <section id="pricing" className="sq-sec sq-setup" aria-labelledby="s-pricing">
        <div className="sq-sec-head">
          <p className="sq-label">Pricing</p>
          <h2 id="s-pricing" className="sq-h2"><RevealText text="Simple pricing, set up for you" /></h2>
          <p className="sq-lede">We are onboarding shops one at a time. Tell us about your business on WhatsApp and we will quote a simple monthly price before anything is set up.</p>
        </div>
        <div className="sq-setup-body">
          <ol className="sq-setup-steps">
            {SETUP_STEPS.map((st) => (
              <li key={st.t}>
                <h3>{st.t}</h3>
                <p>{st.d}</p>
              </li>
            ))}
          </ol>
          <div className="sq-setup-card">
            <h3>Done-for-you setup</h3>
            <ul>
              <li>Your booking page with services, prices and staff</li>
              <li>Owner dashboard with your week on one screen</li>
              <li>QR sticker for your door or mirror</li>
              <li>Help adding the link to Instagram and WhatsApp</li>
            </ul>
            <p className="sq-setup-price">Price on WhatsApp, before setup</p>
            {WA_HREF ? (
              <a href={WA_HREF} target="_blank" rel="noreferrer" className="sq-btn sq-btn-white sq-btn-lg">Message us on WhatsApp</a>
            ) : SHOW_PLACEHOLDERS ? (
              <span className="sq-placeholder sq-placeholder-btn">Your WhatsApp button goes here (set SALES_WHATSAPP)</span>
            ) : null}
          </div>
        </div>
      </section>

      {(TESTIMONIALS.length > 0 || SHOW_PLACEHOLDERS) && (
        <section id="stories" className="sq-sec" aria-labelledby="s-stories">
          <div className="sq-sec-head">
            <p className="sq-label">Testimonials</p>
            <h2 id="s-stories" className="sq-h2"><RevealText text="What shop owners say" /></h2>
          </div>
          <ul className="sq-quotes">
            {TESTIMONIALS.length > 0
              ? TESTIMONIALS.map((t) => (
                  <li key={t.name} className="sq-quote">
                    <blockquote>{t.quote}</blockquote>
                    {t.result && <p className="sq-quote-result">{t.result}</p>}
                    <p className="sq-quote-by"><b>{t.name}</b>, {t.shop}</p>
                  </li>
                ))
              : [1].map((n) => (
                  <li key={n} className="sq-quote sq-placeholder">
                    <p>Real quotes from shop owners go here: their name, their shop and one result, such as fewer no-shows or less time on WhatsApp.</p>
                  </li>
                ))}
          </ul>
        </section>
      )}

      <section id="faq" className="sq-sec sq-faq" aria-labelledby="s-faq">
        <div className="sq-sec-head">
          <p className="sq-label">FAQ</p>
          <h2 id="s-faq" className="sq-h2"><RevealText text="Questions, answered" /></h2>
        </div>
        <div className="sq-faq-list">
          {FAQS.map((f) => (
            <details key={f.q} className="sq-faq-item">
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="sq-final" data-px>
        <PxWord>Slotted</PxWord>
        <p className="sq-label">Get started</p>
        <h2 className="sq-h2"><RevealText text="Let clients book themselves" /></h2>
        <p className="sq-lede"><RevealText text="Send us your price list and opening hours. Clients start booking themselves, and you get your evenings back." /></p>
        <div className="sq-ctas">
          <MainCta />
          <a href="#dashboard" className="sq-btn sq-btn-ghost sq-btn-lg">See the owner dashboard</a>
        </div>
      </section>


      <footer className="sq-foot">
        <div className="sq-foot-top">
          <span className="sq-logo">Slotted</span>
          <nav aria-label="Footer">
            <ul>
              <li>{WA_HREF ? <a href={WA_HREF} target="_blank" rel="noreferrer">WhatsApp</a> : SHOW_PLACEHOLDERS ? <span className="sq-placeholder-text">WhatsApp link</span> : null}</li>
              <li>{SALES_INSTAGRAM ? <a href={`https://instagram.com/${SALES_INSTAGRAM}`} target="_blank" rel="noreferrer">Instagram</a> : SHOW_PLACEHOLDERS ? <span className="sq-placeholder-text">Instagram link</span> : null}</li>
              <li>{SHOW_PLACEHOLDERS && <span className="sq-placeholder-text">Terms</span>}</li>
              <li>{SHOW_PLACEHOLDERS && <span className="sq-placeholder-text">Privacy</span>}</li>
              <li><a href="#dashboard">Owner dashboard</a></li>
            </ul>
          </nav>
        </div>
        <p>This is a demo with sample businesses and bookings. No real appointments are made.</p>
      </footer>
    </div>
  );
}
