import React, { useEffect, useRef, useState } from 'react';
import { qrPath } from '../lib/qr';
import { PHOTOS } from '../photos';
import { brandVars } from '../lib/color';
import { BUSINESSES, dayStart } from '../data';
import { useStore, getBusiness } from '../lib/store';
import { addDays, openState } from '../lib/time';
import { TradeMark, IconCalendar, IconCheck, IconWhatsApp, IconQr, IconClock, IconGrid } from '../components/Icons';
import { SALES_WHATSAPP, SALES_INSTAGRAM, TESTIMONIALS, SHOW_PLACEHOLDERS } from '../config';
import { ClientPhoneDemo } from './HeroStory';
import { HeroDashboard } from './HeroDashboard';
import { OwnerWeekCard } from './HeroArt';
import { LandingNav, goTo } from '../components/LandingNav';
import { useResource } from '../lib/load';
import { LoadingRegion, SkeletonFrame, LoadError, BizCardSkeleton } from '../components/Skeleton';

const CTA_LABEL = 'Get your booking link';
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
];

const CLIENT_POINTS = [
  { t: 'Only real free times', d: 'Your hours and services, minus anything already booked.' },
  { t: 'No app, no account', d: 'A name and a WhatsApp number is all it takes.' },
  { t: 'A ticket they keep', d: 'Every booking gets a code. Clients can add it to Google Calendar or cancel from it.' },
];

