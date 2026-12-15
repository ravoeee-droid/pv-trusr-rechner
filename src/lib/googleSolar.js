// Automatic roof measurement with the Google Solar API (buildingInsights:findClosest)
// and Google satellite tiles (Map Tiles API) to show the result.
//
// Key: VITE_GOOGLE_MAPS_API_KEY, a browser key with "Solar API" and "Map Tiles API" enabled,
// restricted to your domain (HTTP referrer) in the Google Cloud Console. Set daily quotas there.
// Without a key the funnel uses manual drawing only.
//
// Google rules this code follows:
// - Solar data is shown on Google imagery only, with the attribution "Enthält Solardaten von Google".
// - Responses are kept in memory for the visit; they are not written to sessionStorage.
// - Manual drawing never happens on Google imagery (tracing Google imagery is not allowed).

import { MODULE } from './roofGeometry';
import { compassLabel } from './roofGeometry';

export const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || import.meta.env.VITE_GOOGLE_SOLAR_API_KEY || '';
export const hasGoogle = Boolean(GOOGLE_KEY);

const DC_TO_AC = 0.85; // inverter and wiring losses, as in Google's own sample
const FLAT_BELOW_DEG = 10;

/**
 * @returns {Promise<{status: 'off'|'ok'|'none'|'error', data?: object}>}
 *   ok: building with at least 4 panel places found; none: no building or no data here.
 */
export async function fetchBuildingInsights(lat, lng, signal) {
  if (!GOOGLE_KEY) return { status: 'off' };
  const base = `https://solar.googleapis.com/v1/buildingInsights:findClosest?location.latitude=${lat.toFixed(7)}&location.longitude=${lng.toFixed(7)}&key=${GOOGLE_KEY}`;
  let lastStatus = 'none';
  // MEDIUM returns HIGH where available; BASE (satellite) widens coverage where there is no aerial imagery
  for (const quality of ['MEDIUM', 'BASE']) {
    let res;
    try {
      res = await fetch(`${base}&requiredQuality=${quality}`, { signal });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      return { status: 'error' };
    }
    if (res.ok) {
      const data = await res.json();
      const sp = data.solarPotential;
      if (!sp?.solarPanels?.length || sp.solarPanels.length < 4 || !sp.roofSegmentStats?.length) return { status: 'none' };
      return { status: 'ok', data };
    }
    if (res.status === 404) { lastStatus = 'none'; continue; }
    if (res.status === 400) continue; // quality value not accepted: try the next one
    return { status: 'error' };
  }
  return { status: lastStatus };
}

// ---------- geometry ----------

const R = 6378137;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

/** Point at `dist` metres from [lat, lng] in direction `heading` (degrees clockwise from north). */
export function offset([lat, lng], dist, heading) {
  const d = dist / R;
  const h = rad(heading);
  const p1 = rad(lat);
  const l1 = rad(lng);
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(h));
  const l2 = l1 + Math.atan2(Math.sin(h) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [deg(p2), deg(l2)];
}

