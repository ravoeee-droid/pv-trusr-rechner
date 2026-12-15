// Economics of a PV system. Every assumption is listed in ASSUMPTIONS and shown to the customer.

export const ASSUMPTIONS = {
  feedIn: 0.078, // €/kWh for the first 10 kWp, Teileinspeisung, held flat for 25 years
  feedInAbove10: 0.068, // €/kWh for the share above 10 kWp
  opexShare: 0.01, // of the investment per year (insurance, meter, cleaning)
  degradation: 0.004, // per year
  years: 25,
  co2PerKwh: 0.38, // kg, German grid mix
  pvBase: 2400, // € fixed part (scaffold, meter cabinet, commissioning)
  pvPerKwp: 1150, // € per kWp installed
  batteryBase: 2500,
  batteryPerKwh: 650,
  heatPumpKwh: 3500,
  evKwh: 2500,
  defaultPrice: 0.35,
  defaultGrowth: 3,
};

export const HOUSEHOLD = {
  1: { kwh: 1800, bill: 55 },
  2: { kwh: 2800, bill: 85 },
  3: { kwh: 3600, bill: 105 },
  4: { kwh: 4300, bill: 125 },
  5: { kwh: 5200, bill: 150 },
};

export function recommendedBatteryKwh(consumptionKwh) {
  return Math.min(15, Math.max(5, Math.round((consumptionKwh / 1000) * 1.5)));
}

/**
 * @param {object} s
 *  productionKwh  annual production of the whole system (year 1)
 *  kwp            system size
 *  consumptionKwh household consumption (without heat pump / EV)
 *  heatPump, ev, battery  booleans
 *  price          €/kWh, growth  % per year
 */
export function calculateSavings(s) {
  const A = ASSUMPTIONS;
  const cons = s.consumptionKwh + (s.heatPump ? A.heatPumpKwh : 0) + (s.ev ? A.evKwh : 0);
  const prod = Math.max(0, s.productionKwh);
  const directShare = 0.34 + (s.ev ? 0.05 : 0) + (s.heatPump ? 0.04 : 0);
  const direct = Math.min(prod * 0.6, cons * directShare);
  const batteryKwh = s.battery ? recommendedBatteryKwh(cons) : 0;
  const fromBattery = s.battery
    ? Math.max(0, Math.min(batteryKwh * 240, (cons - direct) * 0.8, (prod - direct) * 0.85))
    : 0;
  const self = direct + fromBattery;
  const feed = prod - self;
  const feedIn = s.kwp > 10 ? (10 * A.feedIn + (s.kwp - 10) * A.feedInAbove10) / s.kwp : A.feedIn;

  const investPv = s.kwp > 0 ? A.pvBase + s.kwp * A.pvPerKwp : 0;
  const investBattery = s.battery ? A.batteryBase + batteryKwh * A.batteryPerKwh : 0;
  const invest = investPv + investBattery;
  const opex = invest * A.opexShare;

  const g = 1 + s.growth / 100;
  const cumWithout = [0];
  const cumWith = [invest];
  let prodSum = 0;
  for (let y = 1; y <= A.years; y++) {
    const price = s.price * Math.pow(g, y - 1);
    const d = Math.pow(1 - A.degradation, y - 1);
    const selfY = self * d;
    const prodY = prod * d;
    prodSum += prodY;
    cumWithout.push(cumWithout[y - 1] + cons * price);
    cumWith.push(cumWith[y - 1] + (cons - selfY) * price - (prodY - selfY) * feedIn + opex);
  }
  let payback = null;
  for (let i = 1; i <= A.years; i++) {
    const a = cumWithout[i - 1] - cumWith[i - 1];
    const b = cumWithout[i] - cumWith[i];
    if (b >= 0) { payback = i - 1 + (a >= 0 ? 0 : -a / (b - a)); break; }
  }
  const year1 = self * s.price + feed * feedIn - opex;

  return {
    consumptionKwh: cons,
    productionKwh: prod,
    selfKwh: self,
    feedKwh: feed,
    selfRate: prod ? self / prod : 0,
    autarky: cons ? Math.min(1, self / cons) : 0,
    batteryKwh,
    invest,
    investPv,
    investBattery,
    opex,
    year1,
    monthly: year1 / 12,
    payback,
    feedIn,
    gain25: cumWithout[A.years] - cumWith[A.years],
    without25: cumWithout[A.years],
    cumWithout,
    cumWith,
    lcoeCt: prodSum ? ((invest + opex * A.years) / prodSum) * 100 : 0,
    co2Tons: (prod * A.co2PerKwh) / 1000,
  };
}

const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const fmt = {
  int: (n) => nf0.format(Math.round(n)),
  one: (n) => nf1.format(n),
  eur: (n) => `${nf0.format(Math.round(n / 10) * 10)} €`,
  eurExact: (n) => `${nf0.format(Math.round(n))} €`,
};
