import { PortfolioService } from './portfolio.service';
import { PrismaService } from '../prisma/prisma.service';

describe('PortfolioHoldings & Summary - Unit Tests (B5)', () => {
  let service: PortfolioService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      portfolioHolding: {
        findMany: jest.fn(),
      },
      tradeOrder: {
        findMany: jest.fn(),
      },
    };

    service = new PortfolioService(mockPrisma as PrismaService);
  });

  describe('getHoldings', () => {
    it('returns empty array when user has no holdings', async () => {
      mockPrisma.portfolioHolding.findMany.mockResolvedValue([]);
      const result = await service.getHoldings('u1');
      expect(result).toEqual([]);
    });

    it('calculates invested, currentValue, pnl, pnlPct and dayChange correctly', async () => {
      const mockHoldings = [
        {
          holdingId: 'h1',
          userId: 'u1',
          instrumentId: 'TCS',
          quantity: 10,
          avgPrice: 3000,
          instrument: {
            instrumentId: 'TCS',
            symbol: 'TCS',
            name: 'Tata Consultancy Services',
            assetClass: 'stock',
            category: 'IT Services',
            bucket: 'EQUITY',
            price: 3500,
            prevClose: 3400,
            dayChangePct: 2.94,
            unit: 'share',
            lastUpdated: new Date(),
            isActive: true,
          },
        },
        {
          holdingId: 'h2',
          userId: 'u1',
          instrumentId: 'GOLD_24K',
          quantity: 2,
          avgPrice: 7000,
          instrument: {
            instrumentId: 'GOLD_24K',
            symbol: 'GOLD24K',
            name: '24K Digital Gold',
            assetClass: 'gold',
            category: 'Precious Metals',
            bucket: 'COMMODITY',
            price: 6800,
            prevClose: 6900,
            dayChangePct: -1.45,
            unit: 'gram',
            lastUpdated: new Date(),
            isActive: true,
          },
        },
      ];

      mockPrisma.portfolioHolding.findMany.mockResolvedValue(mockHoldings);

      const holdings = await service.getHoldings('u1');
      expect(holdings).toHaveLength(2);

      // TCS: 10 shares @ avg 3000, current 3500, prevClose 3400
      const tcs = holdings[0];
      expect(tcs.invested).toBe(30000); // 10 * 3000
      expect(tcs.currentValue).toBe(35000); // 10 * 3500
      expect(tcs.pnl).toBe(5000); // 35000 - 30000
      expect(tcs.pnlPct).toBe(16.67); // (5000 / 30000) * 100
      expect(tcs.dayChange).toBe(1000); // 10 * (3500 - 3400)
      expect(tcs.bucket).toBe('EQUITY');
      expect(typeof tcs.instrument.stale).toBe('boolean');

      // GOLD: 2 grams @ avg 7000, current 6800, prevClose 6900
      const gold = holdings[1];
      expect(gold.invested).toBe(14000); // 2 * 7000
      expect(gold.currentValue).toBe(13600); // 2 * 6800
      expect(gold.pnl).toBe(-400); // 13600 - 14000
      expect(gold.pnlPct).toBe(-2.86); // (-400 / 14000) * 100
      expect(gold.dayChange).toBe(-200); // 2 * (6800 - 6900)
      expect(gold.bucket).toBe('COMMODITY');
    });
  });

  describe('getSummary', () => {
    it('returns zeroed summary with xirr null when user has no holdings', async () => {
      mockPrisma.portfolioHolding.findMany.mockResolvedValue([]);
      mockPrisma.tradeOrder.findMany.mockResolvedValue([]);

      const summary = await service.getSummary('u1');
      expect(summary.currentValue).toBe(0);
      expect(summary.invested).toBe(0);
      expect(summary.pnl).toBe(0);
      expect(summary.pnlPct).toBe(0);
      expect(summary.dayChange).toBe(0);
      expect(summary.xirr).toBeNull();
      expect(summary.asOf).toBeNull();
      expect(summary.stale).toBe(false);
      expect(summary.allocation).toEqual({
        EQUITY: { value: 0, pct: 0 },
        DEBT: { value: 0, pct: 0 },
        COMMODITY: { value: 0, pct: 0 },
      });
    });

    it('aggregates total values, P&L, allocation across buckets, and XIRR', async () => {
      const now = new Date();
      const olderDate = new Date(now.getTime() - 10 * 60 * 1000); // 10 mins ago

      const mockHoldings = [
        {
          holdingId: 'h1',
          userId: 'u1',
          instrumentId: 'TCS',
          quantity: 10,
          avgPrice: 3000, // invested 30,000
          instrument: {
            instrumentId: 'TCS',
            symbol: 'TCS',
            name: 'Tata Consultancy Services',
            assetClass: 'stock',
            bucket: 'EQUITY',
            price: 3500, // value 35,000, pnl +5000, dayChange +1000
            prevClose: 3400,
            lastUpdated: olderDate,
            isActive: true,
          },
        },
        {
          holdingId: 'h2',
          userId: 'u1',
          instrumentId: 'GILT_FUND',
          quantity: 100,
          avgPrice: 100, // invested 10,000
          instrument: {
            instrumentId: 'GILT_FUND',
            symbol: 'GILT',
            name: 'Government Gilt Fund',
            assetClass: 'mf',
            bucket: 'DEBT',
            price: 105, // value 10,500, pnl +500, dayChange +50
            prevClose: 104.5,
            lastUpdated: now,
            isActive: true,
          },
        },
        {
          holdingId: 'h3',
          userId: 'u1',
          instrumentId: 'GOLD_24K',
          quantity: 1,
          avgPrice: 4000, // invested 4,000
          instrument: {
            instrumentId: 'GOLD_24K',
            symbol: 'GOLD24K',
            name: '24K Digital Gold',
            assetClass: 'gold',
            bucket: 'COMMODITY',
            price: 4500, // value 4,500, pnl +500, dayChange -100
            prevClose: 4600,
            lastUpdated: now,
            isActive: true,
          },
        },
      ];

      mockPrisma.portfolioHolding.findMany.mockResolvedValue(mockHoldings);

      // Mock an executed BUY 1 year ago so XIRR can be calculated
      const oneYearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      mockPrisma.tradeOrder.findMany.mockResolvedValue([
        {
          orderId: 'ord-1',
          userId: 'u1',
          side: 'BUY',
          amount: 44000, // Total invested was 44,000
          status: 'EXECUTED',
          createdAt: oneYearAgo,
        },
      ]);

      const summary = await service.getSummary('u1');

      // Total invested = 30,000 + 10,000 + 4,000 = 44,000
      expect(summary.invested).toBe(44000);

      // Total currentValue = 35,000 + 10,500 + 4,500 = 50,000
      expect(summary.currentValue).toBe(50000);

      // PnL = 50,000 - 44,000 = 6,000
      expect(summary.pnl).toBe(6000);
      expect(summary.pnlPct).toBe(13.64); // (6000 / 44000) * 100

      // DayChange = 1000 + 50 - 100 = 950
      expect(summary.dayChange).toBe(950);

      // Bucket Allocation:
      // Total value = 50,000
      // EQUITY: 35,000 / 50,000 = 70.0%
      // DEBT: 10,500 / 50,000 = 21.0%
      // COMMODITY: 4,500 / 50,000 = 9.0%
      expect(summary.allocation.EQUITY).toEqual({ value: 35000, pct: 70 });
      expect(summary.allocation.DEBT).toEqual({ value: 10500, pct: 21 });
      expect(summary.allocation.COMMODITY).toEqual({ value: 4500, pct: 9 });

      // asOf is the oldest lastUpdated (olderDate)
      expect(summary.asOf).toEqual(olderDate);

      // XIRR: -44,000 1 year ago, +50,000 today -> approx 13.64%
      expect(summary.xirr).toBeCloseTo(0.1364, 2);
    });
  });
});
