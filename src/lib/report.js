// The personal solar report: shown blurred on the contact step and unlocked after sending.
// Everything here is computed from the customer's own numbers, so what was teased is what appears.

// Typical share of a year's PV yield per month in Germany (south-facing, sums to 1).
const MONTH_SHARE = [0.03, 0.05, 0.08, 0.11, 0.13, 0.13, 0.14, 0.125, 0.09, 0.06, 0.03, 0.025];
export const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const MONTH_NAMES = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

// Example financing, stated on the report: a typical installment loan without own capital.
export const LOAN = { rate: 0.049, years: 15 };

function annuity(principal, yearlyRate, years) {
  const i = yearlyRate / 12;
  const n = years * 12;
  return (principal * i) / (1 - (1 + i) ** -n);
}

export function buildReport(pkg) {
  const months = MONTH_SHARE.map((s, i) => ({ short: MONTHS[i], name: MONTH_NAMES[i], kwh: pkg.kwh * s }));
  const best = months.reduce((a, b) => (b.kwh > a.kwh ? b : a));
  const summer = months.slice(3, 9).reduce((a, m) => a + m.kwh, 0);
  const invest = pkg.calc.invest;
  const monthlyRate = annuity(invest, LOAN.rate, LOAN.years);
  // Average saving per month while the loan runs, and afterwards (prices rise, so it grows).
  const c = pkg.calc;
  const savedUpTo = (y) => (c.cumWithout[y] - c.cumWithout[0]) - (c.cumWith[y] - c.cumWith[0]);
  const last = c.cumWithout.length - 1;
  const monthlySaving = savedUpTo(LOAN.years) / LOAN.years / 12;
  const monthlySavingAfter = (savedUpTo(last) - savedUpTo(LOAN.years)) / (last - LOAN.years) / 12;
  return {
    months,
    best,
    summerShare: summer / pkg.kwh,
    invest,
    monthlyRate,
    monthlySaving,
    monthlySavingAfter,
    ownShare: Math.max(0, monthlyRate - monthlySaving),
    battery: Boolean(pkg.battery),
  };
}
