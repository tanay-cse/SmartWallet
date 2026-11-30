import {
  isMarketOpen,
  calculateDerivedMetalPrice,
  applyRandomWalk,
} from './market-data.helpers';
import { parseAmfiNavText } from './providers/amfi.provider';
import { YahooProvider } from './providers/yahoo.provider';
import { MarketDataService } from './market-data.service';

describe('Market Data Unit Tests', () => {
  describe('isMarketOpen Boundaries (IST)', () => {
    it('should return false before market opens (e.g. 09:14 IST on Monday)', () => {
      // 09:14 IST is 03:44 UTC
      const date = new Date(Date.UTC(2026, 10, 30, 3, 44, 0)); // Mon Nov 30 2026
      expect(isMarketOpen(date)).toBe(false);
    });

    it('should return true exactly at market open (09:15 IST on Monday)', () => {
      // 09:15 IST is 03:45 UTC
      const date = new Date(Date.UTC(2026, 10, 30, 3, 45, 0));
      expect(isMarketOpen(date)).toBe(true);
    });

    it('should return true during regular trading hours (12:30 IST on Wednesday)', () => {
      // 12:30 IST is 07:00 UTC
      const date = new Date(Date.UTC(2026, 11, 2, 7, 0, 0));
      expect(isMarketOpen(date)).toBe(true);
    });

    it('should return true exactly at market close boundary (15:30 IST on Friday)', () => {
      // 15:30 IST is 10:00 UTC
      const date = new Date(Date.UTC(2026, 11, 4, 10, 0, 0));
      expect(isMarketOpen(date)).toBe(true);
    });

    it('should return false after market closes (15:31 IST on Friday)', () => {
      // 15:31 IST is 10:01 UTC
      const date = new Date(Date.UTC(2026, 11, 4, 10, 1, 0));
      expect(isMarketOpen(date)).toBe(false);
    });

    it('should return false on weekends (Saturday & Sunday)', () => {
      // Saturday 12:00 IST
      const saturday = new Date(Date.UTC(2026, 11, 5, 6, 30, 0));
      // Sunday 12:00 IST
      const sunday = new Date(Date.UTC(2026, 11, 6, 6, 30, 0));
      expect(isMarketOpen(saturday)).toBe(false);
      expect(isMarketOpen(sunday)).toBe(false);
    });
  });

  describe('Derived Gold & Silver Math', () => {
    it('should compute spot price per gram from USD/oz and USDINR rate', () => {
      // (3000 USD/oz * 83 USDINR) / 31.1035 = 8005.53 INR/g
      const price = calculateDerivedMetalPrice(3000, 83);
      expect(price).toBe(8005.53);
    });

    it('should return 0 for non-positive or missing inputs', () => {
      expect(calculateDerivedMetalPrice(0, 83)).toBe(0);
      expect(calculateDerivedMetalPrice(3000, 0)).toBe(0);
      expect(calculateDerivedMetalPrice(-100, 83)).toBe(0);
    });
  });

  describe('AMFI NAVAll.txt Parser', () => {
    const sampleAmfiText = `
Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date
122639;INF879O01027;-;Parag Parikh Flexi Cap Fund;Direct Plan;Growth;95.8566;27-Nov-2026
120716;INF789F01XA0;-;UTI Nifty 50 Index Fund;Direct Plan;Growth;180.41;27-Nov-2026
118955;INF179K01BE2;-;HDFC Flexi Cap Fund;Direct Plan;Growth;2150.32;27-Nov-2026
InvalidLineWithoutEnoughColumns;123
999999;ISIN1;ISIN2;Test Fund;Direct;Growth;N.A.;27-Nov-2026
`;

    it('should parse scheme codes and NAVs correctly from sample text', () => {
      const parsed = parseAmfiNavText(sampleAmfiText);
      expect(parsed.size).toBe(3);

      const ppfas = parsed.get('122639');
      expect(ppfas).toBeDefined();
      expect(ppfas?.nav).toBe(95.8566);
      expect(ppfas?.dateStr).toBe('27-Nov-2026');

      const uti = parsed.get('120716');
      expect(uti?.nav).toBe(180.41);
    });

    it('should filter only target symbols if specified', () => {
      const parsed = parseAmfiNavText(sampleAmfiText, ['122639']);
      expect(parsed.size).toBe(1);
      expect(parsed.has('122639')).toBe(true);
      expect(parsed.has('120716')).toBe(false);
    });

    it('should ignore invalid lines and non-numeric NAVs', () => {
      const parsed = parseAmfiNavText(sampleAmfiText);
      expect(parsed.has('999999')).toBe(false); // NAV was "N.A."
      expect(parsed.has('InvalidLineWithoutEnoughColumns')).toBe(false);
    });
  });

  describe('Random Walk Simulation', () => {
    it('should apply ₹0.05 tick sizes for equities', () => {
      const result = applyRandomWalk(1500, 1500, 1490, 'stock');
      // Number multiplied by 20 should be an integer for ₹0.05 ticks
      expect(Math.round(result.price * 20)).toBeCloseTo(result.price * 20, 4);
      expect(Number.isFinite(result.dayChangePct)).toBe(true);
    });
  });

  describe('Failure-Keeps-Last-Price Behavior in MarketDataService', () => {
    let service: MarketDataService;
    let mockPrisma: any;
    let mockYahoo: any;
    let mockAmfi: any;

    beforeEach(() => {
      mockPrisma = {
        instrument: {
          findMany: jest.fn(),
          update: jest.fn(),
        },
      };
      mockYahoo = {
        getQuotes: jest.fn(),
      };
      mockAmfi = {
        getQuotes: jest.fn(),
      };

      service = new MarketDataService(mockPrisma, mockYahoo, mockAmfi);
    });

    it('should not update instruments when provider fails or returns empty quotes', async () => {
      process.env.MARKET_DATA_MODE = 'live';

      mockPrisma.instrument.findMany.mockResolvedValue([
        {
          instrumentId: 'RELIANCE',
          provider: 'YAHOO',
          providerSymbol: 'RELIANCE.NS',
          price: 1486.4,
          prevClose: 1470.0,
        },
      ]);

      // Provider throws or returns empty
      mockYahoo.getQuotes.mockRejectedValue(new Error('Network timeout'));

      await service.refreshAll();

      // Database price update must NOT be called on failure — keeping last price
      expect(mockPrisma.instrument.update).not.toHaveBeenCalled();
    });

    it('should reject NaN or 0 prices and preserve stored values', async () => {
      process.env.MARKET_DATA_MODE = 'live';

      mockPrisma.instrument.findMany.mockResolvedValue([
        {
          instrumentId: 'TCS',
          provider: 'YAHOO',
          providerSymbol: 'TCS.NS',
          price: 3400.0,
          prevClose: 3400.0,
        },
      ]);

      mockYahoo.getQuotes.mockResolvedValue([
        { symbol: 'TCS.NS', price: 0, prevClose: 0, asOf: new Date() },
      ]);

      await service.refreshAll();

      expect(mockPrisma.instrument.update).not.toHaveBeenCalled();
    });
  });
});
