import { openAuth } from '../pages/AuthCard';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFocusTrap, SwapIcon } from './UI';
import { IconSun, IconMoon } from './Icons';

// Section links scroll in place: the URL hash is the app's router, so they never change it.
export const NAV_LINKS = [
  { id: 'features', label: 'Features' },
  { id: 'pricing', label: 'Pricing' },
];

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export function goTo(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
  // Move keyboard and screen-reader focus to the section too.
  const h = el.querySelector<HTMLElement>('h2');
  if (h) {
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }
}

export function LandingNav({ light, onToggle, cta }: { light: boolean; onToggle: () => void; cta: { href?: string; label: string } }) {
  const [solid, setSolid] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const linksRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<{ x: number; w: number } | null>(null);

  // Clear at the top, solid once scrolled; tucks away while reading down, returns on the way up.
  useEffect(() => {
    let last = scrollY;
    const onScroll = () => {
      const y = scrollY;
      setSolid(y > 8);
      if (Math.abs(y - last) > 6) {
        setHidden(y > last && y > 240);
        last = y;
      }
    };
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, []);

  // Highlight the section being read.
  useEffect(() => {
    const els = NAV_LINKS.map((l) => document.getElementById(l.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: '-40% 0px -55% 0px' },
    );
    els.forEach((el) => io.observe(el));
    const top = () => scrollY < 300 && setActive(null);
    addEventListener('scroll', top, { passive: true });
    return () => {
      io.disconnect();
      removeEventListener('scroll', top);
    };
  }, []);

  // The highlight pill slides to the active link.
  useLayoutEffect(() => {
    const a = active && linksRef.current?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    setBar(a ? { x: a.offsetLeft, w: a.offsetWidth } : null);
  }, [active]);

  useFocusTrap(menuRef, open, () => setOpen(false));
  useEffect(() => {
    document.documentElement.style.overflow = open ? 'hidden' : '';
    return () => {
      document.documentElement.style.overflow = '';
    };
  }, [open]);

  const pick = (id: string) => {
    setOpen(false);
    setTimeout(() => goTo(id), open ? 220 : 0);
  };

  return (
    <>
      <header className={`nav${solid || open ? ' is-solid' : ''}${hidden && !open ? ' is-hidden' : ''}${open ? ' is-menu' : ''}`}>
        <a
          href="#home"
          className="nav-logo"
          onClick={(e) => {
            if (location.hash === '#home' || !location.hash) {
              e.preventDefault();
              scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
            }
          }}
        >
          Slotted
        </a>

        <nav className="nav-links" aria-label="Page sections" ref={linksRef}>
          <span className="nav-pill" aria-hidden="true" style={bar ? { transform: `translateX(${bar.x}px)`, width: bar.w, opacity: 1 } : { opacity: 0 }} />
          {NAV_LINKS.map((l) => (
            <button key={l.id} data-id={l.id} className={active === l.id ? 'is-on' : ''} aria-current={active === l.id ? 'true' : undefined} onClick={() => pick(l.id)}>
              {l.label}
            </button>
          ))}
        </nav>

        <div className="nav-end">
          <button className="nav-signin" onClick={() => openAuth('login')}>Log in</button>
          <button className="nav-mode" onClick={onToggle} aria-pressed={light} aria-label={light ? 'Switch to dark mode' : 'Switch to white mode'} title={light ? 'Dark mode' : 'White mode'}>
            <SwapIcon on={light} a={<IconMoon size={18} />} b={<IconSun size={18} />} />
          </button>
          {cta.href ? (
            <a href={cta.href} target="_blank" rel="noreferrer" className="nav-cta">{cta.label}</a>
          ) : (
            <button className="nav-cta" onClick={() => openAuth('signup')}>{cta.label}</button>
          )}
          <button className={`nav-burger${open ? ' is-open' : ''}`} aria-expanded={open} aria-controls="nav-menu" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen((o) => !o)}>
            <span />
            <span />
          </button>
        </div>
      </header>

      <div id="nav-menu" className={`nav-menu${open ? ' is-open' : ''}`} ref={menuRef} role="dialog" aria-modal="true" aria-label="Menu" inert={!open} aria-hidden={!open}>
        <nav aria-label="Page sections">
          {NAV_LINKS.map((l, i) => (
            <button key={l.id} style={{ transitionDelay: open ? `${60 + i * 45}ms` : '0ms' }} onClick={() => pick(l.id)}>
              {l.label}
            </button>
          ))}
        </nav>
        <div className="nav-menu-end">
          <button className="nav-menu-mode" onClick={onToggle} aria-pressed={light}>
            <SwapIcon on={light} a={<IconMoon size={18} />} b={<IconSun size={18} />} /> {light ? 'Dark mode' : 'White mode'}
          </button>
          <button className="nav-quiet" onClick={() => { setOpen(false); setTimeout(() => openAuth('login'), 220); }}>Log in</button>
          <a href="#kofi-cuts" className="nav-quiet" onClick={() => setOpen(false)}>Try a sample booking</a>
          {cta.href ? (
            <a href={cta.href} target="_blank" rel="noreferrer" className="nav-cta nav-cta-lg" onClick={() => setOpen(false)}>{cta.label}</a>
          ) : (
            <button className="nav-cta nav-cta-lg" onClick={() => { setOpen(false); setTimeout(() => openAuth('signup'), 220); }}>{cta.label}</button>
          )}
        </div>
      </div>
    </>
  );
}
