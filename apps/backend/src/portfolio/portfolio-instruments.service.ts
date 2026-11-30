import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import YahooFinance from 'yahoo-finance2';
import { PrismaService } from '../prisma/prisma.service';
import { isMarketOpen } from '../market-data/market-data.helpers';
import {
  ChartPoint,
  ChartRange,
  IndexResponse,
  InstrumentResponse,
} from './portfolio.types';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ChartRangeConfig {
  range: ChartRange;
  spanMs: number;
  interval: '2m' | '15m' | '1d' | '1wk';
  pointsCount: number;
  volatility: number;
}

export function getChartRangeConfig(rangeStr?: string): ChartRangeConfig {
  const upper = (rangeStr || '1M').toUpperCase();
  switch (upper) {
    case '1D':
      return {
        range: '1D',
        spanMs: 6.25 * 60 * 60 * 1000,
        interval: '2m',
        pointsCount: 48,
        volatility: 0.0018,
      };
    case '1W':
      return {
        range: '1W',
        spanMs: 7 * DAY_MS,
        interval: '15m',
        pointsCount: 35,
        volatility: 0.004,
      };
    case '3M':
      return {
        range: '3M',
        spanMs: 90 * DAY_MS,
        interval: '1d',
        pointsCount: 45,
        volatility: 0.01,
      };
    case '1Y':
      return {
        range: '1Y',
        spanMs: 365 * DAY_MS,
        interval: '1d',
        pointsCount: 52,
        volatility: 0.016,
      };
    case 'ALL':
      return {
        range: 'ALL',
        spanMs: 5 * 365 * DAY_MS,
        interval: '1wk',
        pointsCount: 60,
        volatility: 0.03,
      };
    case '1M':
    default:
      return {
        range: '1M',
        spanMs: 30 * DAY_MS,
        interval: '1d',
        pointsCount: 30,
        volatility: 0.007,
      };
  }
}

export function hashStringToSeed(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (Math.imul(31, hash) + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 12345;
}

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

export function seriesBetween(
  seed: number,
  count: number,
  start: number,
  end: number,
  volatility: number,
): number[] {
  if (count <= 1) return [end];
  const rand = mulberry32(seed);
  const walk: number[] = [0];
  for (let i = 1; i < count; i++) {
    walk.push(walk[i - 1] + (rand() - 0.5) * 2 * volatility);
  }
  const last = walk[count - 1];
  return walk.map((w, i) => {
    const t = i / (count - 1);
    const trend = start + (end - start) * t;
    const noise = (w - last * t) * end;
    return Math.max(0.01, Math.round((trend + noise) * 100) / 100);
  });
}

export function downsamplePoints<T extends { t: number; v: number }>(
  points: T[],
  maxPoints = 200,
): T[] {
  if (!points || points.length <= maxPoints) {
    return points;
  }
  const result: T[] = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.min(Math.round(i * step), points.length - 1);
    result.push(points[idx]);
  }
  return result;
}

export interface ExecutedOrderSummary {
  instrumentId: string;
  side: string;
  quantity: number;
  createdAt: Date | string | number;
}

/**
 * Reconstructs the exact quantity held of each instrument at timestamp t
 * from the historical executed orders up to time t.
 */
export function reconstructQuantitiesAtTime(
  orders: ExecutedOrderSummary[],
  t: number,
): Map<string, number> {
  const holdings = new Map<string, number>();

  for (const order of orders) {
    const orderTime = new Date(order.createdAt).getTime();
    if (orderTime > t) {
      continue;
    }

    const currentQty = holdings.get(order.instrumentId) || 0;
    const side = (order.side || '').toUpperCase();
    if (side === 'BUY') {
      holdings.set(order.instrumentId, currentQty + order.quantity);
    } else if (side === 'SELL') {
      const remaining = currentQty - order.quantity;
      holdings.set(order.instrumentId, Math.max(0, remaining));
    }
  }

  return holdings;
}

/**
 * Binary search for asset price at time t with step-wise forward fill.
 */
