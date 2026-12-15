// Roof geometry: everything works in a local metric plane around the roof.
// Points come in as [lat, lng] (Leaflet order).

export const MODULE = {
  widthM: 1.134,   // short side
  heightM: 1.722,  // long side
  wattPeak: 430,
  gapM: 0.02,
};
export const SETBACK_M = 0.4; // distance from roof edges, ridge and eaves

const M_PER_DEG_LAT = 110540;

export function makeProjection(points) {
  const lat0 = points.reduce((s, p) => s + p[0], 0) / points.length;
  const lng0 = points.reduce((s, p) => s + p[1], 0) / points.length;
  const mLng = 111320 * Math.cos((lat0 * Math.PI) / 180);
  return {
    lat0,
    lng0,
    toXY: ([lat, lng]) => [(lng - lng0) * mLng, (lat - lat0) * M_PER_DEG_LAT],
    toLatLng: ([x, y]) => [lat0 + y / M_PER_DEG_LAT, lng0 + x / mLng],
  };
}

export function polygonAreaXY(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2; // signed: > 0 counter-clockwise
}

export function planAreaM2(points) {
  if (points.length < 3) return 0;
  const p = makeProjection(points);
  return Math.abs(polygonAreaXY(points.map(p.toXY)));
}

function centroidXY(pts) {
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
}

