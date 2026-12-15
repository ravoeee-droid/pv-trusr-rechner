import { motion } from 'framer-motion';
import { Lock, LockOpen, BarChart3, Wallet, BadgePercent, Sparkles } from 'lucide-react';
import { fmt } from '@/lib/savings';
import { LOAN } from '@/lib/report';

const pct = (n) => `${Math.round(n * 100)} %`;
const eurExact = (n) => `${fmt.int(n)} €`;

/** A value that stays blurred until the report is unlocked. Screen readers hear a short note instead. */
function V({ locked, children }) {
  if (!locked) return children;
  return (
    <>
      <span className="pv-blur" aria-hidden="true">{children}</span>
      <span className="pv-sr">wird nach dem Absenden angezeigt</span>
    </>
  );
}

function Bars({ months, best, locked }) {
  const max = best.kwh;
  return (
    <div className={`pv-bars${locked ? ' locked' : ''}`} aria-hidden={locked || undefined} role={locked ? undefined : 'img'}
      aria-label={locked ? undefined : `Ertrag pro Monat, am meisten im ${best.name} mit ${fmt.int(best.kwh)} kWh`}>
      {months.map((m, i) => (
        <div key={m.short} className="col">
          <motion.i
            className={m === best ? 'top' : undefined}
            initial={locked ? false : { scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ delay: 0.25 + i * 0.04, duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
            style={{ height: `${Math.max(6, (m.kwh / max) * 100)}%` }}
          />
          <span>{m.short}</span>
        </div>
      ))}
    </div>
  );
}

function Item({ icon: Icon, title, locked, index, children }) {
  return (
    <motion.div
      className={`pv-rep-item${locked ? ' locked' : ''}`}
      initial={locked ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 + index * 0.18, duration: 0.45 }}
    >
      <div className="hd">
        <span className="ic"><Icon size={18} aria-hidden="true" /></span>
        <b>{title}</b>
        <span className={`st${locked ? '' : ' open'}`}>
          {locked ? <><Lock size={14} aria-hidden="true" />Gesperrt</> : <><LockOpen size={14} aria-hidden="true" />Frei</>}
        </span>
      </div>
      {children}
    </motion.div>
  );
}

/**
 * The personal solar report. `locked` shows it blurred as a teaser on the contact step;
 * unlocked it appears on the thank-you screen with the same numbers.
 */
export default function Report({ report: r, plz, locked = false }) {
  const covered = r.monthlySaving >= r.monthlyRate;
  return (
    <section className={`pv-report${locked ? ' locked' : ' open'}`} aria-label="Dein persönlicher Solar-Report">
      <div className="pv-rep-head">
        <span className="pv-rep-badge"><Sparkles size={15} aria-hidden="true" />{locked ? 'Bonus zu deinem Angebot' : 'Freigeschaltet'}</span>
        <h3>Dein persönlicher Solar-Report</h3>
        <p className="pv-muted">
          {locked
            ? 'Drei Auswertungen für genau dein Dach. Sie werden freigeschaltet, sobald du deine Anfrage sendest.'
            : 'Gerechnet mit deinem Dach und deinem Paket. Dein Berater geht ihn gern mit dir durch.'}
        </p>
      </div>

      <Item icon={BarChart3} title="Dein Ertrag Monat für Monat" locked={locked} index={0}>
        <Bars months={r.months} best={r.best} locked={locked} />
        <p className="pv-rep-note">
          Im <V locked={locked}>{r.best.name}</V> erntest du am meisten, rund <V locked={locked}>{fmt.int(r.best.kwh)} kWh</V>.
          {' '}<V locked={locked}>{pct(r.summerShare)}</V> deines Jahresertrags kommen von April bis September.
        </p>
      </Item>

      <Item icon={Wallet} title="Deine Finanzierung im Monat" locked={locked} index={1}>
        <div className="pv-rep-fin">
          <div><span>Rate</span><b><V locked={locked}>{eurExact(r.monthlyRate)}</V></b></div>
          <div><span>Ø Ersparnis</span><b className="good"><V locked={locked}>{eurExact(r.monthlySaving)}</V></b></div>
          <div><span>{covered ? 'Plus im Monat' : 'Dein Eigenanteil'}</span><b className="sun"><V locked={locked}>{eurExact(Math.abs(r.monthlySaving - r.monthlyRate))}</V></b></div>
        </div>
        <p className="pv-rep-note">
          {covered ? 'Die Ersparnis ist höher als die Rate. ' : 'Die Anlage zahlt den größten Teil ihrer Rate selbst. '}
          Nach {LOAN.years} Jahren bleiben dir im Schnitt <V locked={locked}>{eurExact(r.monthlySavingAfter)}</V> im Monat.
          {!locked && <span className="pv-rep-fine"> Beispielfinanzierung über {eurExact(r.invest)} ohne Eigenkapital, {fmt.one(LOAN.rate * 100)} % Sollzins, {LOAN.years} Jahre. Ersparnis als Durchschnitt der Laufzeit mit deinem Strompreisanstieg.</span>}
        </p>
      </Item>

      <Item icon={BadgePercent} title={`Dein Förder-Check${plz ? ` für ${plz}` : ''}`} locked={locked} index={2}>
        <ul className="pv-rep-list">
          <li><V locked={locked}>0 % Mehrwertsteuer auf Anlage{r.battery ? ' und Speicher' : ''}</V></li>
          <li><V locked={locked}>Günstiger KfW-Kredit 270 für Solaranlagen möglich</V></li>
          <li><V locked={locked}>Regionale Zuschüsse für deine Postleitzahl prüft dein Berater</V></li>
        </ul>
      </Item>

      {locked && (
        <button type="button" className="pv-rep-cta" onClick={() => document.getElementById('pv-f-name')?.focus()}>
          <Lock size={16} aria-hidden="true" />
          <span>3 Auswertungen warten auf dich. Sende das Formular, um sie freizuschalten.</span>
        </button>
      )}
    </section>
  );
}
