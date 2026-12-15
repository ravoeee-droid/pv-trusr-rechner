import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { MapContainer, TileLayer, Polygon, Polyline, Marker, ZoomControl, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Undo2, Plus, Trash2, Info, PenLine, X, Sparkles, MousePointerClick } from 'lucide-react';
import { southmostEdgeIndex, makeProjection } from '@/lib/roofGeometry';
import { deriveFace, totals, DIRECTION_OPTIONS } from '@/lib/roofModel';
import RoofAuto from './RoofAuto';
import { fmt } from '@/lib/savings';
import { MAX_MODULES, MAX_KWP } from '@/lib/packages';
import { Num, Range, stepMotion } from './ui';

export const ESRI_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
export const ESRI_ATTR = 'Bild: Esri, Maxar, Earthstar Geographics';

// 44 px touch target around a small visible dot
const vIcon = (cls) => L.divIcon({ className: '', html: `<div class="pv-vhit"><div class="pv-vertex ${cls}"></div></div>`, iconSize: [44, 44], iconAnchor: [22, 22] });
const ICON_POINT = vIcon('');
const ICON_FIRST = vIcon('first');
const ICON_EDIT = vIcon('edit');
const ICON_HOME = L.divIcon({ className: '', html: '<div class="pv-home"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });

export const MODULE_STYLE = { color: '#a9c4ff', weight: 0.7, fillColor: '#2047b8', fillOpacity: 0.88, interactive: false };

let nextId = 1;
const newFace = () => ({ id: `f${Date.now()}${nextId++}`, points: [], eave: 0, pitch: 35, closed: false });

const coarsePointer = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

/**
 * A 10 × 5 m rectangle just south of the address point (about one side of a gable roof),
 * ready to be dragged onto the roof edges. Much easier on a phone than tapping corners.
 */
function presetFace(lat, lng) {
  const proj = makeProjection([[lat, lng]]);
  const pts = [[-5, -5], [5, -5], [5, 0], [-5, 0]].map((xy) => proj.toLatLng(xy));
  return { id: `f${Date.now()}${nextId++}`, points: pts, eave: southmostEdgeIndex(pts), pitch: 35, closed: true, preset: true };
}

/** Chooses automatic measurement or manual drawing. */
export default function StepRoof(props) {
  const { solar, roofMode, setRoofMode } = props;
  if (roofMode !== 'manual' && (solar.status === 'loading' || solar.status === 'ok')) {
    return (
      <RoofAuto
        key="auto"
        data={props.data}
        solar={solar}
        segments={props.segments}
        enabled={props.enabled}
        setEnabled={props.setEnabled}
        faces={props.autoFaces}
        onManual={() => setRoofMode('manual')}
        onNext={props.onNext}
      />
    );
  }
  return (
    <RoofManual
      key="manual"
      {...props}
      notice={solar.status === 'none' || solar.status === 'error' ? solar.status : null}
      onAuto={solar.status === 'ok' ? () => setRoofMode('auto') : null}
    />
  );
}

function ClickCatcher({ onClick }) {
  useMapEvents({ click: (e) => onClick([e.latlng.lat, e.latlng.lng]) });
  return null;
}

function InitialView({ lat, lng, faces }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const pts = faces.filter((f) => !f.manual).flatMap((f) => f.points);
    if (pts.length >= 3) map.fitBounds(L.latLngBounds(pts).pad(0.6), { maxZoom: 20 });
    else map.setView([lat, lng], 20);
  }, [map, lat, lng, faces]);
  return null;
}

const PITCH_PRESETS = [[0, 'Flach'], [15, '15°'], [25, '25°'], [35, '35°'], [45, '45°']];