function pointInPolygon([x, y], pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToSegment([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function minDistToEdges(p, pts) {
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) d = Math.min(d, distToSegment(p, pts[i], pts[(i + 1) % pts.length]));
  return d;
}

/** Index of the longest edge: a sensible default for the eave. */
export function longestEdgeIndex(points) {
  if (points.length < 2) return 0;
  const p = makeProjection(points);
  const xy = points.map(p.toXY);
  let best = 0;
  let bestLen = -1;
  xy.forEach((a, i) => {
    const b = xy[(i + 1) % xy.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > bestLen) { bestLen = l; best = i; }
  });
  return best;
}

/** Index of the edge whose outward side faces most to the south: default eave. */
export function southmostEdgeIndex(points) {
  if (points.length < 3) return 0;
  const p = makeProjection(points);
  const xy = points.map(p.toXY);
  let best = 0;
  let bestScore = -Infinity;
  xy.forEach((a, i) => {
    const b = xy[(i + 1) % xy.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // longer and further south edges win
    const score = -mid[1] + len * 0.25;
    if (score > bestScore) { bestScore = score; best = i; }
  });
  return best;
}

/**
 * Downslope direction of a roof face whose eave is edge i (from point i to i+1).
 * Returns a compass azimuth in degrees: 0 = north, 90 = east, 180 = south, 270 = west.
 */
export function azimuthFromEave(points, eaveIndex) {
  const p = makeProjection(points);
  const xy = points.map(p.toXY);
  const a = xy[eaveIndex];
  const b = xy[(eaveIndex + 1) % xy.length];
  const c = centroidXY(xy);
  const ex = b[0] - a[0];
  const ey = b[1] - a[1];
  let nx = ey;
  let ny = -ex; // one of the two normals
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  // outward = pointing away from the centroid
  if ((mid[0] - c[0]) * nx + (mid[1] - c[1]) * ny < 0) { nx = -nx; ny = -ny; }
  const az = (Math.atan2(nx, ny) * 180) / Math.PI;
  return (az + 360) % 360;
}

export function compassLabel(az) {
  const names = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
  return names[Math.round(az / 45) % 8];
}

/**
 * Lay modules into the polygon.
 * The face is described by its eave edge and pitch. Modules are aligned with the eave.
 * Seen from above, the slope direction is shortened by cos(pitch).
 * For flat roofs (pitch < 10) modules sit on east-west racks; we align them to the eave
 * and count them flat, with a density allowance for walkways.
 */
export function layoutModules(points, eaveIndex, pitchDeg) {
  if (points.length < 3) return { modules: [], count: 0, portrait: true };
  const proj = makeProjection(points);
  const xy = points.map(proj.toXY);
  const a = xy[eaveIndex % xy.length];
  const b = xy[(eaveIndex + 1) % xy.length];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; // along the eave
  // v = upslope = inward normal
  const c = centroidXY(xy);
  let v = [-u[1], u[0]];
  if ((c[0] - a[0]) * v[0] + (c[1] - a[1]) * v[1] < 0) v = [-v[0], -v[1]];

  const toUV = ([x, y]) => [(x - a[0]) * u[0] + (y - a[1]) * u[1], (x - a[0]) * v[0] + (y - a[1]) * v[1]];
  const fromUV = ([s, t]) => [a[0] + s * u[0] + t * v[0], a[1] + s * u[1] + t * v[1]];
  const uv = xy.map(toUV);

  const flat = pitchDeg < 10;
  const cosP = Math.cos(((flat ? 0 : pitchDeg) * Math.PI) / 180);
  const minS = Math.min(...uv.map((p) => p[0]));
  const maxS = Math.max(...uv.map((p) => p[0]));
  const minT = Math.min(...uv.map((p) => p[1]));
  const maxT = Math.max(...uv.map((p) => p[1]));

  const fits = (corners) => corners.every((q) => pointInPolygon(q, uv) && minDistToEdges(q, uv) >= SETBACK_M);

  let best = { cells: [], portrait: true };
  for (const portrait of [true, false]) {
    const w = (portrait ? MODULE.widthM : MODULE.heightM) + MODULE.gapM; // along eave
    const hRoof = (portrait ? MODULE.heightM : MODULE.widthM) + MODULE.gapM; // up the slope
    const h = hRoof * cosP; // as seen from above
    const steps = 5;
    for (let oi = 0; oi < steps; oi++) {
      for (let oj = 0; oj < steps; oj++) {
        const s0 = minS + (w * oi) / steps;
        const t0 = minT + (h * oj) / steps;
        const cells = [];
        for (let t = t0; t + h <= maxT + 1e-6; t += h) {
          for (let s = s0; s + w <= maxS + 1e-6; s += w) {
            const g = MODULE.gapM;
            const corners = [[s, t], [s + w - g, t], [s + w - g, t + h - g * cosP], [s, t + h - g * cosP]];
            if (fits(corners)) cells.push(corners);
          }
        }
        if (cells.length > best.cells.length) best = { cells, portrait };
      }
    }
  }

  // Flat roofs: east-west racks need walkways and spacing; keep ~85 % of a flat fill.
  let cells = best.cells;
  if (flat) cells = cells.filter((_, i) => i % 7 !== 6);

  const modules = cells.map((corners) => corners.map((q) => proj.toLatLng(fromUV(q))));
  return { modules, count: modules.length, portrait: best.portrait };
}

/**
 * Relative yield of a face compared with the best orientation in Germany (south, ~35°).
 * Bilinear interpolation over typical values for Germany.
 */
const TILTS = [0, 15, 30, 45, 60];
const DEVS = [0, 45, 90, 135, 180];
const TABLE = [
  // tilt:  0     15    30    45    60      deviation from south
  [0.87, 0.95, 1.0, 0.98, 0.91], // 0   south
  [0.87, 0.92, 0.95, 0.92, 0.85], // 45  south-east / south-west
  [0.87, 0.84, 0.8, 0.74, 0.66], // 90  east / west
  [0.87, 0.8, 0.7, 0.59, 0.49], // 135 north-east / north-west
  [0.87, 0.74, 0.58, 0.45, 0.36], // 180 north
];
function interp(arr, x) {
  if (x <= arr[0]) return [0, 0];
  for (let i = 0; i < arr.length - 1; i++) if (x <= arr[i + 1]) return [i, (x - arr[i]) / (arr[i + 1] - arr[i])];
  return [arr.length - 2, 1];
}
export function orientationFactor(azimuth, pitchDeg, flat) {
  if (flat) return 0.88; // east-west racks at ~10°
  let dev = Math.abs(((azimuth - 180 + 540) % 360) - 180);
  const [di, df] = interp(DEVS, dev);
  const [ti, tf] = interp(TILTS, Math.min(60, Math.max(0, pitchDeg)));
  const v00 = TABLE[di][ti];
  const v01 = TABLE[di][ti + 1];
  const v10 = TABLE[di + 1][ti];
  const v11 = TABLE[di + 1][ti + 1];
  return (v00 * (1 - tf) + v01 * tf) * (1 - df) + (v10 * (1 - tf) + v11 * tf) * df;
}

/** Specific yield (kWh per kWp and year) for a south roof at ~35° at this latitude. */
export function baseYieldForLatitude(lat) {
  return Math.round(Math.min(1150, Math.max(850, 1100 - (lat - 48) * 40)));
}