export function getPriceAtTime(points: ChartPoint[], t: number): number {
  if (!points || points.length === 0) return 0;
  if (t <= points[0].t) return points[0].v;
  if (t >= points[points.length - 1].t) return points[points.length - 1].v;

  let low = 0;
  let high = points.length - 1;
  let bestIdx = 0;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (points[mid].t <= t) {
      bestIdx = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return points[bestIdx].v;
}

export function isInstrumentStale(
  inst: { assetClass: string; lastUpdated: Date | null },
  now = new Date(),
): boolean {
  if (!inst.lastUpdated) return true;
  const elapsed = now.getTime() - new Date(inst.lastUpdated).getTime();

  if (inst.assetClass === 'mf') {
    // Stale if older than 3 days for mutual funds
    return elapsed > 3 * DAY_MS;
  }

  // During NSE market hours, stale if older than 30 minutes
  if (isMarketOpen(now)) {
    return elapsed > 30 * 60 * 1000;
  }

  // Outside market hours, stale if older than 4 days
  return elapsed > 4 * DAY_MS;
}

export function generateMockChartSeries(
  instrumentId: string,
  currentPrice: number,
  rangeStr = '1M',
  anchorTime = 1732960000000, // Deterministic reference anchor
): ChartPoint[] {
  const config = getChartRangeConfig(rangeStr);
  const seed = hashStringToSeed(`${instrumentId}_${config.range}`);
  const rand = mulberry32(seed);

  // Range-level percentage change between -15% and +20%
  const pctChange = (rand() - 0.42) * 25;
  const startPrice = Math.max(
    1,
    Math.round((currentPrice / (1 + pctChange / 100)) * 100) / 100,
  );

  const values = seriesBetween(
    seed,
    config.pointsCount,
    startPrice,
    currentPrice,
    config.volatility,
  );

  // Ensure last point is strictly identical to currentPrice
  values[values.length - 1] = currentPrice;

  const timeStep = config.spanMs / (config.pointsCount - 1);
  const startTime = anchorTime - config.spanMs;

  return values.map((v, i) => ({
    t: Math.round(startTime + i * timeStep),
    v,
  }));
}

@Injectable()
export class PortfolioInstrumentsService {
  private readonly logger = new Logger(PortfolioInstrumentsService.name);
  private readonly chartCache = new Map<
    string,
    { data: ChartPoint[]; cachedAt: number }
  >();
  private readonly CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
  private readonly yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

  constructor(private readonly prisma: PrismaService) {}

  private customMode?: 'live' | 'mock';

  setMode(mode?: 'live' | 'mock') {
    this.customMode = mode;
  }

  getMode(): 'live' | 'mock' {
    if (this.customMode) return this.customMode;
    return (process.env.MARKET_DATA_MODE || 'mock').trim().toLowerCase() ===
      'live'
      ? 'live'
      : 'mock';
  }

  async getInstruments(filter: {
    assetClass?: string;
    q?: string;
    query?: string;
    sort?: 'gainers' | 'losers';
    limit?: number;
  }): Promise<InstrumentResponse[]> {
    const where: any = { isActive: true };

    if (filter.assetClass) {
      where.assetClass = filter.assetClass.trim().toLowerCase();
    }

    const searchTerm = (filter.q || filter.query || '').trim();
    if (searchTerm) {
      where.OR = [
        { name: { contains: searchTerm, mode: 'insensitive' } },
        { symbol: { contains: searchTerm, mode: 'insensitive' } },
        { instrumentId: { contains: searchTerm, mode: 'insensitive' } },
      ];
    }

    let orderBy: any = undefined;
    if (filter.sort === 'gainers') {
      orderBy = { dayChangePct: 'desc' };
    } else if (filter.sort === 'losers') {
      orderBy = { dayChangePct: 'asc' };
    }

    const instruments = await this.prisma.instrument.findMany({
      where,
      orderBy,
      take: filter.limit && filter.limit > 0 ? Number(filter.limit) : undefined,
    });

    const now = new Date();
    return instruments.map((inst) => ({
      ...inst,
      stale: isInstrumentStale(inst, now),
    }));
  }

  async getInstrumentById(id: string): Promise<InstrumentResponse> {
    const inst = await this.prisma.instrument.findFirst({
      where: {
        OR: [{ instrumentId: id }, { symbol: id }],
      },
    });

    if (!inst) {
      throw new NotFoundException(`Instrument '${id}' not found`);
    }

    return {
      ...inst,
      stale: isInstrumentStale(inst, new Date()),
    };
  }

  async getIndices(): Promise<IndexResponse[]> {
    const mockIndices: IndexResponse[] = [
      {
        id: 'nifty50',
        name: 'NIFTY 50',
        symbol: '^NSEI',
        level: 26184.35,
        pointChange: 187.55,
        changePct: 0.72,
        sparkline: seriesBetween(211, 20, 25996.8, 26184.35, 0.0015),
      },
      {
        id: 'sensex',
        name: 'SENSEX',
        symbol: '^BSESN',
        level: 85612.4,
        pointChange: 578.1,
        changePct: 0.68,
        sparkline: seriesBetween(223, 20, 85034.3, 85612.4, 0.0015),
      },
      {
        id: 'banknifty',
        name: 'BANK NIFTY',
        symbol: '^NSEBANK',
        level: 59420.15,
        pointChange: 242.8,
        changePct: 0.41,
        sparkline: seriesBetween(227, 20, 59177.35, 59420.15, 0.002),
      },
    ];

    if (this.getMode() !== 'live') {
      return mockIndices;
    }

    try {
      const symbols = ['^NSEI', '^BSESN', '^NSEBANK'];
      const raw = await this.yf.quote(symbols);
      const quotes = Array.isArray(raw) ? raw : [raw];
      const quoteMap = new Map(quotes.map((q: any) => [q.symbol, q]));

      return mockIndices.map((idx) => {
        const q: any = quoteMap.get(idx.symbol);
        if (q && Number.isFinite(q.regularMarketPrice) && q.regularMarketPrice > 0) {
          const level = Math.round(q.regularMarketPrice * 100) / 100;
          const prevClose =
            Number.isFinite(q.regularMarketPreviousClose) && q.regularMarketPreviousClose > 0
              ? q.regularMarketPreviousClose
              : level;
          const pointChange = Math.round((level - prevClose) * 100) / 100;
          const changePct =
            prevClose > 0
              ? Math.round((pointChange / prevClose) * 10000) / 100
              : 0;

          return {
            ...idx,
            level,
            pointChange,
            changePct,
            sparkline: seriesBetween(
              hashStringToSeed(idx.symbol),
              20,
              prevClose,
              level,
              0.002,
            ),
          };
        }
        return idx;
      });
    } catch (err: any) {
      this.logger.warn(`Failed to fetch live indices from Yahoo: ${err.message}`);
      return mockIndices;
    }
  }

  async getInstrumentChart(
    id: string,
    rangeStr = '1M',
  ): Promise<ChartPoint[]> {
    const inst = await this.getInstrumentById(id);
    const config = getChartRangeConfig(rangeStr);
    const cacheKey = `${inst.instrumentId}_${config.range}`;

    const cached = this.chartCache.get(cacheKey);
    const now = Date.now();
    if (cached && now - cached.cachedAt < this.CACHE_TTL_MS) {
      return cached.data;
    }

    let points: ChartPoint[];

    if (this.getMode() === 'mock') {
      points = generateMockChartSeries(
        inst.instrumentId,
        inst.price,
        config.range,
        now,
      );
    } else {
      try {
        if (inst.assetClass === 'mf') {
          points = await this.fetchMfChartData(inst.providerSymbol, config.spanMs);
        } else {
          points = await this.fetchYahooChartData(
            inst.providerSymbol,
            config.range,
            inst.price,
          );
        }
      } catch (err: any) {
        this.logger.warn(
          `Chart fetch failed for ${inst.instrumentId}: ${err.message}. Falling back to deterministic series.`,
        );
        points = generateMockChartSeries(
          inst.instrumentId,
          inst.price,
          config.range,
          now,
        );
      }
    }

    const downsampled = downsamplePoints(points, 200);
    this.chartCache.set(cacheKey, { data: downsampled, cachedAt: now });
    return downsampled;
  }

  private async fetchYahooChartData(
    symbol: string,
    range: ChartRange,
    currentPrice: number,
  ): Promise<ChartPoint[]> {
    // If derived metal, map to futures
    let querySymbol = symbol;
    if (symbol === 'GOLD_INR_GRAM') querySymbol = 'GC=F';
    else if (symbol === 'SILVER_INR_GRAM') querySymbol = 'SI=F';

    const rangeConfig = getChartRangeConfig(range);
    const period1 = new Date(Date.now() - rangeConfig.spanMs);

    const result: any = await this.yf.chart(querySymbol, {
      period1,
      interval: rangeConfig.interval,
    });

    if (!result || !result.quotes || result.quotes.length === 0) {
      throw new Error(`No Yahoo chart quotes returned for ${querySymbol}`);
    }

    const rawQuotes: any[] = result.quotes.filter(
      (q: any) => Number.isFinite(q.close) && q.close > 0,
    );

    if (rawQuotes.length === 0) {
      throw new Error(`All Yahoo chart quotes were invalid for ${querySymbol}`);
    }

    // Scale quotes to match current price endpoint
    const lastRawPrice = rawQuotes[rawQuotes.length - 1].close;
    const ratio = currentPrice / lastRawPrice;

    return rawQuotes.map((q: any) => ({
      t: new Date(q.date).getTime(),
      v: Math.round(q.close * ratio * 100) / 100,
    }));
  }

  private async fetchMfChartData(
    schemeCode: string,
    spanMs: number,
  ): Promise<ChartPoint[]> {
    const res = await fetch(`https://api.mfapi.in/mf/${schemeCode}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`mfapi.in responded with ${res.status}`);

    const json = await res.json();
    if (!json || !Array.isArray(json.data) || json.data.length === 0) {
      throw new Error('No historical data in mfapi.in response');
    }

    const cutoff = Date.now() - spanMs;
    const validPoints: ChartPoint[] = [];

    // mfapi.in data is newest to oldest
    for (const item of json.data) {
      // Format is DD-MM-YYYY
      const parts = item.date.split('-');
      if (parts.length === 3) {
        const d = new Date(
          Number(parts[2]),
          Number(parts[1]) - 1,
          Number(parts[0]),
        );
        const t = d.getTime();
        if (t < cutoff && validPoints.length > 5) break;

        const v = parseFloat(item.nav);
        if (Number.isFinite(v) && v > 0) {
          validPoints.push({ t, v });
        }
      }
    }

    // Reverse to chronological order (oldest -> newest)
    validPoints.reverse();
    return validPoints;
  }

  /**
   * Generates historical portfolio valuation over time for the specified range.
   * For each time point, sums quantity held at that time × historical price,
   * where quantity at time t is rebuilt from executed orders up to t.
   * Downsamples to at most 200 points.
   */
  async getPortfolioPerformance(
    userId: string,
    rangeStr = '1M',
  ): Promise<ChartPoint[]> {
    const orders = await this.prisma.tradeOrder.findMany({
      where: {
        userId,
        status: 'EXECUTED',
      },
      orderBy: { createdAt: 'asc' },
      select: {
        instrumentId: true,
        side: true,
        quantity: true,
        createdAt: true,
      },
    });

    // If the user has no orders return an empty array
    if (!orders || orders.length === 0) {
      return [];
    }

    const config = getChartRangeConfig(rangeStr);
    const now = Date.now();
    const windowStart = now - config.spanMs;

    // Fetch chart data for each unique instrument traded (reusing B3 cached charts)
    const uniqueInstrumentIds = Array.from(
      new Set(orders.map((o) => o.instrumentId)),
    );

    const chartMap = new Map<string, ChartPoint[]>();
    for (const instId of uniqueInstrumentIds) {
      const chartPoints = await this.getInstrumentChart(instId, config.range);
      chartMap.set(instId, chartPoints);
    }

    // Assemble timeline points within range window
    const timestampSet = new Set<number>();

    // Include points from instrument charts that fall in [windowStart, now]
    for (const pts of chartMap.values()) {
      for (const p of pts) {
        if (p.t >= windowStart && p.t <= now) {
          timestampSet.add(p.t);
        }
      }
    }

    // Also include order execution timestamps within window for exact step-up transitions
    for (const o of orders) {
      const t = new Date(o.createdAt).getTime();
      if (t >= windowStart && t <= now) {
        if (t - 1 >= windowStart) {
          timestampSet.add(t - 1);
        }
        timestampSet.add(t);
      }
    }

    timestampSet.add(windowStart);
    timestampSet.add(now);

    const timeline = Array.from(timestampSet).sort((a, b) => a - b);
    const series: ChartPoint[] = [];

    for (const t of timeline) {
      const holdings = reconstructQuantitiesAtTime(orders, t);
      let totalVal = 0;

      for (const [instId, qty] of holdings.entries()) {
        if (qty > 0) {
          const pts = chartMap.get(instId) || [];
          const price = getPriceAtTime(pts, t);
          totalVal += qty * price;
        }
      }

      series.push({
        t,
        v: Math.round(totalVal * 100) / 100,
      });
    }

    return downsamplePoints(series, 200);
  }
}
