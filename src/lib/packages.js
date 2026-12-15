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
  list.forEach((p) => { p.note = packageNote(p, list); });
  return list;
}

const pct = (v) => `${Math.round(v * 100)} %`;

/**
 * One short sentence per package, so the customer understands why the packages differ:
 * what extra modules or a battery actually add, compared with the next smaller package.
 */
function packageNote(p, list) {
  const c = p.calc;
  const perEuro = (x) => (x.calc.invest ? x.calc.gain25 / x.calc.invest : 0);
  const bestPerEuro = list.reduce((a, b) => (perEuro(b) > perEuro(a) ? b : a), list[0]);
  if (p.id === 'kompakt') {
    if (bestPerEuro === p && !p.recommended) return 'Kleinste Investition mit dem besten Vorteil pro Euro.';
    return `Kleinste Investition. Deckt etwa ${pct(c.autarky)} deines Stroms.`;
  }
  if (p.id === 'solar') {
    const small = list.find((x) => x.id === 'kompakt');
    if (small) {
      const addKwh = p.kwh - small.kwh;
      const addSelf = c.selfKwh - small.calc.selfKwh;
      const feedShare = addKwh > 0 ? 1 - addSelf / addKwh : 0;
      if (feedShare > 0.6) {
        return p.recommended
          ? 'Die zusätzlichen Module speisen vor allem ein und rechnen sich trotzdem: größter Vorteil nach 25 Jahren.'
          : c.gain25 > small.calc.gain25 * 1.1
            ? 'Die zusätzlichen Module speisen vor allem ein, bringen aber trotzdem mehr als Kompakt.'
            : 'Die zusätzlichen Module bringen vor allem Einspeisung, daher kaum mehr Vorteil.';
      }
    }
    return `Nutzt dein ganzes Dach. Deckt etwa ${pct(c.autarky)} deines Stroms.`;
  }
  const noBat = list.find((x) => x.id === 'solar');
  const gain = noBat ? c.autarky - noBat.calc.autarky : 0;
  const lift = `Der Speicher hebt deinen Anteil an eigenem Strom auf etwa ${pct(c.autarky)}${gain > 0.05 ? ` (+${Math.round(gain * 100)} Punkte)` : ''}`;
  return p.recommended ? `${lift}.` : `${lift}. Rechnet sich etwas langsamer, bringt aber mehr Unabhängigkeit.`;
}
