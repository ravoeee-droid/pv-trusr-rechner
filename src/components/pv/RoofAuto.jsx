import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { MapContainer, TileLayer, Polygon, ZoomControl, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Sparkles, Info, PenLine } from 'lucide-react';
import { fmt } from '@/lib/savings';
import { totals } from '@/lib/roofModel';
import { MODULE } from '@/lib/roofGeometry';
import { MAX_MODULES, MAX_KWP } from '@/lib/packages';
import { tileSession, tileViewport, tileUrl, imageryLabel, distanceM } from '@/lib/googleSolar';
import { MODULE_STYLE } from './StepRoof';
import { stepMotion } from './ui';

export const GOOGLE_SOLAR_ATTR = 'Enthält Solardaten von Google';
const OFF_STYLE = { color: '#a9c4ff', weight: 0.6, dashArray: '2 3', fillColor: '#2047b8', fillOpacity: 0.22 };

/** Google satellite tiles for a location; null until the session is ready. */
export function useGoogleTiles(center) {
  const [tiles, setTiles] = useState(null);
  const lat = center?.[0];
  const lng = center?.[1];
  useEffect(() => {
    if (lat == null) return undefined;
    let alive = true;
    tileSession().then(async (session) => {
      if (!session || !alive) return;
      const vp = await tileViewport(session, [lat, lng]);
      if (alive) setTiles({ url: tileUrl(session), maxNativeZoom: vp.maxZoom, attribution: `Google Maps${vp.copyright ? ` · ${vp.copyright}` : ''} · ${GOOGLE_SOLAR_ATTR}` });
    });
    return () => { alive = false; };
  }, [lat, lng]);
  return tiles;
}

export function GoogleTileLayer({ tiles }) {
  if (!tiles) return null;
  return <TileLayer key={tiles.url} url={tiles.url} attribution={tiles.attribution} maxNativeZoom={tiles.maxNativeZoom} maxZoom={21} />;
}

function FitPanels({ segments, fallback }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    const pts = segments.flatMap((s) => s.panels.flatMap((p) => p.poly));
    if (pts.length) {
      done.current = true;
      map.fitBounds(L.latLngBounds(pts).pad(0.45), { maxZoom: 20 });
    } else {
      map.setView(fallback, 20);
    }
  }, [map, segments, fallback]);
  return null;
}

