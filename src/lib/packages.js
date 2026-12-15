import { MODULE } from './roofGeometry';
import { calculateSavings } from './savings';

// Above ~30 kWp other grid rules and tariffs apply; for homes we cap the packages here.
export const MAX_MODULES = 69;
export const MAX_KWP = 30;

/**
 * Builds the packages from the drawn roof.
 * Kompakt: just enough modules for the household (best faces first), no battery.
 * Solar: the whole roof, no battery.
 * Solar + Speicher: the whole roof with a battery sized to consumption.
 * The recommendation is the package with the largest advantage after 25 years.
 */
export function buildPackages({ faces, consumptionKwh, extras, price, growth }) {
  const usable = faces.filter((f) => f.closed && f.count > 0).sort((a, b) => b.factor - a.factor);
  const fullCount = Math.min(MAX_MODULES, usable.reduce((s, f) => s + f.count, 0));
  if (!fullCount) return [];
  const extra = (extras.heatPump ? 3500 : 0) + (extras.ev ? 2500 : 0);
  const totalCons = consumptionKwh + extra;

  // modules in order of quality, with their yield
  const perModule = usable.flatMap((f) => Array.from({ length: f.count }, (_, i) => ({ face: f.id, i, kwh: f.kwh / f.count })));
  const need = Math.max(6, Math.ceil(totalCons * 1.1 / (perModule[0].kwh || 1)));
  const compactCount = Math.min(fullCount, need);

  const make = (id, name, desc, count, battery) => {
    const chosen = perModule.slice(0, count);
    const kwh = chosen.reduce((s, m) => s + m.kwh, 0);
    const kwp = (count * MODULE.wattPeak) / 1000;
    const calc = calculateSavings({ productionKwh: kwh, kwp, consumptionKwh, heatPump: extras.heatPump, ev: extras.ev, battery, price, growth });
    const shown = {};
    chosen.forEach((m) => { shown[m.face] = (shown[m.face] || 0) + 1; });
    return { id, name, desc, count, kwp, kwh, battery, calc, shown };
  };

  const list = [];
  if (compactCount < fullCount * 0.85) list.push(make('kompakt', 'Kompakt', 'So viel wie dein Haushalt braucht', compactCount, false));
  list.push(make('solar', 'Ganzes Dach', 'Alle Module, Überschuss wird eingespeist', fullCount, false));
  list.push(make('speicher', 'Ganzes Dach + Speicher', 'Solarstrom auch abends und nachts', fullCount, true));

  let best = list[0];
  list.forEach((p) => { if (p.calc.gain25 > best.calc.gain25) best = p; });
  best.recommended = true;
  return list;
}
