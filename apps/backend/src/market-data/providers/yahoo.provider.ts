import { Injectable, Logger } from '@nestjs/common';
import YahooFinance from 'yahoo-finance2';
import { MarketDataProvider, QuoteResult } from '../market-data.interface';
import { calculateDerivedMetalPrice } from '../market-data.helpers';

@Injectable()
export class YahooProvider implements MarketDataProvider {
  private readonly logger = new Logger(YahooProvider.name);
  private yf: any;

  constructor() {
    this.yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
  }

  setYf(customYf: any) {
    this.yf = customYf;
  }

  async getQuotes(symbols: string[]): Promise<QuoteResult[]> {
    if (!symbols || symbols.length === 0) {
      return [];
    }

    const hasGold = symbols.includes('GOLD_INR_GRAM');
    const hasSilver = symbols.includes('SILVER_INR_GRAM');

    // Symbols directly queryable on Yahoo Finance
    const directSymbols = symbols.filter(
      (s) => s !== 'GOLD_INR_GRAM' && s !== 'SILVER_INR_GRAM',
    );

    if (hasGold || hasSilver) {
      if (!directSymbols.includes('USDINR=X')) {
        directSymbols.push('USDINR=X');
      }
      if (hasGold && !directSymbols.includes('GC=F')) {
        directSymbols.push('GC=F');
      }
      if (hasSilver && !directSymbols.includes('SI=F')) {
        directSymbols.push('SI=F');
      }
    }

    let rawQuotes: any[] = [];
    try {
      if (directSymbols.length > 0) {
        const res = await this.yf.quote(directSymbols);
        rawQuotes = Array.isArray(res) ? res : [res];
      }
    } catch (err: any) {
      this.logger.warn(`Yahoo Finance batch quote failed: ${err.message}`);
      return [];
    }

    const quotesMap = new Map<string, any>();
    for (const q of rawQuotes) {
      if (q && q.symbol) {
        quotesMap.set(q.symbol, q);
      }
    }

    const results: QuoteResult[] = [];
    const asOf = new Date();

    // Map regular stock and index quotes
    for (const symbol of symbols) {
      if (symbol === 'GOLD_INR_GRAM' || symbol === 'SILVER_INR_GRAM') {
        continue;
      }
      const q = quotesMap.get(symbol);
      if (q && Number.isFinite(q.regularMarketPrice) && q.regularMarketPrice > 0) {
        const price = Math.round(q.regularMarketPrice * 100) / 100;
        const prevClose =
          Number.isFinite(q.regularMarketPreviousClose) && q.regularMarketPreviousClose > 0
            ? Math.round(q.regularMarketPreviousClose * 100) / 100
            : price;

        results.push({
          symbol,
          price,
          prevClose,
          asOf,
        });
      }
    }

    // Map derived metals if requested
    const usdInr = quotesMap.get('USDINR=X');
    if (usdInr && Number.isFinite(usdInr.regularMarketPrice) && usdInr.regularMarketPrice > 0) {
      const inrRate = usdInr.regularMarketPrice;
      const prevInrRate = usdInr.regularMarketPreviousClose || inrRate;

      if (hasGold) {
        const gQuote = quotesMap.get('GC=F');
        if (gQuote && Number.isFinite(gQuote.regularMarketPrice) && gQuote.regularMarketPrice > 0) {
          const goldPrice = calculateDerivedMetalPrice(gQuote.regularMarketPrice, inrRate);
          const goldPrevClose = calculateDerivedMetalPrice(
            gQuote.regularMarketPreviousClose || gQuote.regularMarketPrice,
            prevInrRate,
          );
          if (goldPrice > 0) {
            results.push({
              symbol: 'GOLD_INR_GRAM',
              price: goldPrice,
              prevClose: goldPrevClose || goldPrice,
              asOf,
            });
          }
        }
      }

      if (hasSilver) {
        const sQuote = quotesMap.get('SI=F');
        if (sQuote && Number.isFinite(sQuote.regularMarketPrice) && sQuote.regularMarketPrice > 0) {
          const silverPrice = calculateDerivedMetalPrice(sQuote.regularMarketPrice, inrRate);
          const silverPrevClose = calculateDerivedMetalPrice(
            sQuote.regularMarketPreviousClose || sQuote.regularMarketPrice,
            prevInrRate,
          );
          if (silverPrice > 0) {
            results.push({
              symbol: 'SILVER_INR_GRAM',
              price: silverPrice,
              prevClose: silverPrevClose || silverPrice,
              asOf,
            });
          }
        }
      }
    }

    return results;
  }
}
