import {
  MODULE,
  planAreaM2,
  azimuthFromEave,
  compassLabel,
  layoutModules,
  orientationFactor,
} from './roofGeometry';

export const FLAT_BELOW_DEG = 10;

const DIRS = { N: 0, NO: 45, O: 90, SO: 135, S: 180, SW: 225, W: 270, NW: 315 };
export const DIRECTION_OPTIONS = [
  ['S', 'Süd'], ['SW', 'Südwest'], ['SO', 'Südost'], ['W', 'West'], ['O', 'Ost'], ['NW', 'Nordwest'], ['NO', 'Nordost'], ['N', 'Nord'],
];

/** Face entered without drawing: area of the roof surface, direction and pitch. */
function deriveManual(face, baseYield) {
  const flat = face.pitch < FLAT_BELOW_DEG;
  const azimuth = DIRS[face.dir] ?? 180;
  const moduleArea = (MODULE.widthM + MODULE.gapM) * (MODULE.heightM + MODULE.gapM);
  // edges, ridge, chimneys and windows typically leave ~70 % of a roof surface usable
  const count = Math.max(0, Math.floor((face.area * (flat ? 0.6 : 0.7)) / moduleArea));
  const kwp = (count * MODULE.wattPeak) / 1000;
  const factor = orientationFactor(azimuth, face.pitch, flat);
  return {
    ...face, closed: true, flat, planArea: face.area, realArea: face.area, azimuth,
    direction: flat ? 'Flachdach' : compassLabel(azimuth), modules: [], count, kwp, factor, kwh: kwp * baseYield * factor,
  };
}

export function deriveFace(face, baseYield) {
  if (face.manual) return deriveManual(face, baseYield);
  const closed = face.closed && face.points.length >= 3;
  if (!closed) return { ...face, closed: false, count: 0, modules: [], kwp: 0, kwh: 0, planArea: 0, realArea: 0 };
  const flat = face.pitch < FLAT_BELOW_DEG;
  const planArea = planAreaM2(face.points);
  const realArea = flat ? planArea : planArea / Math.cos((face.pitch * Math.PI) / 180);
  const azimuth = azimuthFromEave(face.points, face.eave);
  const layout = layoutModules(face.points, face.eave, face.pitch);
  const kwp = (layout.count * MODULE.wattPeak) / 1000;
  const factor = orientationFactor(azimuth, face.pitch, flat);
  return {
    ...face,
    closed: true,
    flat,
    planArea,
    realArea,
    azimuth,
    direction: flat ? 'Flachdach' : compassLabel(azimuth),
    modules: layout.modules,
    count: layout.count,
    portrait: layout.portrait,
    kwp,
    factor,
    kwh: kwp * baseYield * factor,
  };
}

export function totals(faces) {
  return faces.reduce(
    (t, f) => ({
      count: t.count + (f.count || 0),
      kwp: t.kwp + (f.kwp || 0),
      kwh: t.kwh + (f.kwh || 0),
      area: t.area + (f.realArea || 0),
    }),
    { count: 0, kwp: 0, kwh: 0, area: 0 },
  );
}
