import { AllocationBucket, AssetClass, CashFlow, ChartRange, Instrument } from '../types/invest';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_MS = 24 * 60 * 60 * 1000;

// ==========================================
// FORMATTERS
// ==========================================

export function formatINR(value: number, decimals = 2): string {
  const abs = Math.abs(value);
  return `₹${abs.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatSignedINR(value: number, decimals = 2): string {
  const sign = value >= 0 ? '+' : '-';
  return `${sign}${formatINR(value, decimals)}`;
}

/** Indian short units: 5.28L, 1.2Cr */
export function formatCompactINR(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
  return `${sign}₹${abs.toFixed(0)}`;
}

export function formatPct(value: number, decimals = 2): string {
  const sign = value >= 0 ? '+' : '-';
  return `${sign}${Math.abs(value).toFixed(decimals)}%`;
}

export function formatQuantity(qty: number, unit: Instrument['unit']): string {
  if (unit === 'share') {
    return `${qty} ${qty === 1 ? 'share' : 'shares'}`;
  }
  if (unit === 'gram') {
    return `${qty.toFixed(qty < 1 ? 4 : 2)} g`;
  }
  return `${qty.toFixed(3)} units`;
}

export function formatShortDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  const h = d.getHours();
  const m = d.getMinutes();
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${m < 10 ? '0' : ''}${m} ${suffix}`;
}

export function formatRelativeDate(ts: number): string {
  const now = new Date();
  const d = new Date(ts);
  if (d.toDateString() === now.toDateString()) return `Today, ${formatTime(ts)}`;
  const yesterday = new Date(now.getTime() - DAY_MS);
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday, ${formatTime(ts)}`;
  return formatShortDate(ts);
}

export function nextSipDate(dayOfMonth: number, from = new Date()): Date {
  const candidate = new Date(from.getFullYear(), from.getMonth(), dayOfMonth);
  if (candidate.getTime() <= from.getTime()) {
    return new Date(from.getFullYear(), from.getMonth() + 1, dayOfMonth);
  }
  return candidate;
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

// ==========================================
// DETERMINISTIC CHART SERIES
// ==========================================

function mulberry32(seed: number) {
  let a = seed;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Random walk that starts exactly at `start` and ends exactly at `end`.
 * Same seed always yields the same shape, so charts don't jump between renders.
 */
export function seriesBetween(
  seed: number,
  count: number,
  start: number,
  end: number,
  volatility: number
): number[] {
  const rand = mulberry32(seed);
  const walk: number[] = [0];
  for (let i = 1; i < count; i++) {
    walk.push(walk[i - 1] + (rand() - 0.5) * 2 * volatility);
  }
  const last = walk[count - 1];
  return walk.map((w, i) => {
    const t = count === 1 ? 1 : i / (count - 1);
    const trend = start + (end - start) * t;
    // Remove walk's own drift so endpoints match the target exactly
    const noise = (w - last * t) * end;
    return Math.max(0.01, trend + noise);
  });
}

const RANGE_POINTS: Record<ChartRange, number> = {
  '1D': 48,
  '1W': 35,
  '1M': 30,
  '3M': 45,
  '1Y': 52,
  ALL: 60,
};

const RANGE_SPAN_MS: Record<ChartRange, number> = {
  '1D': 6.25 * 60 * 60 * 1000,
  '1W': 7 * DAY_MS,
  '1M': 30 * DAY_MS,
  '3M': 90 * DAY_MS,
  '1Y': 365 * DAY_MS,
  ALL: 5 * 365 * DAY_MS,
};

const RANGE_VOL: Record<ChartRange, number> = {
  '1D': 0.0018,
  '1W': 0.004,
  '1M': 0.007,
  '3M': 0.01,
  '1Y': 0.016,
  ALL: 0.03,
};

/** Range-level % change per asset class, derived deterministically from seed */
export function rangeChangePct(
  seed: number,
  assetClass: AssetClass,
  range: ChartRange,
  dayChangePct: number
): number {
  if (range === '1D') return dayChangePct;
  const r = mulberry32(seed * 7 + range.length * 13 + range.charCodeAt(0))();
  const bands: Record<AssetClass, Record<Exclude<ChartRange, '1D'>, [number, number]>> = {
    stock: { '1W': [-4, 6], '1M': [-8, 12], '3M': [-10, 18], '1Y': [-12, 38], ALL: [40, 210] },
    mf: { '1W': [-1.2, 2.4], '1M': [-2, 5], '3M': [1, 9], '1Y': [9, 26], ALL: [70, 170] },
    gold: { '1W': [-1, 2], '1M': [-2, 5], '3M': [2, 9], '1Y': [16, 30], ALL: [85, 140] },
  };
  const [lo, hi] = bands[assetClass][range];
  return lo + (hi - lo) * r;
}

export function buildInstrumentSeries(
  instrument: Instrument,
  livePrice: number,
  liveDayChangePct: number,
  range: ChartRange
): number[] {
  const change = rangeChangePct(instrument.seed, instrument.assetClass, range, liveDayChangePct);
  const start = livePrice / (1 + change / 100);
  const vol = instrument.assetClass === 'stock' ? RANGE_VOL[range] : RANGE_VOL[range] * 0.55;
  return seriesBetween(
    instrument.seed + range.charCodeAt(0) * 31 + range.length,
    RANGE_POINTS[range],
    start,
    livePrice,
    vol
  );
}

export function buildSeriesLabels(range: ChartRange, count: number, now = new Date()): string[] {
  const end = now.getTime();
  const span = RANGE_SPAN_MS[range];
  const labels: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 1 : i / (count - 1);
    if (range === '1D') {
      // Market session 9:15 AM → 3:30 PM
      const minutes = 9 * 60 + 15 + Math.round(375 * t);
      const d = new Date(now);
      d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
      labels.push(formatTime(d.getTime()));
      continue;
    }
    const d = new Date(end - span * (1 - t));
    if (range === '1W') {
      labels.push(`${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`);
    } else if (range === '1M' || range === '3M') {
      labels.push(`${d.getDate()} ${MONTHS[d.getMonth()]}`);
    } else {
      labels.push(`${MONTHS[d.getMonth()]} '${String(d.getFullYear()).slice(2)}`);
    }
  }
  return labels;
}

