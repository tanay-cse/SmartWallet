import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { QuoteResult } from './market-data.interface';
import { YahooProvider } from './providers/yahoo.provider';
import { AmfiProvider } from './providers/amfi.provider';
import { isMarketOpen, applyRandomWalk } from './market-data.helpers';
import { matchOpenOrders } from '../portfolio/portfolio.service';

@Injectable()
export class MarketDataService implements OnModuleInit {
  private readonly logger = new Logger(MarketDataService.name);
  private readonly cache = new Map<string, QuoteResult>();
  private hasRunPostCloseRefresh = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly yahooProvider: YahooProvider,
    private readonly amfiProvider: AmfiProvider,
  ) {}

  async onModuleInit() {
    this.logger.log(`MarketDataService initialized (Mode: ${this.getMode()})`);
    // Run an initial refresh on startup so quotes are cached immediately
    await this.refreshAll().catch((err) =>
      this.logger.error(`Initial market data refresh failed: ${err.message}`),
    );
  }

  getMode(): 'live' | 'mock' {
    const mode = (process.env.MARKET_DATA_MODE || 'mock').trim().toLowerCase();
    return mode === 'live' ? 'live' : 'mock';
  }

  /** Returns latest cached quote by providerSymbol or instrumentId */
  getLatestQuote(symbol: string): QuoteResult | undefined {
    return this.cache.get(symbol);
  }

  /** Returns all cached quotes in memory */
  getAllCachedQuotes(): Map<string, QuoteResult> {
    return new Map(this.cache);
  }

  /**
   * Refreshes stocks, indices, and derived metals.
   * Runs every 60 seconds during NSE hours (09:15-15:30 IST) and once shortly after close.
   */
  @Interval(60000)
  async refreshStocksAndIndices() {
    const marketOpen = isMarketOpen();
    const mode = this.getMode();

    if (mode === 'live') {
      if (!marketOpen) {
        if (!this.hasRunPostCloseRefresh) {
          this.logger.log('Running final post-market-close quote refresh...');
          await this.executeStocksAndIndicesRefresh();
          this.hasRunPostCloseRefresh = true;
        }
        return;
      }
      this.hasRunPostCloseRefresh = false;
      await this.executeStocksAndIndicesRefresh();
    } else {
      // In mock mode, apply random-walk updates continuously so the demo moves offline
      await this.executeMockRefresh();
    }
  }

  /**
   * Refreshes Mutual Fund NAVs every 6 hours.
   */
  @Cron('0 */6 * * *')
  async refreshMutualFundNavs() {
    if (this.getMode() === 'live') {
      await this.executeMfRefresh();
    }
  }

  /** Convenience method to refresh all instruments */
  async refreshAll() {
    if (this.getMode() === 'live') {
      await Promise.all([
        this.executeStocksAndIndicesRefresh(),
        this.executeMfRefresh(),
      ]);
    } else {
      await this.executeMockRefresh();
    }
  }

  private async executeStocksAndIndicesRefresh() {
    try {
      const instruments = await this.prisma.instrument.findMany({
        where: {
          isActive: true,
          provider: { in: ['YAHOO', 'DERIVED'] },
        },
      });

      if (instruments.length === 0) return;

      const symbols: string[] = Array.from(
        new Set(instruments.map((i) => i.providerSymbol)),
      );
      const quotes = await this.yahooProvider.getQuotes(symbols);
      if (!Array.isArray(quotes)) return;

      const quoteMap = new Map<string, QuoteResult>();
      for (const q of quotes) {
        quoteMap.set(q.symbol, q);
        this.cache.set(q.symbol, q);
      }

      for (const inst of instruments) {
        const quote = quoteMap.get(inst.providerSymbol);
        if (quote && Number.isFinite(quote.price) && quote.price > 0) {
          const price = quote.price;
          const prevClose = quote.prevClose > 0 ? quote.prevClose : inst.prevClose || price;
          const dayChangePct =
            prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0;

          await this.prisma.instrument.update({
            where: { instrumentId: inst.instrumentId },
            data: {
              price,
              prevClose,
              dayChangePct: Math.round(dayChangePct * 100) / 100,
              lastUpdated: quote.asOf || new Date(),
            },
          });
        }
      }
      this.logger.log(`Updated ${quotes.length} stock/metal quotes from Yahoo Finance.`);
      await matchOpenOrders(this.prisma).catch((e) =>
        this.logger.error(`matchOpenOrders after stock refresh error: ${e.message}`),
      );
    } catch (err: any) {
      this.logger.error(`executeStocksAndIndicesRefresh error: ${err.message}`, err.stack);
    }
  }

  private async executeMfRefresh() {
    try {
      const instruments = await this.prisma.instrument.findMany({
        where: {
          isActive: true,
          provider: 'AMFI',
        },
      });

      if (instruments.length === 0) return;

      const schemeCodes: string[] = Array.from(
        new Set(instruments.map((i) => i.providerSymbol)),
      );
      const quotes = await this.amfiProvider.getQuotes(schemeCodes);
      if (!Array.isArray(quotes)) return;

      const quoteMap = new Map<string, QuoteResult>();
      for (const q of quotes) {
        quoteMap.set(q.symbol, q);
        this.cache.set(q.symbol, q);
      }

      for (const inst of instruments) {
        const quote = quoteMap.get(inst.providerSymbol);
        if (quote && Number.isFinite(quote.price) && quote.price > 0) {
          const price = quote.price;
          const prevClose = quote.prevClose > 0 ? quote.prevClose : inst.prevClose || price;
          const dayChangePct =
            prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0;

          await this.prisma.instrument.update({
            where: { instrumentId: inst.instrumentId },
            data: {
              price,
              prevClose,
              dayChangePct: Math.round(dayChangePct * 100) / 100,
              lastUpdated: quote.asOf || new Date(),
            },
          });
        }
      }
      this.logger.log(`Updated ${quotes.length} MF NAVs from AMFI.`);
      await matchOpenOrders(this.prisma).catch((e) =>
        this.logger.error(`matchOpenOrders after MF refresh error: ${e.message}`),
      );
    } catch (err: any) {
      this.logger.error(`executeMfRefresh error: ${err.message}`, err.stack);
    }
  }

  private async executeMockRefresh() {
    try {
      const instruments = await this.prisma.instrument.findMany({
        where: { isActive: true },
      });

      const now = new Date();
      for (const inst of instruments) {
        const basePrice = inst.price;
        const { price, dayChangePct } = applyRandomWalk(
          inst.price,
          basePrice,
          inst.prevClose,
          inst.assetClass,
        );

        await this.prisma.instrument.update({
          where: { instrumentId: inst.instrumentId },
          data: {
            price,
            dayChangePct,
            lastUpdated: now,
          },
        });

        const quote: QuoteResult = {
          symbol: inst.providerSymbol,
          price,
          prevClose: inst.prevClose,
          asOf: now,
        };
        this.cache.set(inst.providerSymbol, quote);
        this.cache.set(inst.instrumentId, quote);
      }
      await matchOpenOrders(this.prisma).catch((e) =>
        this.logger.error(`matchOpenOrders after mock refresh error: ${e.message}`),
      );
    } catch (err: any) {
      this.logger.error(`executeMockRefresh error: ${err.message}`, err.stack);
    }
  }
}
