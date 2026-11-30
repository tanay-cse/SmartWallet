export interface QuoteResult {
  symbol: string;
  price: number;
  prevClose: number;
  asOf: Date;
}

export interface MarketDataProvider {
  getQuotes(symbols: string[]): Promise<QuoteResult[]>;
}
