// JellyRadio from React Bits (https://reactbits.dev), JavaScript + CSS variant, with light types added.
// A radio group of chips: the chosen chip swells wide-then-tall and its neighbours are pushed aside on springs.
// The springs are a small built-in solver instead of the motion library (about 170 KB of script the
// booking page no longer downloads), with the same stiffness, damping, mass and delays.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import './JellyRadio.css';

type Item = string | { value: string; label: ReactNode; icon?: ReactNode; disabled?: boolean };

const DEFAULT_ITEMS: Item[] = ['Off', 'Low', 'Medium', 'High', 'Max'];
const SIZES: Record<string, [number, number, number]> = { sm: [28, 12, 12], md: [36, 13, 16], lg: [44, 14, 20] };

type SpringOpts = { stiffness: number; damping: number; mass: number; delay?: number };
const spring = (k: number, m: number, bounce: number): SpringOpts => ({
  stiffness: k,
  damping: 2 * Math.sqrt(k * m) * (1 - bounce),
  mass: m
});

/** One animated number: a damped spring towards `to`, starting after `wait` seconds. */
type Spring = { v: number; vel: number; to: number; k: number; c: number; m: number; wait: number; moving: boolean };
const newSpring = (v: number): Spring => ({ v, vel: 0, to: v, k: 1, c: 1, m: 1, wait: 0, moving: false });
const jump = (s: Spring, v: number) => Object.assign(s, { v, vel: 0, to: v, wait: 0, moving: false });
const aim = (s: Spring, to: number, o: SpringOpts) =>
  Object.assign(s, { to, k: o.stiffness, c: o.damping, m: o.mass, wait: o.delay ?? 0, moving: true });
const STEP = 1 / 240; // fixed sub-steps keep stiff springs stable on slow phones
function advance(s: Spring, dt: number) {
  if (!s.moving) return;
  if (s.wait > 0) {
    const used = Math.min(s.wait, dt);
    s.wait -= used;
    dt -= used;
  }
  for (let t = 0; t < dt; t += STEP) {
    const h = Math.min(STEP, dt - t);
    s.vel += ((-s.k * (s.v - s.to) - s.c * s.vel) / s.m) * h;
    s.v += s.vel * h;
  }
  if (s.wait <= 0 && Math.abs(s.v - s.to) < 0.0005 && Math.abs(s.vel) < 0.005) jump(s, s.to);
}
type Mv = { x: Spring; sx: Spring; sy: Spring };
const paint = (el: HTMLElement | null | undefined, mv: Mv) => {
  if (el) el.style.transform = `translateX(${mv.x.v}px) scale(${mv.sx.v}, ${mv.sy.v})`;
};
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export type JellyRadioProps = {
  items?: Item[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, index: number) => void;
  chipColor?: string;
  activeColor?: string;
  textColor?: string;
  activeTextColor?: string;
  size?: 'sm' | 'md' | 'lg';
  gap?: number;
  radius?: number;
  swell?: number;
  barge?: number;
  shrink?: number;
  jelly?: number;
  bounce?: number;
  stagger?: number;
  stiffness?: number;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
};

