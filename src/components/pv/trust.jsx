import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Phone, Clock, ShieldCheck, Zap, BatteryCharging, Sun } from 'lucide-react';
import { TRUST, initials } from '@/lib/trust';
import { fmt } from '@/lib/savings';

const reduce = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function ExampleTag({ show }) {
  if (!show) return null;
  return <span className="pv-example" title="Beispielinhalt: in src/lib/trust.js durch echte Daten ersetzen">Beispiel</span>;
}

const STAR = 'M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z';

export function Stars({ value = 5, size = 16 }) {
  const row = (fill) => (
    <span className="row">
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true"><path d={STAR} fill={fill} /></svg>
      ))}
    </span>
  );
  return (
    <span className="pv-stars" role="img" aria-label={`${fmt.one(value)} von 5 Sternen`}>
      {row('rgba(255,255,255,.18)')}
      <span className="fill" style={{ width: `${(value / 5) * 100}%` }}>{row('#fbbc04')}</span>
    </span>
  );
}

export function GoogleG({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

/** Google rating badge. Renders nothing without a rating. */
export function GoogleBadge({ compact = false }) {
  const g = TRUST.google;
  if (!g.rating) return null;
  const body = (
    <>
      <GoogleG size={compact ? 18 : 22} />
      <span className="score">{fmt.one(g.rating)}</span>
      <Stars value={g.rating} size={compact ? 13 : 15} />
      {g.count > 0 && <span className="cnt">{fmt.int(g.count)} Bewertungen</span>}
      <ExampleTag show={g.example} />
    </>
  );
  const cls = `pv-gbadge${compact ? ' compact' : ''}`;
  return g.url
    ? <a className={cls} href={g.url} target="_blank" rel="noopener noreferrer" aria-label={`${fmt.one(g.rating)} von 5 Sternen bei Google, Bewertungen ansehen`}>{body}</a>
    : <div className={cls}>{body}</div>;
}

export function Avatar({ name, photo, size = 48, ring = false }) {
  return (
    <span className={`pv-avatar${ring ? ' ring' : ''}`} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {photo ? <img src={photo} alt="" width={size} height={size} loading="lazy" /> : initials(name)}
    </span>
  );
}

export function StatsRow() {
  const s = TRUST.stats;
  const items = s.items.filter((i) => i.value);
  if (!items.length) return null;
  return (
    <div className="pv-stats">
      {items.map((i) => (
        <div key={i.label}><div className="v">{i.value}</div><div className="k">{i.label}</div></div>
      ))}
      <ExampleTag show={s.example} />
    </div>
  );
}

export function ReviewCard({ r }) {
  return (
    <figure className="pv-review">
      <div className="top">
        <Stars value={r.stars} size={14} />
        <GoogleG size={16} />
      </div>
      <blockquote>{r.text}</blockquote>
      <figcaption>
        <Avatar name={r.name} photo={r.photo} size={34} />
        <span><b>{r.name}</b><span>{[r.place, r.when].filter(Boolean).join(' · ')}</span></span>
      </figcaption>
    </figure>
  );
}

export function Reviews({ title = 'Das sagen unsere Kunden.', sub }) {
  const rv = TRUST.reviews;
  if (!rv.items.length) return null;
  return (
    <section className="pv-sec">
      <div className="pv-sec-head">
        <h2>{title}</h2>
        <GoogleBadge compact />
      </div>
      {sub && <p>{sub}</p>}
      <div className="pv-sec-body pv-reviews">
        {rv.items.map((r, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.45, delay: i * 0.08 }}>
            <ReviewCard r={r} />
          </motion.div>
        ))}
      </div>
      <ExampleTag show={rv.example} />
    </section>
  );
}

/** One review at a time, gently rotating. Used between steps. */
export function ReviewTicker() {
  const items = TRUST.reviews.items;
  const [i, setI] = useState(0);
  useEffect(() => {
    if (items.length < 2 || reduce()) return undefined;
    const t = setInterval(() => setI((x) => (x + 1) % items.length), 6500);
    return () => clearInterval(t);
  }, [items.length]);
  if (!items.length) return null;
  const r = items[i];
  return (
    <div className="pv-ticker" aria-live="off">
      <div className="head">
        <GoogleBadge compact />
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35 }}>
          <p className="q">„{r.text}“</p>
          <p className="who"><Avatar name={r.name} photo={r.photo} size={26} /><span>{r.name}{r.place ? ` · ${r.place}` : ''}</span></p>
        </motion.div>
      </AnimatePresence>
      <ExampleTag show={TRUST.reviews.example} />
    </div>
  );
}

