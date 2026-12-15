import { useEffect, useRef, useState } from 'react';
import { fmt } from '@/lib/savings';

/** Cumulative electricity cost with and without solar over 25 years, with a scrubber. */
export default function SavingsChart({ cumWithout, cumWith, payback }) {
  const host = useRef(null);
  const [w, setW] = useState(700);
  const [year, setYear] = useState(25);
  const H = w < 520 ? 260 : 320;

  useEffect(() => {
    const el = host.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 700));
    ro.observe(el);
    setW(el.clientWidth || 700);
    return () => ro.disconnect();
  }, []);

  const n = cumWithout.length - 1;
  const m = { l: w < 520 ? 52 : 56, r: 12, t: 26, b: 30 };
  const pw = w - m.l - m.r;
  const ph = H - m.t - m.b;
  const maxV = Math.max(cumWithout[n], cumWith[n], cumWith[0]) * 1.06;
  const step = [5000, 10000, 20000, 25000, 50000, 100000].find((s) => maxV / s <= 5) || 100000;
  const top = Math.ceil(maxV / step) * step || step;
  const X = (y) => m.l + (pw * y) / n;
  const Y = (v) => m.t + ph * (1 - v / top);
  const path = (a) => a.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');
  const at = (arr, x) => { const i = Math.floor(x); const j = Math.min(n, Math.ceil(x)); return arr[i] + (arr[j] - arr[i]) * (x - i); };

  let area = null;
  let bx = 0;
  let by = 0;
  if (payback !== null) {
    bx = X(payback);
    by = Y(at(cumWithout, payback));
    let d = `M${bx.toFixed(1)} ${by.toFixed(1)}`;
    for (let y = Math.ceil(payback); y <= n; y++) d += ` L${X(y).toFixed(1)} ${Y(cumWithout[y]).toFixed(1)}`;
    for (let y = n; y >= Math.ceil(payback); y--) d += ` L${X(y).toFixed(1)} ${Y(cumWith[y]).toFixed(1)}`;
    area = `${d} Z`;
  }

  const ticks = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  const scrub = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setYear(Math.max(0, Math.min(n, Math.round(((e.clientX - r.left - m.l) / pw) * n))));
  };
  const gain = cumWithout[year] - cumWith[year];
  const labelX = Math.min(Math.max(bx, m.l + 70), w - m.r - 70);

  return (
    <div>
      <div className="pv-readline" aria-live="polite">
        <div><div className="k"><span className="pv-dot" style={{ background: '#6a6a75' }} />Ohne Solar</div><div className="v">{fmt.eur(cumWithout[year])}</div></div>
        <div><div className="k"><span className="pv-dot" style={{ background: '#ffb02e' }} />Mit Solar</div><div className="v">{fmt.eur(cumWith[year])}</div></div>
        <div><div className="k"><span className="pv-dot" style={{ background: '#5ee0a0' }} />Dein Vorteil</div><div className="v" style={{ color: gain >= 0 ? '#5ee0a0' : '#ff8f8f' }}>{gain < 0 ? '−' : ''}{fmt.eur(Math.abs(gain))}</div></div>
        <div><div className="k">Stand</div><div className="v">{year === 0 ? 'Heute' : `Jahr ${year}`}</div></div>
      </div>
      <div ref={host}>
        <svg
          className="pv-chart"
          width={w}
          height={H}
          viewBox={`0 0 ${w} ${H}`}
          style={{ height: H }}
          role="img"
          aria-label={`Kumulierte Stromkosten über ${n} Jahre: ohne Solar ${fmt.eur(cumWithout[n])}, mit Solar ${fmt.eur(cumWith[n])}`}
          onPointerMove={scrub}
          onPointerDown={scrub}
          onPointerLeave={() => setYear(n)}
        >
          <defs>
            <linearGradient id="pv-gap" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#5ee0a0" stopOpacity="0.3" />
              <stop offset="1" stopColor="#5ee0a0" stopOpacity="0.04" />
            </linearGradient>
          </defs>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={m.l} x2={w - m.r} y1={Y(v)} y2={Y(v)} stroke={`rgba(255,255,255,${v ? 0.07 : 0.16})`} />
              <text x={m.l - 8} y={Y(v) + 4} textAnchor="end">{v ? `${fmt.int(v / 1000)} T€` : '0'}</text>
            </g>
          ))}
          {(w < 520 ? [0, 10, 25] : [0, 5, 10, 15, 20, 25]).filter((y) => y <= n).map((y) => (
            <text key={y} x={X(y)} y={H - 8} textAnchor={y === 0 ? 'start' : y === n ? 'end' : 'middle'}>{y === 0 ? 'Heute' : `Jahr ${y}`}</text>
          ))}
          {area && <path d={area} fill="url(#pv-gap)" />}
          <path d={path(cumWithout)} fill="none" stroke="#6a6a75" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          <path d={path(cumWith)} fill="none" stroke="#ffb02e" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
          {payback !== null && (
            <g>
              <circle cx={bx} cy={by} r="6" fill="#050507" stroke="#fff" strokeWidth="2.5" />
              <text x={labelX} y={by - 14} textAnchor="middle" style={{ fill: '#f5f5f7', fontWeight: 600 }}>Gewinnzone ab Jahr {fmt.one(payback)}</text>
            </g>
          )}
          <line x1={X(year)} x2={X(year)} y1={m.t} y2={m.t + ph} stroke="rgba(255,255,255,.35)" strokeDasharray="3 4" />
          <circle cx={X(year)} cy={Y(cumWithout[year])} r="5" fill="#6a6a75" stroke="#050507" strokeWidth="2" />
          <circle cx={X(year)} cy={Y(cumWith[year])} r="5.5" fill="#ffb02e" stroke="#050507" strokeWidth="2" />
        </svg>
      </div>
    </div>
  );
}
