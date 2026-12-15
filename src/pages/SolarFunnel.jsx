import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, Sun, TrendingUp } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { baseYieldForLatitude } from '@/lib/roofGeometry';
import { deriveFace, totals } from '@/lib/roofModel';
import { buildPackages } from '@/lib/packages';
import { hasGoogle, fetchBuildingInsights, segmentsOf, defaultEnabled, autoFaces } from '@/lib/googleSolar';
import { ASSUMPTIONS, HOUSEHOLD, calculateSavings, fmt } from '@/lib/savings';
import StepAddress from '@/components/pv/StepAddress';
import StepUsage, { consumptionOf } from '@/components/pv/StepUsage';
import { Check, SunMark, stepMotion } from '@/components/pv/ui';
import { Advisor, InsightToast } from '@/components/pv/trust';
import { BRAND, IS_DEMO } from '@/lib/brand';
import { buildReport } from '@/lib/report';
import confetti from 'canvas-confetti';
import { track } from '@/lib/track';
import '@/components/pv/pv.css';

// Map, chart and contact steps load in the background after the first screen, so phones start fast.
const loadRoof = () => import('@/components/pv/StepRoof');
const loadExtras = () => import('@/components/pv/StepExtras');
const loadResult = () => import('@/components/pv/StepResult');
const loadContact = () => import('@/components/pv/StepContact');
const loadReport = () => import('@/components/pv/Report');
const StepRoof = lazy(loadRoof);
const StepExtras = lazy(loadExtras);
const StepResult = lazy(loadResult);
const StepContact = lazy(loadContact);
const Report = lazy(loadReport);
const prefetchSteps = () => [loadRoof, loadExtras, loadResult, loadContact, loadReport].forEach((l) => l().catch(() => {}));

const STEPS = ['Adresse', 'Dach', 'Verbrauch', 'Extras', 'Ergebnis', 'Angebot'];
const STORE = IS_DEMO ? 'pv-trust-demo-v1' : 'pv-trust-funnel-v2';

const initialState = {
  step: 0,
  place: null, // { address, lat, lng }
  faces: [],
  roofMode: 'auto', // 'auto' = Google measurement, 'manual' = drawn by the customer
  autoEnabled: null, // { [segmentIndex]: boolean } chosen roof segments in auto mode
  usage: { persons: 4, mode: 'bill', bill: HOUSEHOLD[4].bill, kwh: HOUSEHOLD[4].kwh, price: ASSUMPTIONS.defaultPrice },
  extras: { heatPump: false, ev: false },
  growth: ASSUMPTIONS.defaultGrowth,
  packageId: null,
  done: false,
};