const FEATURES = [
  { Icon: IconCalendar, t: 'Day, week and month views', d: 'See the whole week at a glance, or one column per barber for today.' },
  { Icon: IconCheck, t: 'No double bookings', d: 'Every time is checked again just before it is saved, so two clients never get the same chair.' },
  { Icon: IconWhatsApp, t: 'One-tap WhatsApp', d: 'Confirm a booking or send a reminder with the message already written.' },
  { Icon: IconGrid, t: 'Your whole team', d: 'Each staff member gets their own colour. Show or hide anyone in one tap.' },
  { Icon: IconClock, t: 'Walk-ins and no-shows', d: 'Add walk-ins to the calendar and mark no-shows, so you see your real week.' },
  { Icon: IconQr, t: 'Your link and QR sticker', d: 'A share kit with your link, a QR code to print and ready-made captions.' },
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
  const today = dayStart(Date.now()).getTime();

  return (
    <div className={`sq${light ? ' is-light' : ''}`} ref={pageRef}>
      <LandingNav light={light} onToggle={toggleMode} cta={{ href: WA_HREF, label: CTA_LABEL }} />

      <section className="sq-hero" aria-labelledby="hero-h">
        <div className="sq-hero-copy">
          <h1 id="hero-h" className="sq-h1">
            <span>Get booked</span>
            <span>from your bio</span>
          </h1>
          <p className="sq-lede">One link on all your social media. Clients book a free time in under a minute, and it lands straight in your calendar.</p>
          <div className="sq-ctas">
            <MainCta />
            <a href="#kofi-cuts" className="sq-textlink">Try a sample booking</a>
          </div>
          <p className="sq-fine"><b>Built in Accra</b><b>No app for your clients</b><b>We set it up for you</b></p>
        </div>
        <figure className="pd-stage">
          <HeroDashboard biz={kofi} />
          <figcaption className="sr-only">The Slotted owner dashboard: Kofi Cuts' week of bookings by barber, with a new online booking from Ama Mensah arriving for 10:45 am.</figcaption>
        </figure>
      </section>

      <section id="how" className="sq-sec sq-how" aria-labelledby="s-how">
        <div className="sq-sec-head">
          <h2 id="s-how" className="sq-h2">How it works</h2>
        </div>
        <ol className="sq-steps">
          <li className="sq-step">
            <div className="sq-step-shot" aria-hidden="true">
              <div className="sq-onelink">
                <div className="sq-onelink-head">
                  <b>Kofi Cuts</b>
                  <span>Scan to book</span>
                </div>
                <svg className="sq-onelink-qr" viewBox={`-1 -1 ${LINK_QR.n + 2} ${LINK_QR.n + 2}`} shapeRendering="crispEdges">
                  <path d={LINK_QR.d} fill="#16203a" />
                </svg>
                <p className="sq-onelink-url">slotted.app/<b>kofi-cuts</b></p>
              </div>
            </div>
            <h3>Share one link everywhere</h3>
            <p>Put it in your Instagram bio, your WhatsApp auto-reply and on a QR sticker for your door.</p>
          </li>
          <li className="sq-step">
            <div className="sq-step-shot" aria-hidden="true">
              <div className="mini-pick">
                <div className="mini-pick-svc"><b>Skin fade</b><span>45 min · GH₵80</span></div>
                <p className="mini-pick-h">Choose a time</p>
                <div className="mini-pick-slots">
                  {['9:00', '9:45', '10:45', '11:30', '12:15', '1:00'].map((t, i) => (
                    <span key={t} className={`mini-slot${i === 2 ? ' is-on' : ''}`}>{t}<small>{i < 4 ? 'am' : 'pm'}</small></span>
                  ))}
                </div>
                <span className="mini-pick-btn">Book 10:45 am</span>
              </div>
            </div>
            <h3>Clients book in under a minute</h3>
            <p>They see only real free times and book with a name and a WhatsApp number. No app, no account.</p>
          </li>
          <li className="sq-step">
            <div className="sq-step-shot" aria-hidden="true">
              <OwnerWeekCard biz={kofi} bookings={store.bookings.filter((b) => b.biz === 'kofi-cuts' && b.status !== 'cancelled')} max={3} />
            </div>
            <h3>Run your week from one screen</h3>
            <p>Confirm, send a WhatsApp reminder or mark a no-show in one tap. Walk-ins go in too.</p>
          </li>
        </ol>
      </section>

      <section id="clients" className="sq-sec sq-split" aria-labelledby="s-clients">
        <div className="sq-split-art">
          <ClientPhoneDemo />
        </div>
        <div className="sq-split-copy">
          <h2 id="s-clients" className="sq-h2">What your clients see</h2>
          <p className="sq-lede">Your own booking page at slotted.app/your-shop, in your colours. It opens from Instagram, WhatsApp or a QR code on your door.</p>
          <ul className="sq-points">
            {CLIENT_POINTS.map((pt) => (
              <li key={pt.t}><b>{pt.t}</b><span>{pt.d}</span></li>
            ))}
          </ul>
        </div>
      </section>

      <section id="features" className="sq-sec" aria-labelledby="s-features">
        <div className="sq-sec-head">
          <h2 id="s-features" className="sq-h2">Everything to run the chair</h2>
          <p className="sq-lede">The dashboard is built for a busy shop floor: quick to read, one tap to act.</p>
        </div>
        <ul className="sq-feats">
          {FEATURES.map(({ Icon, t, d }) => (
            <li key={t} className="sq-feat">
              <Icon size={20} />
              <h3>{t}</h3>
              <p>{d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="examples" className="sq-sec" aria-labelledby="s-demos">
        <div className="sq-sec-head">
          <h2 id="s-demos" className="sq-h2">Built for barbers to lash techs</h2>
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
          <h2 id="s-pricing" className="sq-h2">Simple pricing, set up for you</h2>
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

      {TESTIMONIALS.length > 0 && (
        <section id="stories" className="sq-sec" aria-labelledby="s-stories">
          <div className="sq-sec-head">
            <h2 id="s-stories" className="sq-h2">What shop owners say</h2>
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
          <h2 id="s-faq" className="sq-h2">Questions, answered</h2>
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

      <section className="sq-final">
        <h2 className="sq-h2">Let clients book themselves</h2>
        <p className="sq-lede">Send us your price list and opening hours. Clients start booking themselves, and you get your evenings back.</p>
        <div className="sq-ctas">
          <MainCta />
          <a href="#dashboard" className="sq-textlink">Sign in</a>
        </div>
      </section>


      <footer className="sq-foot">
        <div className="sq-foot-top">
          <div className="sq-foot-brand">
            <span className="sq-logo">Slotted</span>
            <p>Online booking for barbers, braiders, and nail and lash techs.</p>
          </div>
          <nav className="sq-foot-cols" aria-label="Footer">
            <div>
              <h3>Product</h3>
              <ul>
                <li><button onClick={() => goTo('how')}>How it works</button></li>
                <li><button onClick={() => goTo('features')}>Features</button></li>
                <li><button onClick={() => goTo('pricing')}>Pricing</button></li>
                <li><button onClick={() => goTo('faq')}>FAQ</button></li>
              </ul>
            </div>
            <div>
              <h3>For shops</h3>
              <ul>
                <li><a href="#dashboard">Sign in</a></li>
                <li><a href="#kofi-cuts">Try a sample booking</a></li>
                <li><button onClick={() => goTo('examples')}>Examples</button></li>
              </ul>
            </div>
            {(WA_HREF || SALES_INSTAGRAM) && (
              <div>
                <h3>Contact</h3>
                <ul>
                  {WA_HREF && <li><a href={WA_HREF} target="_blank" rel="noreferrer">WhatsApp</a></li>}
                  {SALES_INSTAGRAM && <li><a href={`https://instagram.com/${SALES_INSTAGRAM}`} target="_blank" rel="noreferrer">Instagram</a></li>}
                </ul>
              </div>
            )}
          </nav>
        </div>
        <div className="sq-foot-bottom">
          <p>© {new Date().getFullYear()} Slotted. Made in Accra.</p>
          <p>Shops and bookings shown on this page are examples.</p>
        </div>
      </footer>
    </div>
  );
}
