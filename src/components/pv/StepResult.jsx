import { useEffect, useRef, useState } from 'react';
import { Share2, Check as CheckIcon } from 'lucide-react';
import { motion } from 'framer-motion';
import { MapContainer, TileLayer, Polygon, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ASSUMPTIONS, fmt } from '@/lib/savings';
import { MODULE, SETBACK_M } from '@/lib/roofGeometry';
import { Num, Range, stepMotion } from './ui';
import SavingsChart from './SavingsChart';
import { ESRI_URL, ESRI_ATTR, MODULE_STYLE } from './StepRoof';
import { useGoogleTiles, GoogleTileLayer } from './RoofAuto';
import { References, Reviews, GoogleBadge } from './trust';
import confetti from 'canvas-confetti';

/** One short burst in the brand colours the first time a result is shown. */
function useCelebrate() {
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    try { if (sessionStorage.getItem('pv-celebrated')) return undefined; sessionStorage.setItem('pv-celebrated', '1'); } catch { /* ignore */ }
    const t = setTimeout(() => {
      const opts = { particleCount: 70, spread: 70, startVelocity: 38, ticks: 180, gravity: 1.1, scalar: 0.9, zIndex: 1040, colors: ['#ffd27a', '#ffb02e', '#ff7a1a', '#ffffff', '#5ee0a0'], disableForReducedMotion: true };
      confetti({ ...opts, angle: 60, origin: { x: 0, y: 0.75 } });
      confetti({ ...opts, angle: 120, origin: { x: 1, y: 0.75 } });
    }, 650);
    return () => clearTimeout(t);
  }, []);
}

function FitFaces({ faces }) {
  const map = useMap();
  useEffect(() => {
    const pts = faces.filter((f) => !f.manual).flatMap((f) => (f.auto ? f.modules.flat() : f.points));
    if (pts.length >= 3) map.fitBounds(L.latLngBounds(pts).pad(0.35), { maxZoom: 20 });
  }, [map, faces]);
  return null;
}

function RoofPreview({ data, faces, pkg, auto }) {
  const drawn = faces.filter((f) => f.closed && !f.manual);
  const tiles = useGoogleTiles(auto ? [data.lat, data.lng] : null);
  return (
    <div className="pv-res-map">
      <MapContainer
        center={[data.lat, data.lng]}
        zoom={20}
        maxZoom={21}
        zoomControl={false}
        dragging={false}
        scrollWheelZoom={false}
        doubleClickZoom={false}
        touchZoom={false}
        keyboard={false}
        attributionControl
      >
        {auto ? <GoogleTileLayer tiles={tiles} /> : <TileLayer url={ESRI_URL} attribution={ESRI_ATTR} maxNativeZoom={19} maxZoom={21} />}
        <FitFaces faces={faces} />
        {drawn.filter((f) => !f.auto).map((f) => (
          <Polygon key={f.id} positions={f.points} pathOptions={{ color: '#ffb02e', weight: 2, fillOpacity: 0.06, interactive: false }} />
        ))}
        {drawn.flatMap((f) => f.modules.slice(0, pkg.shown[f.id] || 0).map((m, i) => (
          <Polygon key={`${f.id}-${i}`} positions={m} pathOptions={MODULE_STYLE} />
        )))}
      </MapContainer>
      <div className="tag"><b>{pkg.count} Module</b> · {fmt.one(pkg.kwp)} kWp · {fmt.int(Math.round(pkg.kwh / 10) * 10)} kWh im Jahr</div>
    </div>
  );
}

// Solar is usually a household decision: one tap sends the result to a partner.
function ShareButton({ pkg }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const text = `Unser Dach kann mit Solar rund ${fmt.eur(pkg.calc.year1)} im Jahr sparen: ${pkg.count} Module, ${fmt.one(pkg.kwp)} kWp. Rechne es selbst nach:`;
    const url = window.location.origin + window.location.pathname;
    if (navigator.share) {
      try { await navigator.share({ title: 'Unser Solar-Ergebnis', text, url }); } catch { /* closed by the user */ }
      return;
    }
    try { await navigator.clipboard.writeText(`${text} ${url}`); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* no clipboard */ }
  };
  return (
    <button type="button" className="pv-ghost pv-share" onClick={share}>
      {copied ? <CheckIcon size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
      {copied ? 'Link kopiert' : 'Mit Partner teilen'}
    </button>
  );
}

