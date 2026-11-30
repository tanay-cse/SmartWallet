export type ChartRange = '1D' | '1W' | '1M' | '3M' | '1Y' | 'ALL';

export interface ChartPoint {
  t: number; // Unix timestamp in ms
  v: number; // Asset price / value
}

export interface InstrumentResponse {
  instrumentId: string;
  symbol: string;
  name: string;
  assetClass: string;
  category: string;
  bucket: string;
  price: number;
  prevClose: number;
  dayChangePct: number;
  unit: string;
  about: string | null;
  expenseRatio: number | null;
  riskLevel: string | null;
  minInvest: number | null;
  provider: string;
  providerSymbol: string;
  lastUpdated: Date | null;
  stale: boolean;
  isActive: boolean;
}

export interface IndexResponse {
  id: string;
  name: string;
  symbol: string;
  level: number;
  pointChange: number;
  changePct: number;
  sparkline: number[];
}