function load() {
  try {
    const s = JSON.parse(sessionStorage.getItem(STORE) || 'null');
    if (s && typeof s === 'object') return { ...initialState, ...s, done: false };
  } catch { /* storage unavailable */ }
  return initialState;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default function SolarFunnel() {
  const [st, setSt] = useState(load);
  const patch = (p) => setSt((s) => ({ ...s, ...(typeof p === 'function' ? p(s) : p) }));
  const setter = (key) => (v) => patch((s) => ({ [key]: typeof v === 'function' ? v(s[key]) : v }));

  useEffect(() => {
    try { sessionStorage.setItem(STORE, JSON.stringify({ ...st, done: false })); } catch { /* ignore */ }
  }, [st]);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [st.step, st.done]);

  const baseYield = st.place ? baseYieldForLatitude(st.place.lat) : 1000;
  // Automatic measurement: fetched once per address, kept in memory only (Google caching rules).
  const [solar, setSolar] = useState({ status: hasGoogle ? 'idle' : 'off' });
  const lat = st.place?.lat;
  const lng = st.place?.lng;
  useEffect(() => {
    if (!hasGoogle || lat == null) return undefined;
    const ctrl = new AbortController();
    setSolar({ status: 'loading' });
    fetchBuildingInsights(lat, lng, ctrl.signal)
      .then((r) => setSolar(r))
      .catch(() => { /* aborted */ });
    return () => ctrl.abort();
  }, [lat, lng]);

  const segments = useMemo(() => (solar.status === 'ok' ? segmentsOf(solar.data) : []), [solar]);
  useEffect(() => {
    if (segments.length && !st.autoEnabled) patch({ autoEnabled: defaultEnabled(segments) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segments]);
  const enabled = st.autoEnabled || (segments.length ? defaultEnabled(segments) : {});
  const auto = st.roofMode !== 'manual' && solar.status === 'ok';
  const autoWaiting = st.roofMode !== 'manual' && solar.status === 'loading';

  const manualFaces = useMemo(() => st.faces.map((f) => deriveFace(f, baseYield)), [st.faces, baseYield]);
  const autoList = useMemo(() => autoFaces(segments, enabled, baseYield), [segments, enabled, baseYield]);
  const faces = auto ? autoList : manualFaces;
  const sum = totals(faces);
  const consumption = consumptionOf(st.usage);

  const packages = useMemo(
    () => buildPackages({ faces, consumptionKwh: consumption, extras: st.extras, price: st.usage.price, growth: st.growth }),
    [faces, consumption, st.extras, st.usage.price, st.growth],
  );
  const pkg = packages.find((p) => p.id === st.packageId) || packages.find((p) => p.recommended) || packages[0];
  const report = useMemo(() => (pkg && pkg.kwh > 0 ? buildReport(pkg) : null), [pkg]);

  // Thank-you screen: the report unlocks with a short burst of confetti.
  const finish = (reportPlz) => {
    patch({ done: true, reportPlz });
    track('pv_lead', { value: Math.round(pkg.calc.invest), currency: 'EUR', package: pkg.id, kwp: Math.round(pkg.kwp * 10) / 10 });
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#ffb02e', '#ff7a1a', '#f5f5f7', '#5ee0a0'];
    confetti({ particleCount: 90, spread: 75, startVelocity: 42, origin: { y: 0.35 }, colors, zIndex: 1040, disableForReducedMotion: true });
  };

  const preview = useMemo(
    () => calculateSavings({ productionKwh: sum.kwh, kwp: sum.kwp, consumptionKwh: consumption, heatPump: st.extras.heatPump, ev: st.extras.ev, battery: false, price: st.usage.price, growth: st.growth }),
    [sum.kwh, sum.kwp, consumption, st.extras, st.usage.price, st.growth],
  );

  const go = (step) => patch({ step });
  const [insight, setInsight] = useState(null);
  const closeInsight = useCallback(() => setInsight(null), []);

  // A fact from the customer's own numbers, shown after leaving a step.
  const insightAfter = (step) => {
    if (step === 1 && sum.count) {
      const homes = sum.kwh / HOUSEHOLD[4].kwh;
      return {
        icon: <Sun size={22} />,
        title: `${sum.count} Module passen auf dein Dach.`,
        text: homes >= 1
          ? `Rund ${fmt.int(Math.round(sum.kwh / 100) * 100)} kWh im Jahr. So viel braucht ${fmt.one(homes).replace(',0', '')}-mal ein typischer 4-Personen-Haushalt.`
          : `Rund ${fmt.int(Math.round(sum.kwh / 100) * 100)} kWh im Jahr, ${fmt.int(homes * 100)} % von dem, was ein typischer 4-Personen-Haushalt braucht.`,
      };
    }
    if (step === 2) {
      return {
        icon: <TrendingUp size={22} />,
        title: `Ohne Solar zahlst du in 25 Jahren rund ${fmt.eur(preview.without25)} für Strom.`,
        text: `Bei ${fmt.one(st.growth)} % Preisanstieg pro Jahr. Gleich siehst du, wie viel davon dein Dach übernimmt.`,
      };
    }
    return null;
  };

  const next = () => {
    setInsight(insightAfter(st.step));
    go(Math.min(st.step + 1, STEPS.length - 1));
  };
  const back = () => {
    setInsight(null);
    // Same as the phone's back button when the browser history matches the funnel.
    if (st.step > 0 && window.history.state?.pvStep === st.step) { window.history.back(); return; }
    go(Math.max(0, st.step - 1));
  };

  // Every step is a browser history entry: the phone's back gesture goes one step back
  // instead of leaving the calculator.
  useEffect(() => {
    const onPop = (e) => {
      setInsight(null);
      const step = e.state?.pvStep;
      patch({ step: typeof step === 'number' ? step : 0 });
    };
    window.addEventListener('popstate', onPop);
    if (window.history.state?.pvStep === undefined) window.history.replaceState({ ...window.history.state, pvStep: 0 }, '');
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (st.done) return;
    const cur = window.history.state?.pvStep;
    if (cur !== st.step) {
      if (st.step > (cur ?? 0)) window.history.pushState({ ...window.history.state, pvStep: st.step }, '');
      else window.history.replaceState({ ...window.history.state, pvStep: st.step }, '');
    }
    track('pv_step', { step: st.step + 1, name: STEPS[st.step] });
  }, [st.step, st.done]);

  useEffect(() => {
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
    idle(prefetchSteps);
  }, []);

  const submitLead = async (contact) => {
    const r = pkg.calc;
    const main = faces.filter((f) => f.closed && f.count).sort((a, b) => b.count - a.count)[0];
    const lead = {
      ...contact,
      address: st.place.address,
      lat: st.place.lat,
      lng: st.place.lng,
      roof_source: auto ? 'google_solar' : 'manual',
      roof_faces: JSON.stringify(faces.filter((f) => f.closed).map((f) => ({
        manual: !!f.manual, points: f.manual || f.auto ? undefined : f.points, area_m2: Math.round(f.realArea), pitch: f.pitch,
        direction: f.direction, azimuth: Math.round(f.azimuth), modules: f.count,
      }))),
      roof_area_m2: Math.round(sum.area),
      roof_segments: faces.filter((f) => f.closed).length,
      roof_orientation: main?.direction,
      roof_pitch: main?.pitch,
      roof_type: main?.flat ? 'flachdach' : 'schraegdach',
      household_size: st.usage.persons,
      monthly_bill_eur: st.usage.mode === 'bill' ? st.usage.bill : Math.round((st.usage.kwh * st.usage.price) / 12),
      electricity_price_ct: Math.round(st.usage.price * 100),
      annual_consumption_kwh: Math.round(r.consumptionKwh),
      has_heatpump: st.extras.heatPump,
      has_ev: st.extras.ev,
      has_battery: pkg.battery,
      battery_kwh: r.batteryKwh,
      selected_package: pkg.id,
      panels_count: pkg.count,
      system_size_kwp: Math.round(pkg.kwp * 100) / 100,
      annual_production_kwh: Math.round(pkg.kwh),
      annual_savings_eur: Math.round(r.year1),
      payback_years: r.payback === null ? null : Math.round(r.payback * 10) / 10,
      lifetime_gain_eur: Math.round(r.gain25),
      total_investment_eur: Math.round(r.invest),
      co2_savings_kg: Math.round(r.co2Tons * 1000),
      score: Math.round(r.year1 / 10 + pkg.kwp * 3 + (st.extras.heatPump ? 20 : 0) + (st.extras.ev ? 15 : 0) + (pkg.battery ? 10 : 0) + (contact.is_owner ? 20 : 0) + ({ asap: 25, '3-6m': 15, later: 5 }[contact.timeline] || 0)),
      status: 'new',
      funnel_step_completed: 6,
    };
    // The sales demo shows the thank-you screen without saving anything or sending mail.
    if (IS_DEMO) { await new Promise((r) => setTimeout(r, 700)); finish(contact.plz); return; }
    await base44.entities.SolarLead.create(lead);
    try {
      await base44.integrations.Core.SendEmail({
        to: contact.email,
        subject: `Deine Solar-Berechnung von ${BRAND.name}`,
        body: `<p>Hallo ${esc(contact.name.split(' ')[0])},</p>
<p>danke für deine Anfrage. Hier sind deine Zahlen auf einen Blick:</p>
<ul>
<li>Adresse: ${esc(st.place.address)}</li>
<li>Paket: ${esc(pkg.name)} mit ${pkg.count} Modulen (${esc(fmt.one(pkg.kwp))} kWp)</li>
<li>Ertrag: etwa ${esc(fmt.int(Math.round(pkg.kwh / 10) * 10))} kWh im Jahr</li>
<li>Ersparnis im ersten Jahr: etwa ${esc(fmt.eur(r.year1))}</li>
<li>Investition: etwa ${esc(fmt.eur(r.invest))}</li>
</ul>
<p>Wir prüfen dein Dach und melden uns innerhalb von 24 Stunden mit einem Festpreis-Angebot.</p>
<p>Sonnige Grüße<br>${esc(BRAND.team)}</p>
<p style="color:#888;font-size:12px">Modellrechnung, keine Zusage. Das verbindliche Angebot folgt nach der Dachprüfung.</p>`,
      });
    } catch { /* the lead is saved; a failed confirmation mail must not block the customer */ }
    finish(contact.plz);
  };

  const plz = st.place?.address.match(/\b\d{5}\b/)?.[0] || '';

  return (
    <div className="pv">
      <header className="pv-top">
        <div className="pv-wrap pv-top-in">
          <div className="pv-brand"><SunMark /><span className="nm">{BRAND.name}</span>{IS_DEMO && <span className="pv-demo-badge" title="Vorführversion mit einem erfundenen Musterbetrieb">Demo</span>}</div>
          {!st.done && (
            <nav className="pv-steps" aria-label="Fortschritt">
              {STEPS.map((s, i) => (
                <div key={s} className={`pv-seg${i < st.step ? ' done' : ''}${i === st.step ? ' now' : ''}`} aria-current={i === st.step ? 'step' : undefined}>
                  <i /><span>{s}</span>
                </div>
              ))}
            </nav>
          )}
          <button type="button" className="pv-back" onClick={back} disabled={st.step === 0 || st.done} aria-label="Zurück zum vorigen Schritt">
            <ChevronLeft size={18} aria-hidden="true" />Zurück
          </button>
        </div>
      </header>

      <main>
        <Suspense fallback={<div className="pv-wrap pv-step pv-waiting"><span className="pv-spark" aria-hidden="true" />Einen Moment …</div>}>
        <AnimatePresence mode="wait">
          {st.done ? (
            <motion.div key="done" {...stepMotion} className="pv-wrap pv-done">
              <div className="ok"><Check size={34} /></div>
              <h1 className="pv-grad-white">Danke. Deine Anfrage ist da.</h1>
              <p>Wir prüfen dein Dach und melden uns innerhalb von 24 Stunden.{IS_DEMO ? '' : ' Eine Zusammenfassung ist per E-Mail unterwegs.'}</p>
              {report && <div className="pv-done-report"><Report report={report} plz={st.reportPlz} /></div>}
              <div style={{ maxWidth: 460, margin: '32px auto 0', textAlign: 'left' }}><Advisor compact /></div>
              <button type="button" className="pv-ghost" style={{ marginTop: 28 }} onClick={() => { sessionStorage.removeItem(STORE); setSt(initialState); }}>
                Neue Berechnung starten
              </button>
            </motion.div>
          ) : st.step === 0 || !st.place ? (
            <StepAddress
              key="address"
              initial={st.place?.address}
              onDone={(place) => patch((s) => ({
                place,
                ...(s.place && s.place.address === place.address ? {} : { faces: [], roofMode: 'auto', autoEnabled: null, packageId: null }),
                step: 1,
              }))}
            />
          ) : st.step === 1 ? (
            <StepRoof
              key="roof"
              data={st.place}
              faces={st.faces}
              setFaces={setter('faces')}
              baseYield={baseYield}
              onNext={next}
              solar={solar}
              roofMode={st.roofMode}
              setRoofMode={(m) => patch({ roofMode: m })}
              segments={segments}
              enabled={enabled}
              setEnabled={(fn) => patch((s) => ({ autoEnabled: fn(s.autoEnabled || enabled) }))}
              autoFaces={autoList}
            />
          ) : st.step === 2 ? (
            <StepUsage key="usage" usage={st.usage} setUsage={setter('usage')} onNext={next} />
          ) : st.step === 3 ? (
            <StepExtras key="extras" extras={st.extras} setExtras={setter('extras')} preview={preview} onNext={next} />
          ) : st.step === 4 && pkg ? (
            <StepResult
              key="result"
              data={st.place}
              faces={faces}
              auto={auto}
              packages={packages}
              selectedId={pkg.id}
              onSelect={(id) => patch({ packageId: id })}
              usage={st.usage}
              setUsage={setter('usage')}
              growth={st.growth}
              setGrowth={setter('growth')}
              onNext={next}
            />
          ) : st.step === 5 && pkg ? (
            <StepContact key="contact" pkg={pkg} report={report} initialPlz={plz} onSubmit={submitLead} />
          ) : (
            autoWaiting ? (
            <div key="waiting" className="pv-wrap pv-step pv-waiting"><span className="pv-spark" aria-hidden="true" />Dein Dach wird geladen …</div>
          ) : (
            <StepRoof
              key="roof-fallback"
              data={st.place}
              faces={st.faces}
              setFaces={setter('faces')}
              baseYield={baseYield}
              onNext={next}
              solar={solar}
              roofMode={st.roofMode}
              setRoofMode={(m) => patch({ roofMode: m })}
              segments={segments}
              enabled={enabled}
              setEnabled={(fn) => patch((s) => ({ autoEnabled: fn(s.autoEnabled || enabled) }))}
              autoFaces={autoList}
            />
          )
          )}
        </AnimatePresence>
        </Suspense>
      </main>

      <InsightToast insight={insight} onClose={closeInsight} />

      <footer className="pv-legal">
        <div className="pv-wrap">
          <p>{BRAND.footer}</p>
          {(BRAND.imprintUrl || BRAND.privacyUrl) && (
            <p className="pv-legal-links">
              {BRAND.imprintUrl && <a href={BRAND.imprintUrl} target="_blank" rel="noopener noreferrer">Impressum</a>}
              {BRAND.privacyUrl && <a href={BRAND.privacyUrl} target="_blank" rel="noopener noreferrer">Datenschutz</a>}
            </p>
          )}
          <p>Alle Zahlen sind eine Modellrechnung auf Basis deines Dachs und der genannten Annahmen und keine Zusage. Ertrag und Kosten hängen auch von Verschattung, Statik, Wetter, Strompreisen und Förderung ab. Das verbindliche Angebot folgt nach der Dachprüfung. Luftbilder: Google sowie Esri, Maxar, Earthstar Geographics. Dachdaten: Google Solar API. Adresssuche: Photon, OpenStreetMap-Mitwirkende.</p>
        </div>
      </footer>
    </div>
  );
}
