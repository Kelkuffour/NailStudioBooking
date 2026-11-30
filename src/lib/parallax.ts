// Scroll parallax for the landing page.
//
// Every element marked data-px inside `root` gets a CSS variable --sp that runs from
// -1 (just entering at the bottom of the screen) through 0 (centred) to 1 (leaving at
// the top). The CSS decides what moves and by how much. One passive scroll listener,
// one requestAnimationFrame per frame, and only elements currently on screen are
// measured. Nothing runs when the visitor prefers reduced motion (--sp stays 0).
import { useEffect } from 'react';

export function useParallax(root: React.RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    const host = root.current;
    if (!host || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = [...host.querySelectorAll<HTMLElement>('[data-px]')];
    const onScreen = new Set<HTMLElement>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.isIntersecting ? onScreen.add(e.target as HTMLElement) : onScreen.delete(e.target as HTMLElement);
        tick();
      },
      { rootMargin: '20% 0px 20% 0px' },
    );
    els.forEach((el) => io.observe(el));
    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = innerHeight;
      for (const el of onScreen) {
        const r = el.getBoundingClientRect();
        const sp = (vh / 2 - (r.top + r.height / 2)) / (vh / 2 + r.height / 2);
        el.style.setProperty('--sp', Math.max(-1, Math.min(1, sp)).toFixed(4));
      }
    };
    const tick = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    addEventListener('scroll', tick, { passive: true });
    addEventListener('resize', tick);
    tick();
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      removeEventListener('scroll', tick);
      removeEventListener('resize', tick);
    };
  }, deps);
}
