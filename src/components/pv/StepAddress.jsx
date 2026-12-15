import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { MapPin, Loader2, Search } from 'lucide-react';
import { Check, stepMotion } from './ui';
import { GoogleBadge, StatsRow, References, Reviews } from './trust';
import { tileSession, hasGoogle } from '@/lib/googleSolar';

const PHOTON = 'https://photon.komoot.io/api/';
const BBOX = '5.8,45.8,17.2,55.1'; // Germany, Austria, Switzerland

function labelOf(f) {
  const p = f.properties || {};
  const line1 = p.street ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ''}` : p.name || '';
  const line2 = [p.postcode, p.city || p.town || p.village || p.district].filter(Boolean).join(' ');
  return { line1, line2, full: [line1, line2].filter(Boolean).join(', ') };
}

const AUTOCOMPLETE_TIMEOUT = 3500;
const SUBMIT_TIMEOUT = 3000;
const FALLBACK_TIMEOUT = 5000;

/** fetch that gives up after `ms` (and when `signal` aborts). A timeout rejects with name 'TimeoutError'. */
async function fetchWithin(url, ms, signal) {
  const ctrl = new AbortController();
  let timedOut = false;
  const t = setTimeout(() => { timedOut = true; ctrl.abort(); }, ms);
  const stop = () => ctrl.abort();
  signal?.addEventListener('abort', stop);
  try {
    return await fetch(url, { signal: ctrl.signal });
  } catch (e) {
    if (timedOut) { const err = new Error('timeout'); err.name = 'TimeoutError'; throw err; }
    throw e;
  } finally {
    clearTimeout(t);
    signal?.removeEventListener('abort', stop);
  }
}

// Results per query, so typing back or submitting what was just suggested costs no second request.
const cache = new Map();
const keyOf = (q) => q.trim().toLowerCase().replace(/\s+/g, ' ');

async function searchAddress(q, signal, ms = AUTOCOMPLETE_TIMEOUT) {
  const key = keyOf(q);
  if (cache.has(key)) return cache.get(key);
  const url = `${PHOTON}?q=${encodeURIComponent(q)}&limit=6&lang=de&bbox=${BBOX}`;
  const res = await fetchWithin(url, ms, signal);
  if (!res.ok) throw new Error('search failed');
  const data = await res.json();
  const list = (data.features || []).filter((f) => f.geometry?.coordinates);
  cache.set(key, list);
  return list;
}

// Fallback when Photon is slow or down. Nominatim forbids autocomplete use, so this runs only on submit.
async function searchNominatim(q) {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&addressdetails=1&limit=5&countrycodes=de,at,ch&accept-language=de`;
  const res = await fetchWithin(url, FALLBACK_TIMEOUT);
  if (!res.ok) throw new Error('search failed');
  const data = await res.json();
  return data.map((r) => {
    const a = r.address || {};
    return {
      geometry: { coordinates: [Number(r.lon), Number(r.lat)] },
      properties: { street: a.road, housenumber: a.house_number, postcode: a.postcode, city: a.city || a.town || a.village, name: r.name },
    };
  });
}

async function searchWithFallback(q) {
  try {
    const res = await searchAddress(q, undefined, SUBMIT_TIMEOUT);
    if (res.length) return res;
  } catch { /* try the fallback */ }
  return searchNominatim(q);
}