function RoofManual({ data, faces, setFaces, baseYield, onNext, notice, onAuto }) {
  const [activeId, setActiveId] = useState(null);
  const [manualOpen, setManualOpen] = useState(false);

  // start drawing right away
  useEffect(() => {
    if (!faces.length) {
      const f = coarsePointer() ? presetFace(data.lat, data.lng) : newFace();
      setFaces([f]);
      setActiveId(f.id);
    } else if (!activeId) {
      setActiveId(faces[faces.length - 1].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const derived = useMemo(() => faces.map((f) => deriveFace(f, baseYield)), [faces, baseYield]);
  const sum = totals(derived);
  const active = faces.find((f) => f.id === activeId);
  const drawing = !!active && !active.closed && !active.manual;

  const update = (id, patch) => setFaces((fs) => fs.map((f) => (f.id === id ? { ...f, ...(typeof patch === 'function' ? patch(f) : patch) } : f)));

  const addPoint = (pt) => {
    if (!drawing) return;
    update(active.id, (f) => ({ points: [...f.points, pt] }));
  };

  const closeFace = () => {
    if (!active || active.points.length < 3) return;
    update(active.id, (f) => ({ closed: true, eave: southmostEdgeIndex(f.points) }));
  };

  const undo = () => {
    if (!active) return;
    update(active.id, (f) => ({ points: f.points.slice(0, -1) }));
  };

  const addFace = () => {
    const f = newFace();
    setFaces((fs) => [...fs.filter((x) => x.closed || x.manual || x.points.length), f]);
    setActiveId(f.id);
  };

  const removeFace = (id) => {
    const rest = faces.filter((f) => f.id !== id);
    if (!rest.length) {
      const f = newFace();
      setFaces([f]);
      setActiveId(f.id);
    } else {
      setFaces(rest);
      setActiveId(rest[rest.length - 1].id);
    }
  };

  const cancelDrawing = () => {
    const rest = faces.filter((f) => f.id !== active.id);
    setFaces(rest);
    setActiveId(rest.length ? rest[rest.length - 1].id : null);
  };

  // replace the ready-made rectangle with free drawing
  const drawCorners = () => {
    const f = newFace();
    setFaces((fs) => [...fs.filter((x) => x.id !== active?.id), f]);
    setActiveId(f.id);
  };

  const addManual = () => {
    const f = { id: `m${Date.now()}`, manual: true, area: 40, dir: 'S', pitch: 35, closed: true };
    setFaces((fs) => [...fs.filter((x) => x.closed || x.manual), f]);
    setActiveId(f.id);
    setManualOpen(false);
  };

  const closedOthers = derived.filter((f) => f.closed && f.id !== activeId).length;
  let pill = '';
  if (drawing) {
    const n = active.points.length;
    pill = n === 0 ? 'Tippe auf die erste Ecke deiner Dachfläche' : n < 3 ? 'Jetzt die nächste Ecke antippen' : 'Weitere Ecke oder den ersten Punkt antippen';
  } else if (active && active.preset) {
    pill = 'Zieh die Punkte auf die Dachecken';
  } else if (active && !active.manual) {
    pill = 'Tippe auf die untere Dachkante (Traufe)';
  }

  const ready = sum.count > 0 && !drawing;

  return (
    <motion.div {...stepMotion} className="pv-wrap pv-step">
      <div className="pv-head">
        <p className="pv-eyebrow">Schritt 2 · Dein Dach</p>
        <h2>Zeichne deine Dachfläche ein.</h2>
        <p>{active?.preset
          ? 'Zieh die Ecken des Rechtecks auf die Ränder der Dachseite, auf die Module sollen. Wir legen sie mit 40 cm Randabstand auf.'
          : 'Tippe die Ecken der Dachseite an, auf die Module sollen. Wir legen sie mit 40 cm Randabstand auf und zählen, wie viele passen.'}</p>
        {notice && (
          <div className="pv-note" style={{ marginTop: 14 }}><Info size={16} aria-hidden="true" />
            {notice === 'none'
              ? 'Für dieses Haus gibt es noch keine automatischen Messdaten. Einzeichnen dauert nur einen Moment.'
              : 'Die automatische Vermessung ist gerade nicht erreichbar. Einzeichnen dauert nur einen Moment.'}
          </div>
        )}
        {onAuto && (
          <button type="button" className="pv-link" onClick={onAuto} style={{ marginTop: 6 }}>
            <Sparkles size={15} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />Zurück zur automatischen Vermessung
          </button>
        )}
      </div>

      <div className="pv-roof">
        <div className={`pv-map${drawing ? ' drawing' : ''}`}>
          <MapContainer center={[data.lat, data.lng]} zoom={20} maxZoom={21} zoomControl={false} scrollWheelZoom keyboard={false} style={{ height: '100%' }}>
            <InitialView lat={data.lat} lng={data.lng} faces={faces} />
            <ZoomControl position="topright" />
            <TileLayer url={ESRI_URL} attribution={ESRI_ATTR} maxNativeZoom={19} maxZoom={21} />
            <ClickCatcher onClick={addPoint} />
            {!derived.some((f) => f.closed && !f.manual) && !(drawing && active.points.length) && (
              <Marker position={[data.lat, data.lng]} icon={ICON_HOME} interactive={false} />
            )}

            {derived.filter((f) => f.closed && !f.manual).map((f) => {
              const sel = f.id === activeId;
              const n = f.points.length;
              return (
                <FaceLayers
                  key={f.id}
                  face={f}
                  selected={sel}
                  onSelect={() => !drawing && setActiveId(f.id)}
                  onEave={(i) => update(f.id, { eave: i })}
                  onMove={(i, pt) => update(f.id, (x) => ({ points: x.points.map((p, j) => (j === i ? pt : p)), eave: Math.min(x.eave, n - 1), preset: false }))}
                />
              );
            })}

            {drawing && active.points.length > 0 && (
              <>
                <Polyline positions={active.points} pathOptions={{ color: '#ffb02e', weight: 3, interactive: false }} />
                {active.points.length >= 3 && (
                  <Polyline
                    positions={[active.points[active.points.length - 1], active.points[0]]}
                    pathOptions={{ color: '#ffb02e', weight: 2, dashArray: '6 6', opacity: 0.8, interactive: false }}
                  />
                )}
                {active.points.map((p, i) => (
                  <Marker
                    key={i}
                    position={p}
                    icon={i === 0 ? ICON_FIRST : ICON_POINT}
                    eventHandlers={i === 0 ? { click: () => closeFace() } : {}}
                    keyboard={false}
                  />
                ))}
              </>
            )}
          </MapContainer>

          {pill && <div className="pv-map-pill" aria-live="polite">{pill}</div>}

          <div className="pv-map-tools">
            {drawing && active.points.length > 0 && (
              <button type="button" className="pv-ghost" onClick={undo}><Undo2 size={16} aria-hidden="true" />Zurück</button>
            )}
            {drawing && active.points.length >= 3 && (
              <button type="button" className="pv-btn" onClick={closeFace}>Fläche schließen</button>
            )}
            {drawing && closedOthers > 0 && (
              <button type="button" className="pv-ghost" onClick={cancelDrawing}><X size={16} aria-hidden="true" />Abbrechen</button>
            )}
            {!drawing && active?.preset && (
              <button type="button" className="pv-ghost" onClick={drawCorners}><MousePointerClick size={16} aria-hidden="true" />Ecken selbst setzen</button>
            )}
            {!drawing && !active?.preset && (
              <button type="button" className="pv-ghost" onClick={addFace}><Plus size={16} aria-hidden="true" />Weitere Dachfläche</button>
            )}
          </div>
        </div>

        <div className="pv-stack">
          <div className="pv-totals" aria-live="polite">
            <div><div className="k">Module</div><div key={`c${sum.count}`} className={`v${sum.count ? ' bump' : ''}`}>{sum.count}</div></div>
            <div><div className="k">Leistung</div><div className="v"><Num value={sum.kwp} format={fmt.one} /> <span className="pv-muted" style={{ fontSize: 15 }}>kWp</span></div></div>
            <div><div className="k">kWh pro Jahr</div><div className="v"><Num value={sum.kwh} format={(v) => fmt.int(Math.round(v / 10) * 10)} /></div></div>
          </div>

          {sum.kwp > MAX_KWP && (
            <p className="pv-note"><Info size={16} aria-hidden="true" />Auf deine Fläche passen über {MAX_KWP} kWp. Für Einfamilienhäuser rechnen wir die Pakete mit höchstens {MAX_MODULES} Modulen. Größere Anlagen planen wir individuell.</p>
          )}
          {derived.filter((f) => f.closed).length === 0 && (
            <div className="pv-card">
              <h3>So geht es</h3>
              <ol className="pv-list" style={{ marginTop: 14 }}>
                <li><span className="n">1</span><div><b>Ecken antippen</b><span>Folge dem Rand der Dachseite, auf die Module sollen.</span></div></li>
                <li><span className="n">2</span><div><b>Fläche schließen</b><span>Tippe wieder auf den ersten Punkt.</span></div></li>
                <li><span className="n">3</span><div><b>Traufe und Neigung prüfen</b><span>Die untere Dachkante bestimmt die Himmelsrichtung.</span></div></li>
              </ol>
            </div>
          )}

          <div className="pv-faces">
            {derived.filter((f) => f.closed).map((f, idx) => {
              const sel = f.id === activeId;
              return (
                <div key={f.id} className={`pv-face${sel ? ' sel' : ''}`}>
                  <button type="button" className="pv-face-head" aria-expanded={sel} onClick={() => !drawing && setActiveId(f.id)}>
                    <span className="sw" aria-hidden="true" />
                    <span>
                      <span className="t" style={{ display: 'block' }}>Dachfläche {idx + 1}</span>
                      <span className="d" style={{ display: 'block' }}>{f.direction}{f.flat ? '' : ` · ${f.pitch}°`} · {fmt.int(f.realArea)} m²</span>
                    </span>
                    <span className="c">{f.count} Module<small>{fmt.one(f.kwp)} kWp</small></span>
                  </button>
                  {sel && (
                    <div className="pv-face-body">
                      {f.manual ? (
                        <>
                          <Range id={`area-${f.id}`} label="Fläche dieser Dachseite" display={`${f.area} m²`} min={10} max={200} value={f.area} onChange={(v) => update(f.id, { area: v })} />
                          <div>
                            <div style={{ fontSize: 15, marginBottom: 8 }}>Richtung der Dachseite</div>
                            <div className="pv-chips">
                              {DIRECTION_OPTIONS.map(([k, l]) => (
                                <button key={k} type="button" className="pv-chip" aria-pressed={f.dir === k} onClick={() => update(f.id, { dir: k })}>{l}</button>
                              ))}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="pv-kv">
                          <div><div className="k">Richtung</div><div className="v">{f.direction}</div></div>
                          <div><div className="k">Dachfläche</div><div className="v">{fmt.int(f.realArea)} m²</div></div>
                          <div><div className="k">Ertrag</div><div className="v">{Math.round(f.factor * 100)} %</div></div>
                        </div>
                      )}
                      <div>
                        <Range id={`pitch-${f.id}`} label="Dachneigung" display={f.pitch < 10 ? `${f.pitch}° · Flachdach` : `${f.pitch}°`} min={0} max={60} value={f.pitch} onChange={(v) => update(f.id, { pitch: v })} />
                        <div className="pv-chips" style={{ marginTop: 8 }}>
                          {PITCH_PRESETS.map(([v, l]) => (
                            <button key={v} type="button" className="pv-chip" aria-pressed={f.pitch === v} onClick={() => update(f.id, { pitch: v })}>{l}</button>
                          ))}
                        </div>
                      </div>
                      {!f.manual && (
                        <p className="pv-note"><Info size={16} aria-hidden="true" />Die orange Linie ist die Traufe, die untere Dachkante. Stimmt die Richtung nicht, tippe im Bild auf die richtige Kante. Die weißen Punkte kannst du verschieben.</p>
                      )}
                      <div>
                        <button type="button" className="pv-ghost danger" onClick={() => removeFace(f.id)}><Trash2 size={16} aria-hidden="true" />Fläche entfernen</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!manualOpen ? (
            <button type="button" className="pv-link" onClick={() => setManualOpen(true)} style={{ alignSelf: 'flex-start' }}>
              Dach nicht gut zu erkennen? Fläche ohne Zeichnen angeben
            </button>
          ) : (
            <div className="pv-card">
              <h3>Fläche ohne Zeichnen angeben</h3>
              <p className="pv-hint">Gib die Größe einer Dachseite, ihre Richtung und Neigung an. Die Modulzahl schätzen wir dann aus der Fläche.</p>
              <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                <button type="button" className="pv-btn" onClick={addManual}><PenLine size={16} aria-hidden="true" />Dachseite hinzufügen</button>
                <button type="button" className="pv-ghost" onClick={() => setManualOpen(false)}>Abbrechen</button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="pv-footer-cta">
        <div className="pv-wrap">
          <div className="sum">
            <div className="k">{ready ? 'Auf deinem Dach' : 'Noch keine Fläche'}</div>
            <div className="v">{sum.count} Module · {fmt.one(sum.kwp)} kWp</div>
          </div>
          <button type="button" className="pv-btn" disabled={!ready} onClick={onNext}>Weiter</button>
        </div>
      </div>
    </motion.div>
  );
}

function FaceLayers({ face, selected, onSelect, onEave, onMove }) {
  const pts = face.points;
  const eaveA = pts[face.eave % pts.length];
  const eaveB = pts[(face.eave + 1) % pts.length];
  return (
    <>
      <Polygon
        positions={pts}
        bubblingMouseEvents={false}
        eventHandlers={{ click: onSelect }}
        pathOptions={{
          color: selected ? '#ffb02e' : '#ffffff',
          weight: selected ? 2.5 : 1.5,
          fillColor: '#ffb02e',
          fillOpacity: selected ? 0.1 : 0.05,
        }}
      />
      {face.modules.map((m, i) => (
        <Polygon key={i} positions={m} pathOptions={MODULE_STYLE} />
      ))}
      <Polyline positions={[eaveA, eaveB]} pathOptions={{ color: '#ffb02e', weight: selected ? 6 : 4, lineCap: 'round', interactive: false }} />
      {selected && pts.map((p, i) => (
        <Polyline
          key={`e${i}`}
          positions={[p, pts[(i + 1) % pts.length]]}
          bubblingMouseEvents={false}
          eventHandlers={{ click: () => onEave(i) }}
          pathOptions={{ color: '#ffffff', weight: 22, opacity: 0.01 }}
        />
      ))}
      {selected && pts.map((p, i) => (
        <Marker
          key={`v${i}`}
          position={p}
          icon={ICON_EDIT}
          draggable
          keyboard={false}
          eventHandlers={{ drag: (e) => { const ll = e.target.getLatLng(); onMove(i, [ll.lat, ll.lng]); } }}
        />
      ))}
    </>
  );
}
