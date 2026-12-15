import { useEffect, useRef, useState } from 'react';

const reduceMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Smoothly animates towards `value`; starts from `from` on first render. */
export function useTween(value, { from = 0, speed = 0.14 } = {}) {
  const [v, setV] = useState(reduceMotion() ? value : from);
  const cur = useRef(reduceMotion() ? value : from);
  const raf = useRef(null);
  useEffect(() => {
    if (reduceMotion()) { cur.current = value; setV(value); return undefined; }
    const tick = () => {
      const d = value - cur.current;
      if (Math.abs(d) <= Math.max(Math.abs(value) * 0.0008, 0.004)) {
        cur.current = value; setV(value); raf.current = null; return;
      }
      cur.current += d * speed;
      setV(cur.current);
      raf.current = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [value, speed]);
  return v;
}

export function Num({ value, format, from }) {
  const v = useTween(value, { from });
  return <>{format(v)}</>;
}

export function Range({ id, label, value, min, max, step = 1, onChange, display, ariaLabel }) {
  const p = ((value - min) / (max - min)) * 100;
  return (
    <div className="pv-range-row">
      {label && (
        <div className="lab">
          <label htmlFor={id}>{label}</label>
          <b>{display}</b>
        </div>
      )}
      <input
        id={id}
        className="pv-range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        style={{ '--p': `${p}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export function Toggle({ id, checked, onChange, icon, title, desc }) {
  return (
    <label className={`pv-toggle${checked ? ' on' : ''}`} htmlFor={id}>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="ic" aria-hidden="true">{icon}</span>
      <span>
        <span className="t" style={{ display: 'block' }}>{title}</span>
        <span className="d" style={{ display: 'block' }}>{desc}</span>
      </span>
      <span className="sw" aria-hidden="true" />
    </label>
  );
}

export function SunMark({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true">
      <defs>
        <linearGradient id="pv-sun-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd27a" />
          <stop offset="1" stopColor="#ff7a1a" />
        </linearGradient>
      </defs>
      <circle cx="13" cy="13" r="5.2" fill="url(#pv-sun-g)" />
      <g stroke="url(#pv-sun-g)" strokeWidth="2" strokeLinecap="round">
        <path d="M13 2.5v3M13 20.5v3M2.5 13h3M20.5 13h3M5.6 5.6l2.1 2.1M18.3 18.3l2.1 2.1M5.6 20.4l2.1-2.1M18.3 7.7l2.1-2.1" />
      </g>
    </svg>
  );
}

export function Check({ color = '#5ee0a0', size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 8.5l3.2 3L13 4.5" />
    </svg>
  );
}

export const stepMotion = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.2, 0.8, 0.2, 1] } },
  exit: { opacity: 0, y: -16, transition: { duration: 0.2 } },
};
