import {
  PortfolioInstrumentsService,
  reconstructQuantitiesAtTime,
  getPriceAtTime,
  ExecutedOrderSummary,
} from './portfolio-instruments.service';
import { PrismaService } from '../prisma/prisma.service';

describe('PortfolioPerformance - Unit Tests (B7)', () => {
  describe('Quantity-at-Time Reconstruction (reconstructQuantitiesAtTime)', () => {
    const orders: ExecutedOrderSummary[] = [
      {
        instrumentId: 'TCS',
        side: 'BUY',
        quantity: 10,
        createdAt: new Date('2026-01-01T10:00:00Z'),
      },
      {
        instrumentId: 'INFY',
        side: 'BUY',
        quantity: 20,
        createdAt: new Date('2026-01-15T10:00:00Z'),
      },
      {
        instrumentId: 'TCS',
        side: 'BUY',
        quantity: 5,
        createdAt: new Date('2026-02-01T10:00:00Z'),
      },
      {
        instrumentId: 'TCS',
        side: 'SELL',
        quantity: 3,
        createdAt: new Date('2026-02-15T10:00:00Z'),
      },
    ];

    it('returns empty holdings map before any orders execute', () => {
      const t = new Date('2025-12-31T23:59:59Z').getTime();
      const holdings = reconstructQuantitiesAtTime(orders, t);

      expect(holdings.get('TCS') || 0).toBe(0);
      expect(holdings.get('INFY') || 0).toBe(0);
    });

    it('reflects only the first BUY after 2026-01-01', () => {
      const t = new Date('2026-01-05T00:00:00Z').getTime();
      const holdings = reconstructQuantitiesAtTime(orders, t);

      expect(holdings.get('TCS')).toBe(10);
      expect(holdings.get('INFY') || 0).toBe(0);
    });

    it('reflects both instruments after 2026-01-15', () => {
      const t = new Date('2026-01-20T00:00:00Z').getTime();
      const holdings = reconstructQuantitiesAtTime(orders, t);

      expect(holdings.get('TCS')).toBe(10);
      expect(holdings.get('INFY')).toBe(20);
    });

    it('reflects second BUY accumulating holding on 2026-02-01', () => {
      const t = new Date('2026-02-05T00:00:00Z').getTime();
      const holdings = reconstructQuantitiesAtTime(orders, t);

      expect(holdings.get('TCS')).toBe(15); // 10 + 5
      expect(holdings.get('INFY')).toBe(20);
    });

    it('reflects reduction on partial SELL after 2026-02-15', () => {
      const t = new Date('2026-03-01T00:00:00Z').getTime();
      const holdings = reconstructQuantitiesAtTime(orders, t);

      expect(holdings.get('TCS')).toBe(12); // 15 - 3
      expect(holdings.get('INFY')).toBe(20);
    });

    it('clamps to zero if sell exceeds current quantity', () => {
      const oversellOrders: ExecutedOrderSummary[] = [
        {
          instrumentId: 'TCS',
          side: 'BUY',
          quantity: 5,
          createdAt: new Date('2026-01-01T00:00:00Z'),
        },
        {
          instrumentId: 'TCS',
          side: 'SELL',
          quantity: 10,
          createdAt: new Date('2026-01-02T00:00:00Z'),
        },
      ];
      const t = new Date('2026-01-05T00:00:00Z').getTime();
      const holdings = reconstructQuantitiesAtTime(oversellOrders, t);

      expect(holdings.get('TCS')).toBe(0);
    });
  });

  describe('Price At Time Lookup (getPriceAtTime)', () => {
    const chart = [
      { t: 1000, v: 100 },
      { t: 2000, v: 110 },
      { t: 3000, v: 120 },
      { t: 4000, v: 130 },
    ];

    it('returns 0 for empty chart', () => {
      expect(getPriceAtTime([], 2500)).toBe(0);
    });

    it('returns boundary values outside chart timestamps', () => {
      expect(getPriceAtTime(chart, 500)).toBe(100);
      expect(getPriceAtTime(chart, 5000)).toBe(130);
    });

    it('returns exact value at chart timestamps', () => {
      expect(getPriceAtTime(chart, 1000)).toBe(100);
      expect(getPriceAtTime(chart, 2000)).toBe(110);
      expect(getPriceAtTime(chart, 3000)).toBe(120);
      expect(getPriceAtTime(chart, 4000)).toBe(130);
    });

    it('returns forward-fill price between timestamps', () => {
      expect(getPriceAtTime(chart, 1500)).toBe(100);
      expect(getPriceAtTime(chart, 2999)).toBe(110);
      expect(getPriceAtTime(chart, 3500)).toBe(120);
    });
  });

  describe('Portfolio Performance Series (getPortfolioPerformance)', () => {
    let service: PortfolioInstrumentsService;
    let mockPrisma: any;

    beforeEach(() => {
      mockPrisma = {
        tradeOrder: {
          findMany: jest.fn(),
        },
        instrument: {
          findFirst: jest.fn(),
          findMany: jest.fn(),
        },
      };
      service = new PortfolioInstrumentsService(mockPrisma as PrismaService);
      service.setMode('mock');
    });

    it('returns empty array when user has no executed orders', async () => {
      mockPrisma.tradeOrder.findMany.mockResolvedValue([]);

      const result = await service.getPortfolioPerformance('u-no-orders', '1M');
      expect(result).toEqual([]);
    });

    it('builds performance series stepping up at purchase times', async () => {
      const now = Date.now();
      const tenDaysAgo = new Date(now - 10 * 24 * 60 * 60 * 1000);
      const fiveDaysAgo = new Date(now - 5 * 24 * 60 * 60 * 1000);

      // User bought 2 shares of TCS 10 days ago, and 3 shares of TCS 5 days ago
      mockPrisma.tradeOrder.findMany.mockResolvedValue([
        {
          instrumentId: 'TCS',
          side: 'BUY',
          quantity: 2,
          createdAt: tenDaysAgo,
        },
        {
          instrumentId: 'TCS',
          side: 'BUY',
          quantity: 3,
          createdAt: fiveDaysAgo,
        },
      ]);

      mockPrisma.instrument.findFirst.mockResolvedValue({
        instrumentId: 'TCS',
        symbol: 'TCS',
        name: 'Tata Consultancy Services',
        assetClass: 'stock',
        price: 3000,
        isActive: true,
      });

      const series = await service.getPortfolioPerformance('u1', '1M');

      expect(series.length).toBeGreaterThan(0);
      expect(series.length).toBeLessThanOrEqual(200);

      // Verify points before 10 days ago are 0
      const pointBeforeFirstBuy = series.find(
        (p) => p.t < tenDaysAgo.getTime() - 1000,
      );
      if (pointBeforeFirstBuy) {
        expect(pointBeforeFirstBuy.v).toBe(0);
      }

      // Verify points after second buy are positive and reflect 5 shares total
      const lastPoint = series[series.length - 1];
      expect(lastPoint.v).toBeGreaterThan(10000); // 5 shares * ~3000 = ~15,000
    });
  });
});
