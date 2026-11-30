import { NotFoundException } from '@nestjs/common';
import {
  PortfolioInstrumentsService,
  getChartRangeConfig,
  downsamplePoints,
  generateMockChartSeries,
  isInstrumentStale,
  seriesBetween,
} from './portfolio-instruments.service';
import { PrismaService } from '../prisma/prisma.service';

describe('PortfolioInstruments - Unit Tests', () => {
  describe('Range to interval mapping (getChartRangeConfig)', () => {
    it('maps 1D to 2m interval with appropriate span', () => {
      const config = getChartRangeConfig('1D');
      expect(config.range).toBe('1D');
      expect(config.interval).toBe('2m');
      expect(config.pointsCount).toBe(48);
      expect(config.spanMs).toBe(6.25 * 60 * 60 * 1000);
    });

    it('maps 1W to 15m interval', () => {
      const config = getChartRangeConfig('1W');
      expect(config.range).toBe('1W');
      expect(config.interval).toBe('15m');
      expect(config.pointsCount).toBe(35);
      expect(config.spanMs).toBe(7 * 24 * 60 * 60 * 1000);
    });

    it('maps 1M to 1d interval', () => {
      const config = getChartRangeConfig('1M');
      expect(config.range).toBe('1M');
      expect(config.interval).toBe('1d');
      expect(config.pointsCount).toBe(30);
      expect(config.spanMs).toBe(30 * 24 * 60 * 60 * 1000);
    });

    it('maps 3M to 1d interval', () => {
      const config = getChartRangeConfig('3M');
      expect(config.range).toBe('3M');
      expect(config.interval).toBe('1d');
      expect(config.pointsCount).toBe(45);
      expect(config.spanMs).toBe(90 * 24 * 60 * 60 * 1000);
    });

    it('maps 1Y to 1d interval', () => {
      const config = getChartRangeConfig('1Y');
      expect(config.range).toBe('1Y');
      expect(config.interval).toBe('1d');
      expect(config.pointsCount).toBe(52);
      expect(config.spanMs).toBe(365 * 24 * 60 * 60 * 1000);
    });

    it('maps ALL to 1wk interval', () => {
      const config = getChartRangeConfig('ALL');
      expect(config.range).toBe('ALL');
      expect(config.interval).toBe('1wk');
      expect(config.pointsCount).toBe(60);
      expect(config.spanMs).toBe(5 * 365 * 24 * 60 * 60 * 1000);
    });

    it('defaults to 1M when given undefined or unrecognized range', () => {
      const configDef = getChartRangeConfig();
      expect(configDef.range).toBe('1M');
      expect(configDef.interval).toBe('1d');

      const configUnknown = getChartRangeConfig('XYZ');
      expect(configUnknown.range).toBe('1M');
    });
  });

  describe('Downsampler (downsamplePoints)', () => {
    it('returns empty array when given empty input', () => {
      expect(downsamplePoints([], 200)).toEqual([]);
    });

    it('returns original points unchanged when count <= maxPoints', () => {
      const points = [
        { t: 1000, v: 10 },
        { t: 2000, v: 11 },
        { t: 3000, v: 12 },
      ];
      expect(downsamplePoints(points, 200)).toEqual(points);
      expect(downsamplePoints(points, 3)).toEqual(points);
    });

    it('downsamples larger dataset to exactly maxPoints', () => {
      const totalPoints = 500;
      const maxPoints = 200;
      const points = Array.from({ length: totalPoints }, (_, i) => ({
        t: 1000000 + i * 60000,
        v: 100 + Math.sin(i / 10) * 10,
      }));

      const downsampled = downsamplePoints(points, maxPoints);
      expect(downsampled).toHaveLength(maxPoints);

      // Must preserve exact first point
      expect(downsampled[0]).toEqual(points[0]);

      // Must preserve exact last point
      expect(downsampled[downsampled.length - 1]).toEqual(points[points.length - 1]);

      // Timestamps must be strictly ascending
      for (let i = 1; i < downsampled.length; i++) {
        expect(downsampled[i].t).toBeGreaterThan(downsampled[i - 1].t);
      }
    });
  });

  describe('Mock chart series determinism and current price preservation', () => {
    const anchorTime = 1700000000000;
    const currentPrice = 3845.5;

    it('produces identical series on multiple calls with same inputs', () => {
      const series1 = generateMockChartSeries('TCS', currentPrice, '1M', anchorTime);
      const series2 = generateMockChartSeries('TCS', currentPrice, '1M', anchorTime);

      expect(series1).toEqual(series2);
      expect(series1.length).toBeGreaterThan(10);
    });

    it('produces different series for different instrumentIds', () => {
      const seriesTCS = generateMockChartSeries('TCS', currentPrice, '1M', anchorTime);
      const seriesINFY = generateMockChartSeries('INFY', currentPrice, '1M', anchorTime);

      expect(seriesTCS).not.toEqual(seriesINFY);
    });

    it('ends strictly at the current price', () => {
      const series = generateMockChartSeries('TCS', currentPrice, '1M', anchorTime);
      const lastPoint = series[series.length - 1];

      expect(lastPoint.v).toBe(currentPrice);
      expect(lastPoint.t).toBe(anchorTime);
    });

    it('series has chronological timestamps and positive prices', () => {
      const series = generateMockChartSeries('RELIANCE', 1340.25, '1D', anchorTime);
      expect(series[series.length - 1].v).toBe(1340.25);

      for (let i = 0; i < series.length; i++) {
        expect(series[i].v).toBeGreaterThan(0);
        if (i > 0) {
          expect(series[i].t).toBeGreaterThan(series[i - 1].t);
        }
      }
    });

    it('seriesBetween generates requested count of points ending at endVal', () => {
      const pts = seriesBetween(42, 20, 100, 150, 0.01);
      expect(pts).toHaveLength(20);
      expect(pts[19]).toBe(150);
      expect(pts[0]).toBe(100);
    });
  });

  describe('Instrument staleness (isInstrumentStale)', () => {
    const now = new Date('2026-11-30T11:00:00.000Z'); // Inside or test baseline

    it('flags instrument without lastUpdated as stale', () => {
      const inst: any = { assetClass: 'stock', lastUpdated: null };
      expect(isInstrumentStale(inst, now)).toBe(true);
    });

    it('checks MF staleness based on 3-day window', () => {
      const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
      const fourDaysAgo = new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000);

      const freshMf: any = { assetClass: 'mf', lastUpdated: twoDaysAgo };
      const staleMf: any = { assetClass: 'mf', lastUpdated: fourDaysAgo };

      expect(isInstrumentStale(freshMf, now)).toBe(false);
      expect(isInstrumentStale(staleMf, now)).toBe(true);
    });

    it('handles stock staleness correctly relative to 30 mins window', () => {
      // 10 mins ago -> not stale
      const tenMinsAgo = new Date(now.getTime() - 10 * 60 * 1000);
      const freshStock: any = { assetClass: 'stock', lastUpdated: tenMinsAgo };
      // Even during market hours, 10 mins is fresh
      expect(isInstrumentStale(freshStock, now)).toBe(false);
    });
  });

  describe('PortfolioInstrumentsService with Mock Prisma', () => {
    let service: PortfolioInstrumentsService;
    let mockPrisma: any;

    beforeEach(() => {
      mockPrisma = {
        instrument: {
          findMany: jest.fn(),
          findFirst: jest.fn(),
        },
      };
      service = new PortfolioInstrumentsService(mockPrisma as PrismaService);
      service.setMode('mock');
    });

    it('getInstruments calls findMany with correct filters and sort', async () => {
      const mockRows = [
        {
          instrumentId: 'TCS',
          symbol: 'TCS',
          name: 'Tata Consultancy Services',
          assetClass: 'stock',
          price: 3845.5,
          dayChangePct: 1.25,
          lastUpdated: new Date(),
          isActive: true,
        },
      ];
      mockPrisma.instrument.findMany.mockResolvedValue(mockRows);

      const result = await service.getInstruments({
        assetClass: 'stock',
        q: 'tata',
        sort: 'gainers',
        limit: 10,
      });

      expect(mockPrisma.instrument.findMany).toHaveBeenCalledWith({
        where: {
          isActive: true,
          assetClass: 'stock',
          OR: [
            { name: { contains: 'tata', mode: 'insensitive' } },
            { symbol: { contains: 'tata', mode: 'insensitive' } },
            { instrumentId: { contains: 'tata', mode: 'insensitive' } },
          ],
        },
        orderBy: { dayChangePct: 'desc' },
        take: 10,
      });

      expect(result).toHaveLength(1);
      expect(result[0].instrumentId).toBe('TCS');
      expect(typeof result[0].stale).toBe('boolean');
    });

    it('getInstrumentById throws NotFoundException when not found', async () => {
      mockPrisma.instrument.findFirst.mockResolvedValue(null);
      await expect(service.getInstrumentById('NON_EXISTENT')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('getInstrumentById returns instrument when found', async () => {
      const mockInst = {
        instrumentId: 'INFY',
        symbol: 'INFY',
        name: 'Infosys Ltd',
        assetClass: 'stock',
        price: 1870.0,
        dayChangePct: -0.5,
        lastUpdated: new Date(),
        isActive: true,
      };
      mockPrisma.instrument.findFirst.mockResolvedValue(mockInst);

      const result = await service.getInstrumentById('INFY');
      expect(result.instrumentId).toBe('INFY');
      expect(typeof result.stale).toBe('boolean');
    });

    it('getIndices returns 3 indices with ~20-point sparklines in mock mode', async () => {
      const indices = await service.getIndices();
      expect(indices).toHaveLength(3);

      const [nifty, sensex, bankNifty] = indices;
      expect(nifty.name).toBe('NIFTY 50');
      expect(nifty.sparkline).toHaveLength(20);
      expect(sensex.name).toBe('SENSEX');
      expect(sensex.sparkline).toHaveLength(20);
      expect(bankNifty.name).toBe('BANK NIFTY');
      expect(bankNifty.sparkline).toHaveLength(20);
    });

    it('getInstrumentChart generates deterministic mock series ending at current price', async () => {
      const mockInst = {
        instrumentId: 'TCS',
        symbol: 'TCS',
        name: 'Tata Consultancy Services',
        assetClass: 'stock',
        price: 3900.0,
        dayChangePct: 0.8,
        lastUpdated: new Date(),
        isActive: true,
      };
      mockPrisma.instrument.findFirst.mockResolvedValue(mockInst);

      const chart = await service.getInstrumentChart('TCS', '1M');
      expect(chart.length).toBeGreaterThan(10);
      expect(chart.length).toBeLessThanOrEqual(200);

      // Last point should match the instrument price
      expect(chart[chart.length - 1].v).toBe(3900.0);

      // Second call within 10 minutes should return cached result
      const cachedChart = await service.getInstrumentChart('TCS', '1M');
      expect(cachedChart).toBe(chart);
    });
  });
});