/** Panels appear one after another once the measurement is in. */
function useReveal(total) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!total) { setN(0); return undefined; }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(total); return undefined; }
    const start = performance.now();
    const dur = Math.min(1600, 300 + total * 25);
    let raf;
    const tick = (t) => {
      const k = Math.min(1, (t - start) / dur);
      setN(Math.ceil(total * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [total]);
  return n;
}

export default function RoofAuto({ data, solar, segments, enabled, setEnabled, faces, onManual, onNext }) {
  const loading = solar.status === 'loading';
  const tiles = useGoogleTiles([data.lat, data.lng]);
  const sum = totals(faces);
  const allPanels = useMemo(() => segments.flatMap((s) => s.panels.map((p) => ({ ...p, seg: s.index }))), [segments]);
  const shown = useReveal(loading ? 0 : allPanels.length);
  const offCount = segments.filter((s) => enabled[s.index] === false).length;
  const toggle = (i) => setEnabled((e) => ({ ...e, [i]: e[i] === false }));
  const far = solar.data?.center ? distanceM([data.lat, data.lng], [solar.data.center.latitude, solar.data.center.longitude]) > 30 : false;

  return (
    <motion.div {...stepMotion} className="pv-wrap pv-step">
      <div className="pv-head">
        <p className="pv-eyebrow">Schritt 2 · Dein Dach</p>
        <h2>{loading ? 'Wir vermessen dein Dach.' : 'Dein Dach ist vermessen.'}</h2>
        <p>{loading
          ? 'Aus Luftbild und 3D-Daten bestimmen wir jede Dachfläche, ihre Neigung, Richtung und Verschattung.'
          : 'Jedes Modul sitzt dort, wo es am meisten Sonne bekommt. Tippe eine Dachfläche an, um sie dazu- oder wegzunehmen.'}</p>
      </div>

      <div className="pv-roof">
        <div className="pv-map">
          <MapContainer center={[data.lat, data.lng]} zoom={20} maxZoom={21} zoomControl={false} scrollWheelZoom keyboard={false} style={{ height: '100%' }}>
            <FitPanels segments={segments} fallback={[data.lat, data.lng]} />
            <ZoomControl position="topright" />
            <GoogleTileLayer tiles={tiles} />
            {allPanels.slice(0, shown).map((p, i) => (
              <Polygon
                key={i}
                positions={p.poly}
                bubblingMouseEvents={false}
                eventHandlers={{ click: () => toggle(p.seg) }}
                pathOptions={enabled[p.seg] === false ? OFF_STYLE : { ...MODULE_STYLE, interactive: true }}
              />
            ))}
          </MapContainer>
          {loading && <div className="pv-scan" aria-hidden="true"><i /></div>}
          <div className="pv-map-pill" aria-live="polite">
            {loading ? <><span className="pv-spark" aria-hidden="true" />Dach wird vermessen …</> : `${sum.count} Module auf ${faces.length} ${faces.length === 1 ? 'Dachfläche' : 'Dachflächen'}`}
          </div>
        </div>

        <div className="pv-stack">
          <div className="pv-ai">
            <span className="ic"><Sparkles size={18} aria-hidden="true" /></span>
            <span>
              <b>{loading ? 'Automatische Vermessung läuft' : 'Automatisch vermessen'}</b>
              <span>{loading ? 'Dauert nur einen Moment.' : `${imageryLabel(solar.data)} · Verschattung eingerechnet`}</span>
            </span>
          </div>

          <div className="pv-totals" aria-live="polite">
            <div><div className="k">Module</div><div key={`c${sum.count}`} className={`v${sum.count ? ' bump' : ''}`}>{loading ? '–' : sum.count}</div></div>
            <div><div className="k">Leistung</div><div className="v">{loading ? '–' : fmt.one(sum.kwp)} <span className="pv-muted" style={{ fontSize: 15 }}>kWp</span></div></div>
            <div><div className="k">kWh pro Jahr</div><div className="v">{loading ? '–' : fmt.int(Math.round(sum.kwh / 10) * 10)}</div></div>
          </div>

          {loading ? (
            <div className="pv-faces">
              {[0, 1].map((i) => <div key={i} className="pv-face pv-skel" />)}
            </div>
          ) : (
            <div className="pv-faces" role="group" aria-label="Dachflächen">
              {segments.map((s, i) => {
                const on = enabled[s.index] !== false;
                const kwp = (s.panels.length * MODULE.wattPeak) / 1000;
                return (
                  <button key={s.index} type="button" role="switch" aria-checked={on} className={`pv-face pv-seg-row${on ? ' sel' : ' off'}`} onClick={() => toggle(s.index)}>
                    <span className="pv-face-head" style={{ pointerEvents: 'none' }}>
                      <span className="sw" aria-hidden="true" />
                      <span>
                        <span className="t" style={{ display: 'block' }}><span className="pv-hide-sm">Dachfläche {i + 1} · </span>{s.direction}</span>
                        <span className="d" style={{ display: 'block' }}>{s.flat ? 'flach' : `${s.pitch}° Neigung`} · {fmt.int(s.area)} m² · {fmt.int(s.kwhPerKwp)} kWh je kWp</span>
                      </span>
                      <span className="c">{s.panels.length} Module<small>{fmt.one(kwp)} kWp</small></span>
                      <span className="tg" aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {!loading && offCount > 0 && (
            <p className="pv-note"><Info size={16} aria-hidden="true" />Flächen mit deutlich weniger Sonne haben wir abgewählt. Du kannst sie mit einem Tipp dazunehmen.</p>
          )}
          {!loading && sum.kwp > MAX_KWP && (
            <p className="pv-note"><Info size={16} aria-hidden="true" />Auf dein Dach passen über {MAX_KWP} kWp. Die Pakete rechnen wir mit höchstens {MAX_MODULES} Modulen. Größere Anlagen planen wir individuell.</p>
          )}
          {!loading && far && (
            <p className="pv-note"><Info size={16} aria-hidden="true" />Wir haben das nächstgelegene Gebäude vermessen. Ist das nicht dein Haus, zeichne es bitte selbst ein.</p>
          )}

          <button type="button" className="pv-link" onClick={onManual} style={{ alignSelf: 'flex-start' }}>
            <PenLine size={15} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
            Falsches Haus oder Dach? Selbst einzeichnen
          </button>
        </div>
      </div>

      <div className="pv-footer-cta">
        <div className="pv-wrap">
          <div className="sum">
            <div className="k">{loading ? 'Einen Moment' : 'Auf deinem Dach'}</div>
            <div className="v">{loading ? 'Dach wird vermessen' : `${sum.count} Module · ${fmt.one(sum.kwp)} kWp`}</div>
          </div>
          <button type="button" className="pv-btn" disabled={loading || !sum.count} onClick={onNext}>Weiter</button>
        </div>
      </div>
    </motion.div>
  );
}