function RefArt() {
  return (
    <div className="pv-ref-art" aria-hidden="true">
      <Sun size={28} className="sun" />
      <div className="panels">{Array.from({ length: 18 }, (_, i) => <i key={i} />)}</div>
    </div>
  );
}

/** Reference projects; when `nearKwp` is given, the closest systems come first. */
export function References({ title = 'Echte Anlagen. Echte Zahlen.', sub, nearKwp }) {
  const rf = TRUST.references;
  if (!rf.items.length) return null;
  const items = nearKwp ? [...rf.items].sort((a, b) => Math.abs(a.kwp - nearKwp) - Math.abs(b.kwp - nearKwp)) : rf.items;
  return (
    <section className="pv-sec">
      <div className="pv-sec-head"><h2>{title}</h2><ExampleTag show={rf.example} /></div>
      {sub && <p>{sub}</p>}
      <div className="pv-sec-body pv-refs">
        {items.map((r, i) => (
          <motion.article
            key={`${r.name}-${i}`}
            className="pv-ref"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.5, delay: i * 0.08 }}
          >
            <div className="media">
              {r.photo ? <img src={r.photo} alt={`Solaranlage von ${r.name}`} loading="lazy" /> : <RefArt />}
              <span className="save">{fmt.eur(r.savingEur)} <small>im Jahr</small></span>
            </div>
            <div className="body">
              <div className="who">
                <Avatar name={r.name} photo={r.avatar} size={36} />
                <span><b>{r.name}</b><span>{r.place}</span></span>
              </div>
              {r.quote && <p className="q">„{r.quote}“</p>}
              <div className="facts">
                <span><Zap size={14} aria-hidden="true" />{fmt.one(r.kwp)} kWp</span>
                <span><Sun size={14} aria-hidden="true" />{r.modules} Module</span>
                <span><BatteryCharging size={14} aria-hidden="true" />{r.battery ? `${r.battery} kWh Speicher` : 'ohne Speicher'}</span>
              </div>
            </div>
          </motion.article>
        ))}
      </div>
    </section>
  );
}

export function Advisor({ compact = false }) {
  const a = TRUST.advisor;
  return (
    <div className={`pv-advisor${compact ? ' compact' : ''}`}>
      <div className="pic">
        <Avatar name={a.name} photo={a.photo} size={compact ? 56 : 76} ring />
        <span className="online" aria-hidden="true" />
      </div>
      <div className="txt">
        <div className="nm">{a.name} <ExampleTag show={a.example} /></div>
        <div className="role">{a.role}</div>
        {!compact && a.quote && <p className="q">„{a.quote}“</p>}
        <div className="meta">
          <span><Clock size={14} aria-hidden="true" />{a.responseTime}</span>
          {a.phone && <a href={`tel:${a.phone.replace(/[^\d+]/g, '')}`}><Phone size={14} aria-hidden="true" />{a.phone}</a>}
        </div>
      </div>
    </div>
  );
}

export function Promises() {
  return (
    <ul className="pv-promises">
      {TRUST.promises.map((p) => <li key={p}><ShieldCheck size={16} aria-hidden="true" />{p}</li>)}
    </ul>
  );
}

/** Small message that slides in after a step, with a fact from the customer's own numbers. */
export function InsightToast({ insight, onClose }) {
  // On phones the toast sits above the bottom bar, so it never covers the headline.
  const fromBelow = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches;
  useEffect(() => {
    if (!insight) return undefined;
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [insight, onClose]);
  return (
    <div className="pv-toast-wrap" aria-live="polite">
      <AnimatePresence>
        {insight && (
          <motion.button
            type="button"
            key={insight.title}
            className="pv-toast"
            onClick={onClose}
            initial={{ opacity: 0, y: fromBelow ? 24 : -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 380, damping: 28, delay: 0.35 } }}
            exit={{ opacity: 0, y: fromBelow ? 12 : -12, transition: { duration: 0.2 } }}
          >
            <span className="ic" aria-hidden="true">{insight.icon}</span>
            <span><b>{insight.title}</b><span>{insight.text}</span></span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
