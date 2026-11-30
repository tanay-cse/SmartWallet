import { Injectable, Logger } from '@nestjs/common';
import { MarketDataProvider, QuoteResult } from '../market-data.interface';

export function parseAmfiNavText(
  text: string,
  targetSymbols?: string[],
): Map<string, { nav: number; dateStr: string }> {
  const map = new Map<string, { nav: number; dateStr: string }>();
  if (!text) return map;

  const symbolSet = targetSymbols && targetSymbols.length > 0 ? new Set(targetSymbols) : null;
  const lines = text.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('Scheme Code')) continue;

    const parts = line.split(';');
    if (parts.length >= 6) {
      const schemeCode = parts[0].trim();
      if (symbolSet && !symbolSet.has(schemeCode)) continue;

      let navStr = '';
      let dateStr = '';

      if (parts.length >= 8) {
        // Standard modern AMFI format (8 columns)
        navStr = parts[6].trim();
        dateStr = parts[7].trim();
      } else {
        // 6-column format
        navStr = parts[4].trim();
        dateStr = parts[5].trim();
      }

      const nav = parseFloat(navStr);
      if (Number.isFinite(nav) && nav > 0) {
        map.set(schemeCode, { nav, dateStr });
      }
    }
  }

  return map;
}

@Injectable()
export class AmfiProvider implements MarketDataProvider {
  private readonly logger = new Logger(AmfiProvider.name);
  private readonly amfiUrl = 'https://www.amfiindia.com/spages/NAVAll.txt';
  private readonly mfApiBaseUrl = 'https://api.mfapi.in/mf';

  async getQuotes(symbols: string[]): Promise<QuoteResult[]> {
    if (!symbols || symbols.length === 0) {
      return [];
    }

    const results: QuoteResult[] = [];
    const remainingSymbols = new Set(symbols);

    // 1. Try AMFI NAVAll.txt primary source
    try {
      const response = await fetch(this.amfiUrl, { signal: AbortSignal.timeout(8000) });
      if (response.ok) {
        const text = await response.text();
        const parsedMap = parseAmfiNavText(text, symbols);

        for (const symbol of symbols) {
          const item = parsedMap.get(symbol);
          if (item) {
            results.push({
              symbol,
              price: item.nav,
              prevClose: item.nav, // Daily NAV: prevClose equals NAV or updated via mfapi
              asOf: new Date(),
            });
            remainingSymbols.delete(symbol);
          }
        }
      }
    } catch (err: any) {
      this.logger.warn(`AMFI NAVAll.txt download failed: ${err.message}. Falling back to mfapi.in`);
    }

    // 2. Fallback to mfapi.in for any missing/remaining schemes
    if (remainingSymbols.size > 0) {
      for (const symbol of Array.from(remainingSymbols)) {
        try {
          const quote = await this.fetchFromMfApi(symbol);
          if (quote) {
            results.push(quote);
          }
        } catch (err: any) {
          this.logger.warn(`mfapi.in fallback failed for scheme ${symbol}: ${err.message}`);
        }
      }
    }

    return results;
  }

  async fetchFromMfApi(schemeCode: string): Promise<QuoteResult | null> {
    const res = await fetch(`${this.mfApiBaseUrl}/${schemeCode}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;

    const json = await res.json();
    if (!json || !Array.isArray(json.data) || json.data.length === 0) return null;

    const latest = json.data[0];
    const price = parseFloat(latest.nav);
    if (!Number.isFinite(price) || price <= 0) return null;

    let prevClose = price;
    if (json.data.length > 1) {
      const prevNav = parseFloat(json.data[1].nav);
      if (Number.isFinite(prevNav) && prevNav > 0) {
        prevClose = prevNav;
      }
    }

    return {
      symbol: schemeCode,
      price,
      prevClose,
      asOf: new Date(),
    };
  }
}