export default function StepAddress({ initial, onDone }) {
  const [q, setQ] = useState(initial || '');
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const abort = useRef(null);
  const pending = useRef(null); // the suggestion request in flight: { key, promise }
  const boxRef = useRef(null);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 3) { setItems([]); setOpen(false); return undefined; }
    const cached = cache.get(keyOf(query));
    if (cached) {
      setItems(cached);
      setOpen(cached.length > 0 && document.activeElement?.id === 'pv-address');
      setActive(-1);
      return undefined;
    }
    const t = setTimeout(() => {
      abort.current?.abort();
      const ctrl = new AbortController();
      abort.current = ctrl;
      setLoading(true);
      const promise = searchAddress(query, ctrl.signal);
      pending.current = { key: keyOf(query), promise };
      promise
        .then((res) => {
          if (ctrl.signal.aborted) return;
          setItems(res);
          setOpen(res.length > 0);
          setActive(-1);
        })
        .catch((e) => { if (e.name !== 'AbortError') setItems([]); })
        .finally(() => { if (abort.current === ctrl) setLoading(false); });
    }, 150);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const close = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  const choose = (f) => {
    const [lng, lat] = f.geometry.coordinates;
    const { full } = labelOf(f);
    setQ(full);
    setOpen(false);
    onDone({ address: full, lat, lng });
  };

  const submit = async (e) => {
    e?.preventDefault();
    setError('');
    if (open && active >= 0 && items[active]) { choose(items[active]); return; }
    if (q.trim().length < 5) { setError('Bitte gib Straße, Hausnummer und Ort ein.'); return; }
    setSubmitting(true);
    try {
      const key = keyOf(q);
      let res = cache.get(key);
      let photonFailed = false;
      // The suggestions for exactly this text are on their way: wait for them instead of asking again.
      if (!res && pending.current?.key === key) {
        try { res = await pending.current.promise; } catch { photonFailed = true; }
      }
      if (!res?.length) res = photonFailed ? await searchNominatim(q) : await searchWithFallback(q);
      if (!res.length) setError('Diese Adresse haben wir nicht gefunden. Prüf die Schreibweise und gib die Postleitzahl mit an.');
      else choose(res[0]);
    } catch {
      setError('Die Adresssuche ist gerade nicht erreichbar. Bitte versuch es in einem Moment noch einmal.');
    } finally {
      setSubmitting(false);
    }
  };

  const onKey = (e) => {
    if (!open || !items.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % items.length); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a <= 0 ? items.length - 1 : a - 1)); }
    if (e.key === 'Escape') setOpen(false);
  };

  return (
    <motion.div {...stepMotion} className="pv-wrap">
      <div className="pv-hero">
        <p className="pv-eyebrow" style={{ position: 'relative' }}>Solarrechner für dein Haus</p>
        <h1 className="pv-grad-white">Was bringt Solar auf deinem Dach?</h1>
        <p className="sub">{hasGoogle
          ? 'Gib deine Adresse ein. Wir vermessen dein Dach automatisch und zeigen dir in zwei Minuten, was du sparst.'
          : 'Gib deine Adresse ein, zeichne dein Dach auf dem Satellitenbild ein und sieh in zwei Minuten, was du sparst.'}</p>

        <form className="pv-search" ref={boxRef} onSubmit={submit} role="search">
          <div className="pv-search-box">
            <MapPin size={20} color="#ffb02e" aria-hidden="true" />
            <input
              id="pv-address"
              aria-label="Adresse deines Hauses"
              role="combobox"
              aria-expanded={open}
              aria-controls="pv-sugg"
              aria-autocomplete="list"
              aria-activedescendant={active >= 0 ? `pv-sugg-${active}` : undefined}
              autoComplete="street-address"
              placeholder="Straße, Hausnummer, Ort"
              value={q}
              onChange={(e) => { setQ(e.target.value); setError(''); }}
              onFocus={() => {
                if (items.length) setOpen(true);
                tileSession(); // open the satellite session now, so the roof step shows imagery sooner
              }}
              onKeyDown={onKey}
            />
            <button className="pv-btn" type="submit" disabled={submitting}>
              {loading || submitting ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Search size={18} aria-hidden="true" />}
              Dach finden
            </button>
          </div>
          {open && (
            <ul className="pv-sugg" id="pv-sugg" role="listbox" aria-label="Vorschläge">
              {items.map((f, i) => {
                const l = labelOf(f);
                return (
                  <li
                    key={`${l.full}-${i}`}
                    id={`pv-sugg-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onPointerDown={(e) => { e.preventDefault(); choose(f); }}
                  >
                    <MapPin size={18} color="#a3a3ad" style={{ marginTop: 3, flex: 'none' }} aria-hidden="true" />
                    <span>
                      <span className="l1" style={{ display: 'block' }}>{l.line1 || l.line2}</span>
                      {l.line1 && <span className="l2" style={{ display: 'block' }}>{l.line2}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {error && <p className="pv-err" role="alert">{error}</p>}
        </form>

        <div className="pv-trust">
          <span><Check />Kostenlos und unverbindlich</span>
          <span><Check />Echte Modulbelegung auf deinem Dach</span>
          <span><Check />Alle Annahmen offen</span>
        </div>
        <GoogleBadge />
      </div>

      <div className="pv-how">
        {hasGoogle
          ? <div className="pv-card"><span className="n">1</span><h3>Dach vermessen</h3><p className="pv-hint">Wir erkennen Dachflächen, Neigung und Verschattung automatisch aus dem Luftbild.</p></div>
          : <div className="pv-card"><span className="n">1</span><h3>Dach einzeichnen</h3><p className="pv-hint">Tippe die Ecken deiner Dachfläche auf dem Satellitenbild an.</p></div>}
        <div className="pv-card"><span className="n">2</span><h3>Module sehen</h3><p className="pv-hint">Wir legen die Module mit Randabstand auf dein Dach und zählen, wie viele passen.</p></div>
        <div className="pv-card"><span className="n">3</span><h3>Ersparnis kennen</h3><p className="pv-hint">Ertrag, Kosten, Amortisation und 25 Jahre im Vergleich. Nachvollziehbar gerechnet.</p></div>
      </div>

      <StatsRow />
      <References sub="Anlagen, die wir gebaut haben, mit dem, was sie ihren Besitzern im Jahr bringen." />
      <Reviews />
      <div style={{ height: 64 }} />
    </motion.div>
  );
}
