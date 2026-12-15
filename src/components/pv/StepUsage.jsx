import { motion } from 'framer-motion';
import { HOUSEHOLD, fmt } from '@/lib/savings';
import { Range, stepMotion } from './ui';
import { ReviewTicker } from './trust';

export function consumptionOf(u) {
  return u.mode === 'kwh' ? u.kwh : (u.bill * 12) / u.price;
}

export default function StepUsage({ usage, setUsage, onNext }) {
  const set = (patch) => setUsage((u) => ({ ...u, ...patch }));
  const cons = consumptionOf(usage);
  const avg = HOUSEHOLD[usage.persons].kwh;
  const diff = cons - avg;

  return (
    <motion.div {...stepMotion} className="pv-wrap pv-narrow pv-step">
      <div className="pv-head">
        <p className="pv-eyebrow">Schritt 3 · Dein Verbrauch</p>
        <h2>Wie viel Strom braucht ihr?</h2>
        <p>Je mehr Solarstrom du selbst nutzt, desto mehr sparst du. Deshalb brauchen wir deinen Verbrauch.</p>
      </div>

      <div className="pv-stack">
        <div className="pv-card">
          <h3>Wie viele Personen wohnen im Haus?</h3>
          <div className="pv-opts" role="group" aria-label="Personen im Haushalt">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className="pv-opt"
                aria-pressed={usage.persons === n}
                onClick={() => set({ persons: n, bill: HOUSEHOLD[n].bill, kwh: HOUSEHOLD[n].kwh })}
              >
                <span className="n">{n === 5 ? '5+' : n}</span>
                <small>{n === 1 ? 'Person' : 'Personen'}</small>
              </button>
            ))}
          </div>
        </div>

        <div className="pv-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div>
              <h3>{usage.mode === 'kwh' ? 'Dein Jahresverbrauch' : 'Dein monatlicher Abschlag'}</h3>
              <p className="pv-hint">{usage.mode === 'kwh' ? 'Steht auf deiner Jahresabrechnung.' : 'Was du jeden Monat an deinen Stromanbieter zahlst.'}</p>
            </div>
            <div className="pv-chips" role="group" aria-label="Eingabeart">
              <button type="button" className="pv-chip" aria-pressed={usage.mode === 'bill'} onClick={() => set({ mode: 'bill' })}>Euro pro Monat</button>
              <button type="button" className="pv-chip" aria-pressed={usage.mode === 'kwh'} onClick={() => set({ mode: 'kwh', kwh: Math.round(cons / 100) * 100 })}>kWh pro Jahr</button>
            </div>
          </div>

          {usage.mode === 'bill' ? (
            <>
              <div className="pv-big">
                <span className="n">{usage.bill} €</span><span className="u">pro Monat</span>
                <span className="side">≈ {fmt.int(Math.round(cons / 100) * 100)} kWh im Jahr</span>
              </div>
              <Range id="pv-bill" ariaLabel="Monatlicher Abschlag in Euro" min={30} max={450} step={5} value={usage.bill} onChange={(v) => set({ bill: v })} />
              <div className="pv-scale"><span>30 €</span><span>450 €</span></div>
            </>
          ) : (
            <>
              <div className="pv-big">
                <span className="n">{fmt.int(usage.kwh)}</span><span className="u">kWh im Jahr</span>
                <span className="side">≈ {Math.round((usage.kwh * usage.price) / 12)} € pro Monat</span>
              </div>
              <Range id="pv-kwh" ariaLabel="Jahresverbrauch in Kilowattstunden" min={1000} max={15000} step={100} value={usage.kwh} onChange={(v) => set({ kwh: v })} />
              <div className="pv-scale"><span>1.000 kWh</span><span>15.000 kWh</span></div>
            </>
          )}

          <div style={{ marginTop: 22 }}>
            <Range
              id="pv-price"
              label="Dein Strompreis"
              display={`${Math.round(usage.price * 100)} ct/kWh`}
              min={0.22}
              max={0.5}
              step={0.01}
              value={usage.price}
              onChange={(v) => set({ price: Math.round(v * 100) / 100 })}
            />
          </div>
        </div>

        <p className="pv-note" style={{ padding: '0 4px' }}>
          {Math.abs(diff) < avg * 0.15
            ? `Das ist ein typischer Verbrauch für ${usage.persons === 5 ? '5 und mehr' : usage.persons} ${usage.persons === 1 ? 'Person' : 'Personen'} (etwa ${fmt.int(avg)} kWh).`
            : diff > 0
              ? `Das ist mehr als typisch für ${usage.persons === 1 ? 'eine Person' : `${usage.persons} Personen`} (etwa ${fmt.int(avg)} kWh). Gerade dann lohnt sich eigener Strom.`
              : `Das ist weniger als typisch für ${usage.persons === 1 ? 'eine Person' : `${usage.persons} Personen`} (etwa ${fmt.int(avg)} kWh).`}
        </p>
        <ReviewTicker />
      </div>

      <div className="pv-footer-cta">
        <div className="pv-wrap pv-narrow">
          <div className="sum"><div className="k">Dein Verbrauch</div><div className="v">{fmt.int(Math.round(cons / 100) * 100)} kWh im Jahr</div></div>
          <button type="button" className="pv-btn" onClick={onNext}>Weiter</button>
        </div>
      </div>
    </motion.div>
  );
}