export function distanceM([lat1, lng1], [lat2, lng2]) {
  const dp = rad(lat2 - lat1);
  const dl = rad(lng2 - lng1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Panel outline, same construction as Google's js-solar-potential sample. */
function panelPolygon(panel, sp) {
  const w = sp.panelWidthMeters / 2;
  const h = sp.panelHeightMeters / 2;
  const orientation = panel.orientation === 'PORTRAIT' ? 90 : 0;
  const azimuth = sp.roofSegmentStats[panel.segmentIndex]?.azimuthDegrees ?? 0;
  const c = [panel.center.latitude, panel.center.longitude];
  return [[w, h], [w, -h], [-w, -h], [-w, h]].map(([x, y]) => offset(c, Math.hypot(x, y), deg(Math.atan2(y, x)) + orientation + azimuth));
}

const toLL = (p) => [p.latitude, p.longitude];

// ---------- roof faces ----------

/**
 * Roof segments that carry panels, with Google's yield converted to our module.
 * Each entry: { index, pitch, azimuth, direction, flat, area, panels: [{ poly, kwh }], kwhPerKwp }
 */
export function segmentsOf(data) {
  const sp = data.solarPotential;
  const scale = MODULE.wattPeak / (sp.panelCapacityWatts || 400);
  const bySeg = new Map();
  sp.solarPanels.forEach((p) => {
    if (!bySeg.has(p.segmentIndex)) bySeg.set(p.segmentIndex, []);
    bySeg.get(p.segmentIndex).push({ poly: panelPolygon(p, sp), kwh: p.yearlyEnergyDcKwh * DC_TO_AC * scale });
  });
  return [...bySeg.entries()].map(([index, panels]) => {
    const s = sp.roofSegmentStats[index] || {};
    const pitch = Math.round(s.pitchDegrees || 0);
    const azimuth = s.azimuthDegrees ?? 180;
    const flat = pitch < FLAT_BELOW_DEG;
    const kwh = panels.reduce((t, p) => t + p.kwh, 0);
    return {
      index,
      pitch,
      azimuth,
      flat,
      direction: flat ? 'Flachdach' : compassLabel(azimuth),
      area: s.stats?.areaMeters2 || 0,
      center: s.center ? toLL(s.center) : null,
      panels,
      kwhPerKwp: kwh / ((panels.length * MODULE.wattPeak) / 1000),
    };
  }).sort((a, b) => b.kwhPerKwp - a.kwhPerKwp);
}

/** Segments worth using by default: at least 70 % of the specific yield of the best one. */
export function defaultEnabled(segments) {
  const best = segments[0]?.kwhPerKwp || 0;
  return Object.fromEntries(segments.map((s) => [s.index, s.kwhPerKwp >= best * 0.7]));
}

/** Faces in the same shape the rest of the funnel uses (see roofModel.deriveFace). */
export function autoFaces(segments, enabled, baseYield) {
  return segments
    .filter((s) => enabled[s.index] !== false)
    .map((s) => {
      const count = s.panels.length;
      const kwp = (count * MODULE.wattPeak) / 1000;
      const kwh = s.panels.reduce((t, p) => t + p.kwh, 0);
      return {
        id: `g${s.index}`,
        auto: true,
        closed: true,
        segmentIndex: s.index,
        flat: s.flat,
        pitch: s.pitch,
        azimuth: s.azimuth,
        direction: s.direction,
        realArea: s.area,
        planArea: s.area,
        points: [],
        modules: s.panels.map((p) => p.poly),
        count,
        kwp,
        kwh,
        factor: Math.min(1.15, s.kwhPerKwp / baseYield),
      };
    });
}

export function imageryLabel(data) {
  const q = { HIGH: 'Luftbild in hoher Auflösung', MEDIUM: 'Luftbild', BASE: 'Satellitenbild', LOW: 'Satellitenbild' }[data.imageryQuality] || 'Bilddaten';
  const y = data.imageryDate?.year;
  return y ? `${q} von ${y}` : q;
}

// ---------- Google satellite tiles (Map Tiles API) ----------

let sessionPromise = null;

/** One tile session per page load. */
export function tileSession() {
  if (!GOOGLE_KEY) return Promise.resolve(null);
  if (!sessionPromise) {
    sessionPromise = fetch(`https://tile.googleapis.com/v1/createSession?key=${GOOGLE_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mapType: 'satellite', language: 'de-DE', region: 'DE' }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.session || null)
      .catch(() => null);
    sessionPromise.then((s) => { if (!s) sessionPromise = null; });
  }
  return sessionPromise;
}

/** Copyright text and highest zoom with imagery around a point. */
export async function tileViewport(session, [lat, lng]) {
  const d = 0.002;
  const url = `https://tile.googleapis.com/tile/v1/viewport?session=${session}&key=${GOOGLE_KEY}&zoom=20&north=${lat + d}&south=${lat - d}&east=${lng + d}&west=${lng - d}`;
  try {
    const r = await fetch(url);
    if (!r.ok) return { copyright: '', maxZoom: 20 };
    const j = await r.json();
    const maxZoom = Math.max(18, ...(j.maxZoomRects || []).map((m) => m.maxZoom || 0));
    return { copyright: j.copyright || '', maxZoom: Math.min(21, maxZoom) };
  } catch {
    return { copyright: '', maxZoom: 20 };
  }
}

export const tileUrl = (session) => `https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${session}&key=${GOOGLE_KEY}`;
