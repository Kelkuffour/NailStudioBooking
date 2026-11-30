import React, { useLayoutEffect, useRef } from 'react';

// Masked line reveal: each line of text rises from behind an invisible edge the first
// time it scrolls into view. Every word sits in a clipping mask; words on the same
// line share a line index (--l), so a line moves as one and each line follows the one
// above it. The words stay real text (readable, selectable, searchable). With reduced
// motion the CSS leaves everything in place.

export function RevealText({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const words = Array.from(el.querySelectorAll<HTMLElement>('.rv-m'));
    const measure = () => {
      let line = -1;
      let top = -Infinity;
      for (const w of words) {
        if (w.offsetTop > top + 2) { line++; top = w.offsetTop; }
        w.style.setProperty('--l', String(line));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.classList.add('is-in');
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -12% 0px' }
    );
    io.observe(el);
    return () => { ro.disconnect(); io.disconnect(); };
  }, [text]);

  const words = text.split(' ');
  return (
    <span ref={ref} className="rv">
      {words.map((w, i) => (
        <React.Fragment key={i}>
          <span className="rv-m"><span className="rv-w">{w}</span></span>
          {i < words.length - 1 ? ' ' : ''}
        </React.Fragment>
      ))}
    </span>
  );
}