export default function JellyRadio({
  items = DEFAULT_ITEMS,
  value,
  defaultValue,
  onChange,
  chipColor = '#27272a',
  activeColor = '#f5f5f5',
  textColor = '#f5f5f5',
  activeTextColor = '#18181b',
  size = 'md',
  gap = 8,
  radius = 18,
  swell = 0.2,
  barge = 6,
  shrink = 0.05,
  jelly = 1,
  bounce = 0.25,
  stagger = 22,
  stiffness = 580,
  disabled = false,
  ariaLabel = 'Options',
  className = ''
}: JellyRadioProps) {
  const list = items.map(it => (typeof it === 'string' ? { value: it, label: it as ReactNode, disabled: false, icon: undefined as ReactNode } : it));
  const [inner, setInner] = useState(() => defaultValue ?? list[0]?.value);
  const current = value ?? inner;
  const at = Math.max(
    0,
    list.findIndex(it => it.value === current)
  );
  const groupRef = useRef<HTMLDivElement>(null);
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const widths = useRef<number[]>([]);
  const mvs = useRef<Mv[]>([]);
  const applied = useRef(at);
  const frame = useRef(0);
  const cfg = useRef({ swell, barge, shrink, jelly, bounce, stagger, stiffness, count: list.length });
  cfg.current = { swell, barge, shrink, jelly, bounce, stagger, stiffness, count: list.length };
  const [h, font, px] = SIZES[size] ?? SIZES.md;
  const itemsKey = list.map(it => it.value).join('|');

  const mvFor = (i: number) => {
    let mv = mvs.current[i];
    if (!mv) {
      mv = { x: newSpring(0), sx: newSpring(1), sy: newSpring(1) };
      mvs.current[i] = mv;
    }
    return mv;
  };

  const apply = (sel: number, instant: boolean) => {
    const C = cfg.current;
    const group = groupRef.current;
    const rtl = group ? getComputedStyle(group).direction === 'rtl' : false;
    const push = ((widths.current[sel] ?? 0) * C.swell) / 2 + C.barge;
    for (let i = 0; i < C.count; i++) {
      const mv = mvFor(i);
      const on = i === sel;
      const far = Math.abs(i - sel);
      const dir = Math.sign(i - sel) * (rtl ? -1 : 1);
      const x = dir * push;
      const s = on ? 1 + C.swell : 1 - C.shrink;
      if (instant || reducedMotion()) {
        jump(mv.x, x);
        jump(mv.sx, s);
        jump(mv.sy, s);
        paint(chipRefs.current[i], mv);
        continue;
      }
      const k = C.stiffness * (1 - 0.12 * Math.min(far, 3));
      const inFlight = mv.x.moving || mv.sx.moving || mv.sy.moving;
      const delay = inFlight ? 0 : (far * C.stagger) / 1000;
      aim(mv.x, x, { ...spring(k, 0.9, C.bounce), delay });
      const j = C.jelly;
      aim(mv.sx, s, { ...spring(k * (1 + 0.24 * j), 0.9 - 0.1 * j, Math.min(0.85, C.bounce + 0.3 * j)), delay });
      aim(mv.sy, s, { ...spring(k * (1 - 0.14 * j), 0.9 + 0.05 * j, C.bounce), delay: delay + 0.05 * j });
    }
    if (!frame.current && mvs.current.some(mv => mv.x.moving || mv.sx.moving || mv.sy.moving)) run();
  };
  // One animation frame loop for all chips, running only while a spring is moving.
  const run = () => {
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      let moving = false;
      mvs.current.forEach((mv, i) => {
        advance(mv.x, dt);
        advance(mv.sx, dt);
        advance(mv.sy, dt);
        paint(chipRefs.current[i], mv);
        moving ||= mv.x.moving || mv.sx.moving || mv.sy.moving;
      });
      frame.current = moving ? requestAnimationFrame(tick) : 0;
    };
    frame.current = requestAnimationFrame(tick);
  };

  const measure = () => {
    const group = groupRef.current;
    if (!group) return;
    widths.current = chipRefs.current.map(el => el?.offsetWidth ?? 0);
    const chipH = chipRefs.current[0]?.offsetHeight ?? 0;
    const maxW = Math.max(0, ...widths.current);
    group.style.setProperty('--jr-pad-x', `${Math.ceil((maxW * swell * 1.3) / 2 + barge) + 2}px`);
    group.style.setProperty('--jr-pad-y', `${Math.ceil((chipH * swell) / 2) + 2}px`);
  };
  useLayoutEffect(() => {
    const settle = () => {
      measure();
      apply(applied.current, true);
    };
    settle();
    const observer = new ResizeObserver(settle);
    if (groupRef.current) observer.observe(groupRef.current);
    document.fonts?.ready.then(settle);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, size, gap, swell, barge, shrink]);
  useEffect(() => {
    if (applied.current === at) return;
    applied.current = at;
    apply(at, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    []
  );

  const commit = (i: number, instant: boolean) => {
    if (disabled || i === at || !list[i] || list[i].disabled) return;
    applied.current = i;
    apply(i, instant);
    if (value === undefined) setInner(list[i].value);
    onChange?.(list[i].value, i);
  };
  const stepFrom = (i: number, dir: number) => {
    const n = list.length;
    let j = i;
    for (let tries = 0; tries < n; tries++) {
      j = (j + dir + n) % n;
      if (!list[j].disabled) return j;
    }
    return i;
  };
  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = stepFrom(i, 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = stepFrom(i, -1);
    else if (e.key === 'Home') next = stepFrom(-1, 1);
    else if (e.key === 'End') next = stepFrom(list.length, -1);
    else if (e.key === ' ' || e.key === 'Enter') next = i;
    if (next === null) return;
    e.preventDefault();
    commit(next, true);
    chipRefs.current[next]?.focus();
  };

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={ariaLabel}
      data-disabled={disabled ? '' : undefined}
      className={`jelly-radio${className ? ` ${className}` : ''}`}
      style={{
        '--jr-chip': chipColor,
        '--jr-active': activeColor,
        '--jr-text': textColor,
        '--jr-active-text': activeTextColor,
        '--jr-gap': `${gap}px`,
        '--jr-radius': `${radius}px`,
        '--jr-h': `${h}px`,
        '--jr-font': `${font}px`,
        '--jr-px': `${px}px`
      } as CSSProperties}
    >
      {list.map((it, i) => (
        <button
          key={it.value}
          ref={el => {
            chipRefs.current[i] = el;
            if (el) paint(el, mvFor(i));
          }}
          type="button"
          role="radio"
          aria-checked={i === at}
          tabIndex={i === at ? 0 : -1}
          disabled={disabled || !!it.disabled}
          className="jelly-radio__chip"
          data-on={i === at ? 'true' : 'false'}
          onClick={e => commit(i, e.detail === 0)}
          onKeyDown={e => onKeyDown(e, i)}
        >
          <span className="jelly-radio__skin">
            {it.icon ? <span className="jelly-radio__icon">{it.icon}</span> : null}
            <span className="jelly-radio__label">{it.label}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
