import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { fmt } from '@/lib/savings';
import { stepMotion } from './ui';
import { Advisor, GoogleBadge, Promises } from './trust';
import { BRAND } from '@/lib/brand';
import Report from './Report';

const empty = { name: '', phone: '', email: '', plz: '', consent: false, owner: null, timeline: '' };

const TIMELINES = [
  { id: 'asap', label: 'So bald wie möglich' },
  { id: '3-6m', label: 'In 3 bis 6 Monaten' },
  { id: 'later', label: 'Später' },
  { id: 'info', label: 'Erst mal informieren' },
];

function Chips({ label, options, value, onPick }) {
  return (
    <fieldset className="pv-qual">
      <legend>{label}</legend>
      <div className="row">
        {options.map((o) => (
          <button key={String(o.id)} type="button" className={`pv-chip${value === o.id ? ' on' : ''}`} aria-pressed={value === o.id} onClick={() => onPick(value === o.id ? (typeof o.id === 'boolean' ? null : '') : o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export default function StepContact({ pkg, report, initialPlz, onSubmit }) {
  const [f, setF] = useState({ ...empty, plz: initialPlz || '' });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState('');
  const formRef = useRef(null);
  const [formSeen, setFormSeen] = useState(false);
  useEffect(() => {
    const el = formRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => setFormSeen(e.isIntersecting), { rootMargin: '0px 0px -30% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const toForm = () => {
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => document.getElementById('pv-f-name')?.focus({ preventScroll: true }), 450);
  };
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const n = {};
    if (f.name.trim().length < 2) n.name = 'Bitte gib deinen Namen ein.';
    if (f.phone.replace(/\D/g, '').length < 6) n.phone = 'Bitte gib eine Telefonnummer ein, unter der wir dich erreichen.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(f.email.trim())) n.email = 'Bitte gib eine gültige E-Mail-Adresse ein.';
    if (!/^\d{5}$/.test(f.plz.trim())) n.plz = 'Bitte gib eine fünfstellige Postleitzahl ein.';
    if (!f.consent) n.consent = 'Bitte stimme der Kontaktaufnahme zu.';
    setErr(n);
    if (Object.keys(n).length) {
      document.getElementById(`pv-f-${Object.keys(n)[0]}`)?.focus();
      return;
    }
    setBusy(true);
    setSendError('');
    try {
      await onSubmit({ name: f.name.trim(), phone: f.phone.trim(), email: f.email.trim(), plz: f.plz.trim(), is_owner: f.owner, timeline: f.timeline || null });
    } catch {
      setSendError('Das Senden hat nicht geklappt. Bitte prüf deine Verbindung und versuch es noch einmal.');
      setBusy(false);
    }
  };

  const plzKnown = /^\d{5}$/.test(initialPlz || '');
  const plz = /^\d{5}$/.test(f.plz.trim()) ? f.plz.trim() : initialPlz;

  const field = (k, label, type, auto, ph, extra = {}) => (
    <div className="pv-field">
      <label htmlFor={`pv-f-${k}`}>{label}</label>
      <input id={`pv-f-${k}`} type={type} autoComplete={auto} placeholder={ph} value={f[k]} onChange={set(k)} aria-invalid={!!err[k]} aria-describedby={err[k] ? `pv-e-${k}` : undefined} {...extra} />
      {err[k] && <div className="err" id={`pv-e-${k}`}>{err[k]}</div>}
    </div>
  );

  return (
    <motion.div {...stepMotion} className="pv-wrap pv-step">
      <div className="pv-offer">
        <div className="pv-offer-intro">
          <p className="pv-eyebrow">Letzter Schritt</p>
          <h2 style={{ fontSize: 'clamp(34px, 5vw, 56px)' }}>Lass dir die Zahlen für dein Dach bestätigen.</h2>
          <p className="pv-muted" style={{ fontSize: 19, marginTop: 16, maxWidth: '36ch', lineHeight: 1.4 }}>
            Der Rechner arbeitet mit deinem Dach und Durchschnittswerten. Wir prüfen den Rest und nennen dir einen Festpreis.
          </p>
          {report && <div style={{ marginTop: 28 }}><Report report={report} plz={plz} locked /></div>}
        </div>
        <form className="pv-card pv-offer-form" onSubmit={submit} noValidate ref={formRef}>
          <div className="pv-sumchips">
            <span>{pkg.name}</span>
            <span>{pkg.count} Module · {fmt.one(pkg.kwp)} kWp</span>
            <span>ca. {fmt.eur(pkg.calc.year1)} im 1. Jahr</span>
          </div>
          <Chips label="Bist du Eigentümer des Hauses?" options={[{ id: true, label: 'Ja' }, { id: false, label: 'Nein' }]} value={f.owner} onPick={(v) => setF((x) => ({ ...x, owner: v }))} />
          <Chips label="Wann soll es losgehen?" options={TIMELINES} value={f.timeline} onPick={(v) => setF((x) => ({ ...x, timeline: v }))} />
          {field('name', 'Name', 'text', 'name', 'Vor- und Nachname')}
          {field('phone', 'Telefon', 'tel', 'tel', '0171 1234567', { inputMode: 'tel' })}
          {field('email', 'E-Mail', 'email', 'email', 'name@beispiel.de', { inputMode: 'email', autoCapitalize: 'off', spellCheck: false })}
          {!plzKnown && field('plz', 'Postleitzahl des Hauses', 'text', 'postal-code', '80331', { inputMode: 'numeric', maxLength: 5 })}
          <div className="pv-consent">
            <input id="pv-f-consent" type="checkbox" checked={f.consent} onChange={set('consent')} aria-invalid={!!err.consent} />
            <label htmlFor="pv-f-consent">Ich bin einverstanden, dass {BRAND.company} mich zu meinem Angebot per Telefon oder E-Mail kontaktiert. Das kann ich jederzeit widerrufen.{BRAND.privacyUrl && <> Mehr in der <a href={BRAND.privacyUrl} target="_blank" rel="noopener noreferrer">Datenschutzerklärung</a>.</>}</label>
          </div>
          {err.consent && <div className="pv-field"><div className="err" style={{ marginTop: -10 }}>{err.consent}</div></div>}
          {sendError && <p className="pv-err" role="alert" style={{ marginBottom: 12 }}>{sendError}</p>}
          <button className="pv-btn wide" type="submit" disabled={busy}>
            {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
            {busy ? 'Wird gesendet' : report ? 'Angebot anfordern und Report freischalten' : 'Kostenloses Angebot anfordern'}
          </button>
          <p className="pv-fine">Unverbindlich · Kostenlos · Rückmeldung in 24 Stunden</p>
          <div className="pv-form-trust"><GoogleBadge compact /></div>
        </form>
        <div className="pv-offer-more">
          <Advisor />
          <ol className="pv-list">
            <li><span className="n">1</span><div><b>Du sendest deine Daten</b><span>Dein Dach und deine Auswahl sind schon dabei.</span></div></li>
            <li><span className="n">2</span><div><b>Wir prüfen dein Dach</b><span>Verschattung, Statik und Zählerschrank, ohne dass du zu Hause sein musst.</span></div></li>
            <li><span className="n">3</span><div><b>Du bekommst dein Angebot</b><span>Rückmeldung in 24 Stunden. Kostenlos und unverbindlich.</span></div></li>
          </ol>
          <Promises />
        </div>
            </div>
      <div className={`pv-footer-cta pv-mobile-only${formSeen ? ' gone' : ''}`} aria-hidden={formSeen}>
        <div className="pv-wrap">
          <div className="sum"><div className="k">{report ? 'Dein Solar-Report' : pkg.name}</div><div className="v">{report ? '3 Auswertungen' : `${fmt.eur(pkg.calc.year1)} / Jahr`}</div></div>
          <button type="button" className="pv-btn" onClick={toForm} tabIndex={formSeen ? -1 : 0}>{report ? 'Freischalten' : 'Angebot anfordern'}</button>
        </div>
      </div>
    </motion.div>
  );
}
