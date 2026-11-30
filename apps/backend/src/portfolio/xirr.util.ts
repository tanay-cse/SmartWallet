export interface CashFlow {
  date: Date | string | number;
  amount: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_DAYS = 365.0;

/**
 * Calculates the Extended Internal Rate of Return (XIRR) for a series of cash flows.
 * Uses Newton-Raphson iteration with a bisection fallback.
 *
 * Rules:
 * - Return null if there are fewer than 2 flows.
 * - Return null if all flows share the same sign (all positive or all negative).
 * - Return null if the span between earliest and latest flow is under one day.
 */
export function xirr(rawFlows: CashFlow[]): number | null {
  if (!rawFlows || rawFlows.length < 2) return null;

  // Normalize cash flows
  const flows = rawFlows
    .map((f) => ({
      time: new Date(f.date).getTime(),
      amount: f.amount,
    }))
    .filter(
      (f) =>
        Number.isFinite(f.time) &&
        Number.isFinite(f.amount) &&
        f.amount !== 0,
    );

  if (flows.length < 2) return null;

  // Check sign diversity: must have at least one positive and one negative cash flow
  const hasPositive = flows.some((f) => f.amount > 0);
  const hasNegative = flows.some((f) => f.amount < 0);
  if (!hasPositive || !hasNegative) return null;

  // Sort chronologically
  flows.sort((a, b) => a.time - b.time);

  const t0 = flows[0].time;
  const tEnd = flows[flows.length - 1].time;

  // Span is under one day -> return null
  if (tEnd - t0 < DAY_MS) {
    return null;
  }

  const years = flows.map((f) => (f.time - t0) / (YEAR_DAYS * DAY_MS));

  const npv = (r: number): number => {
    let sum = 0;
    for (let i = 0; i < flows.length; i++) {
      const denom = Math.pow(1 + r, years[i]);
      if (!Number.isFinite(denom) || denom === 0) return NaN;
      sum += flows[i].amount / denom;
    }
    return sum;
  };

  const dNpv = (r: number): number => {
    let sum = 0;
    for (let i = 0; i < flows.length; i++) {
      const denom = Math.pow(1 + r, years[i] + 1);
      if (!Number.isFinite(denom) || denom === 0) return NaN;
      sum -= (years[i] * flows[i].amount) / denom;
    }
    return sum;
  };

  // 1. Newton-Raphson iteration
  let rate = 0.1; // Initial guess 10%
  let converged = false;

  for (let iter = 0; iter < 60; iter++) {
    const val = npv(rate);
    const deriv = dNpv(rate);

    if (Math.abs(val) < 1e-7) {
      converged = true;
      break;
    }

    if (!Number.isFinite(deriv) || Math.abs(deriv) < 1e-12) {
      break;
    }

    const next = rate - val / deriv;
    if (!Number.isFinite(next)) {
      break;
    }

    if (Math.abs(next - rate) < 1e-7) {
      rate = next;
      converged = true;
      break;
    }

    rate = next;
    // Bound rate so denominator doesn't become 0 or complex
    if (rate <= -0.999) rate = -0.999;
  }

  if (
    converged &&
    Number.isFinite(rate) &&
    rate > -1 &&
    Math.abs(npv(rate)) < 1e-3
  ) {
    return Math.round(rate * 10000) / 10000;
  }

  // 2. Bisection Fallback
  let low = -0.99;
  let high = 10.0; // Up to 1000% annual return

  let fLow = npv(low);
  let fHigh = npv(high);

  if (!Number.isFinite(fLow) || !Number.isFinite(fHigh)) {
    return null;
  }

  // If signs match, try expanding upper bracket
  if (fLow * fHigh > 0) {
    let bracketFound = false;
    for (let b = 0; b < 10; b++) {
      high *= 2;
      fHigh = npv(high);
      if (Number.isFinite(fHigh) && fLow * fHigh <= 0) {
        bracketFound = true;
        break;
      }
    }
    if (!bracketFound) {
      return null;
    }
  }

  for (let iter = 0; iter < 100; iter++) {
    const mid = (low + high) / 2;
    const fMid = npv(mid);

    if (Math.abs(fMid) < 1e-7 || (high - low) / 2 < 1e-7) {
      return Math.round(mid * 10000) / 10000;
    }

    if (fLow * fMid <= 0) {
      high = mid;
      fHigh = fMid;
    } else {
      low = mid;
      fLow = fMid;
    }
  }

  const finalRate = (low + high) / 2;
  return Number.isFinite(finalRate)
    ? Math.round(finalRate * 10000) / 10000
    : null;
}