export default function StepResult({ data, faces, auto, packages, selectedId, onSelect, usage, setUsage, growth, setGrowth, onNext }) {
  const pkg = packages.find((p) => p.id === selectedId) || packages[0];
  const r = pkg.calc;
  useCelebrate();
  const payTxt = r.payback === null ? 'über 25 J.' : `${fmt.one(r.payback)} J.`;

  // On phones the packages are a swipeable row. Start on the chosen package and show dots.
  const rowRef = useRef(null);
  const [slide, setSlide] = useState(0);
  const cardStep = (el) => (el.children[1] ? el.children[1].offsetLeft - el.children[0].offsetLeft : el.clientWidth);
  useEffect(() => {
    const el = rowRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 4) return;
    const i = Math.max(0, packages.findIndex((p) => p.id === pkg.id));
    el.scrollLeft = i * cardStep(el);
    setSlide(i);
    // only when the step opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onRowScroll = (e) => setSlide(Math.round(e.currentTarget.scrollLeft / cardStep(e.currentTarget)));
  const goSlide = (i) => { const el = rowRef.current; if (el) el.scrollTo({ left: i * cardStep(el), behavior: 'smooth' }); };

  const rows = [
    ['Modul', `${MODULE.wattPeak} Watt, ${MODULE.heightM} × ${MODULE.widthM} m`],
    ['Randabstand auf dem Dach', `${fmt.int(SETBACK_M * 100)} cm`],
    ['Ertrag', auto ? 'aus Googles Solardaten je Modul, inklusive Verschattung, abzüglich 15 % Wechselrichter- und Leitungsverluste' : 'nach Breitengrad, Ausrichtung und Neigung jeder Dachfläche'],
    ['Dachvermessung', auto ? 'automatisch aus Luftbild und 3D-Daten (Google Solar API)' : 'von dir eingezeichnet'],
    ['Preis Photovoltaik', `${fmt.int(ASSUMPTIONS.pvBase)} € + ${fmt.int(ASSUMPTIONS.pvPerKwp)} € je kWp, ohne MwSt.`],
    ['Preis Speicher', `${fmt.int(ASSUMPTIONS.batteryBase)} € + ${fmt.int(ASSUMPTIONS.batteryPerKwh)} € je kWh`],
    ['Einspeisevergütung', `${fmt.one(ASSUMPTIONS.feedIn * 100)} ct/kWh bis 10 kWp, ${fmt.one(ASSUMPTIONS.feedInAbove10 * 100)} ct darüber, 25 Jahre gleich`],
    ['Betriebskosten', `${fmt.int(ASSUMPTIONS.opexShare * 100)} % der Investition pro Jahr`],
    ['Leistungsverlust der Module', `${fmt.one(ASSUMPTIONS.degradation * 100)} % pro Jahr`],
    ['Eigenverbrauch ohne Speicher', 'je nach Anlagengröße etwa 20 bis 40 % des Verbrauchs, mehr mit E-Auto und Wärmepumpe'],
    ['CO₂ im Strommix', `${fmt.int(ASSUMPTIONS.co2PerKwh * 1000)} g pro kWh`],
  ];

  return (
    <motion.div {...stepMotion} className="pv-wrap pv-step">
      <div className="pv-head">
        <p className="pv-eyebrow">Dein Ergebnis</p>
        <h2 className="pv-grad-white">Dein Dach kann {fmt.eur(r.year1)} im Jahr sparen.</h2>
        <p>{data.address}</p>
        <div className="pv-res-actions"><GoogleBadge compact /><ShareButton pkg={pkg} /></div>
      </div>

      <div className="pv-res-hero">
        <RoofPreview data={data} faces={faces} pkg={pkg} auto={auto} />
        <div className="pv-res-main">
          <div className="k">Ersparnis im ersten Jahr · {pkg.name}</div>
          <div className="big pv-grad-sun"><Num value={r.year1} format={fmt.eur} /></div>
          <p className="sub">Das sind <b><Num value={r.monthly} format={fmt.eur} /></b> im Monat. Mit steigenden Strompreisen wird es jedes Jahr mehr.</p>
          <div className="pv-mini">
            <div><div className="k pv-muted">Gewinnzone ab</div><div className="v">{payTxt}</div></div>
            <div><div className="k pv-muted">Investition</div><div className="v"><Num value={r.invest} format={fmt.eur} /></div></div>
            <div><div className="k pv-muted">Vorteil nach 25 Jahren</div><div className="v" style={{ color: r.gain25 >= 0 ? '#5ee0a0' : '#ff8f8f' }}><Num value={r.gain25} format={fmt.eur} /></div></div>
          </div>
        </div>
      </div>

      <section className="pv-sec">
        <h2>Wähle dein Paket.</h2>
        <p>Alle Pakete sind für dein Dach gerechnet. Die Empfehlung ist das Paket mit dem größten Vorteil nach 25 Jahren.</p>
        <div className="pv-sec-body pv-pkgs" role="radiogroup" aria-label="Pakete" ref={rowRef} onScroll={onRowScroll}>
          {packages.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={p.id === pkg.id}
              className={`pv-pkg${p.id === pkg.id ? ' sel' : ''}`}
              onClick={() => onSelect(p.id)}
            >
              {p.recommended && <span className="badge">Empfehlung</span>}
              <span className="nm">{p.name}</span>
              <span className="ds">{p.desc}</span>
              {p.note && <span className="nt">{p.note}</span>}
              <span className="yr">{fmt.eur(p.calc.year1)}<small> im 1. Jahr</small></span>
              <span className="rows">
                <span><span>Anlage</span><b>{p.count} Module · {fmt.one(p.kwp)} kWp</b></span>
                <span><span>Speicher</span><b>{p.battery ? `${p.calc.batteryKwh} kWh` : 'ohne'}</b></span>
                <span><span>Investition</span><b>{fmt.eur(p.calc.invest)}</b></span>
                <span><span>Gewinnzone ab</span><b>{p.calc.payback === null ? 'über 25 Jahre' : `Jahr ${fmt.one(p.calc.payback)}`}</b></span>
                <span><span>Vorteil nach 25 Jahren</span><b style={{ color: p.calc.gain25 >= 0 ? '#5ee0a0' : '#ff8f8f' }}>{fmt.eur(p.calc.gain25)}</b></span>
              </span>
            </button>
          ))}
        </div>
        <div className="pv-dots" aria-hidden="true">
          {packages.map((p, i) => <button key={p.id} type="button" tabIndex={-1} className={i === slide ? 'on' : ''} onClick={() => goSlide(i)} />)}
        </div>
      </section>

      <section className="pv-sec">
        <h2>25 Jahre Stromkosten im Vergleich.</h2>
        <p>Fahr über die Kurve und sieh für jedes Jahr, was du bis dahin mit und ohne Solar bezahlt hast. Anschaffung und Betrieb sind eingerechnet.</p>
        <div className="pv-card pv-sec-body">
          <SavingsChart cumWithout={r.cumWithout} cumWith={r.cumWith} payback={r.payback} />
        </div>
      </section>

      <div className="pv-tiles pv-sec">
        <div className="pv-tile"><div className="k">Du deckst selbst</div><div className="v"><Num value={r.autarky * 100} format={fmt.int} /><small> % deines Stroms</small></div><p>{Math.round(r.selfRate * 100)} % deines Solarstroms nutzt du selbst, den Rest speist du für {fmt.one(r.feedIn * 100)} ct/kWh ein.</p></div>
        <div className="pv-tile"><div className="k">Dein Solarstrom kostet</div><div className="v"><Num value={r.lcoeCt} format={fmt.one} /><small> ct/kWh</small></div><p>Netzstrom kostet dich heute {Math.round(usage.price * 100)} ct und wird teurer. Dein eigener Strom bleibt 25 Jahre bei diesem Preis.</p></div>
        <div className="pv-tile"><div className="k">Ohne Solar zahlst du in 25 Jahren</div><div className="v"><Num value={r.without25} format={fmt.eur} /></div><p>Für {fmt.int(Math.round(r.consumptionKwh / 100) * 100)} kWh im Jahr, wenn der Strompreis um {fmt.one(growth)} % pro Jahr steigt.</p></div>
        <div className="pv-tile"><div className="k">Ertrag pro Jahr</div><div className="v"><Num value={pkg.kwh} format={(v) => fmt.int(Math.round(v / 10) * 10)} /><small> kWh</small></div><p>{pkg.count} Module mit zusammen {fmt.one(pkg.kwp)} kWp auf deinem Dach.</p></div>
        <div className="pv-tile"><div className="k">CO₂ gespart pro Jahr</div><div className="v"><Num value={r.co2Tons} format={fmt.one} /><small> Tonnen</small></div><p>Gerechnet mit dem deutschen Strommix.</p></div>
        <div className="pv-tile"><div className="k">Betriebskosten</div><div className="v"><Num value={r.opex} format={fmt.eur} /><small> im Jahr</small></div><p>Versicherung, Zähler und Wartung. Sie sind in allen Zahlen schon abgezogen.</p></div>
      </div>

      <References title="Anlagen wie deine." sub="Echte Projekte in ähnlicher Größe, mit dem, was sie im Jahr sparen." nearKwp={pkg.kwp} />

      <section className="pv-sec">
        <h2>Spiel mit den Annahmen.</h2>
        <p>Niemand kennt den Strompreis von morgen. Stell ein, womit du rechnen willst.</p>
        <div className="pv-tweak two pv-sec-body">
          <div className="pv-card"><Range id="pv-r-price" label="Strompreis heute" display={`${Math.round(usage.price * 100)} ct/kWh`} min={0.22} max={0.5} step={0.01} value={usage.price} onChange={(v) => setUsage((u) => ({ ...u, price: Math.round(v * 100) / 100 }))} /></div>
          <div className="pv-card"><Range id="pv-r-grow" label="Anstieg pro Jahr" display={`${fmt.one(growth)} %`} min={0} max={6} step={0.5} value={growth} onChange={setGrowth} /></div>
        </div>
      </section>

      <Reviews />

      <section className="pv-sec">
        <h2>So rechnen wir.</h2>
        <p>Keine Wunschzahlen. Das sind die Werte hinter jeder Zahl auf dieser Seite.</p>
        <div className="pv-assume pv-sec-body">
          {rows.map(([k, v]) => <div key={k}><span>{k}</span><span>{v}</span></div>)}
        </div>
      </section>

      <div className="pv-footer-cta">
        <div className="pv-wrap">
          <div className="sum"><div className="k">{pkg.name}</div><div className="v">{fmt.eur(r.year1)}<small> / Jahr</small></div></div>
          <button type="button" className="pv-btn" onClick={onNext}>Angebot anfordern</button>
        </div>
      </div>
    </motion.div>
  );
}