// ==========================================
// ANALYTICS
// ==========================================

/** Extended internal rate of return (annualised) using Newton–Raphson */
export function computeXirr(flows: CashFlow[]): number | null {
  if (flows.length < 2) return null;
  const hasPositive = flows.some((f) => f.amount > 0);
  const hasNegative = flows.some((f) => f.amount < 0);
  if (!hasPositive || !hasNegative) return null;

  const t0 = Math.min(...flows.map((f) => f.date));
  const years = flows.map((f) => (f.date - t0) / (365 * DAY_MS));

  const npv = (rate: number) =>
    flows.reduce((sum, f, i) => sum + f.amount / Math.pow(1 + rate, years[i]), 0);
  const dNpv = (rate: number) =>
    flows.reduce((sum, f, i) => sum - (years[i] * f.amount) / Math.pow(1 + rate, years[i] + 1), 0);

  let rate = 0.12;
  for (let k = 0; k < 60; k++) {
    const value = npv(rate);
    const deriv = dNpv(rate);
    if (Math.abs(deriv) < 1e-12) break;
    const next = rate - value / deriv;
    if (!Number.isFinite(next)) return null;
    if (Math.abs(next - rate) < 1e-8) {
      rate = next;
      break;
    }
    rate = Math.max(-0.99, next);
  }
  return Number.isFinite(rate) ? rate : null;
}

export function bucketFor(instrument: Instrument): AllocationBucket {
  if (instrument.assetClass === 'gold') return 'commodities';
  if (instrument.assetClass === 'mf' && instrument.fundType === 'debt') return 'debt';
  return 'equity';
}

export const DAY = DAY_MS;
