import { motion } from 'framer-motion';
import { Flame, Car } from 'lucide-react';
import { ASSUMPTIONS, fmt } from '@/lib/savings';
import { Toggle, stepMotion } from './ui';
import { ReviewTicker } from './trust';

export default function StepExtras({ extras, setExtras, preview, onNext }) {
  const set = (k) => (v) => setExtras((e) => ({ ...e, [k]: v }));
  return (
    <motion.div {...stepMotion} className="pv-wrap pv-narrow pv-step">
      <div className="pv-head">
        <p className="pv-eyebrow">Schritt 4 · Extras</p>
        <h2>Heizt oder fährt ihr mit Strom?</h2>
        <p>Eine Wärmepumpe oder ein E-Auto verbraucht viel Strom, und genau dafür ist Solarstrom am wertvollsten.</p>
      </div>
      <div className="pv-stack">
        <Toggle
          id="pv-wp"
          checked={extras.heatPump}
          onChange={set('heatPump')}
          icon={<Flame size={24} color="#f5f5f7" />}
          title="Wärmepumpe"
          desc={`Vorhanden oder geplant. Wir rechnen mit ${fmt.int(ASSUMPTIONS.heatPumpKwh)} kWh Strom mehr pro Jahr.`}
        />
        <Toggle
          id="pv-ev"
          checked={extras.ev}
          onChange={set('ev')}
          icon={<Car size={24} color="#f5f5f7" />}
          title="Elektroauto"
          desc={`Vorhanden oder geplant, zu Hause geladen. Wir rechnen mit ${fmt.int(ASSUMPTIONS.evKwh)} kWh mehr pro Jahr.`}
        />
        <div className="pv-callout" aria-live="polite">
          Ohne Speicher nutzt du so etwa <b>{Math.round(preview.selfRate * 100)} %</b> deines Solarstroms selbst. Ob sich ein Speicher für dich lohnt, siehst du gleich im Paketvergleich.
        </div>
        <ReviewTicker />
      </div>
      <div className="pv-footer-cta">
        <div className="pv-wrap pv-narrow">
          <div className="sum"><div className="k">Gleich da</div><div className="v">Deine Pakete</div></div>
          <button type="button" className="pv-btn" onClick={onNext}>Ergebnis zeigen</button>
        </div>
      </div>
    </motion.div>
  );
}
