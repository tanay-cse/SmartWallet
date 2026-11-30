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

export interface CreateOrderDto {
  instrumentId: string;
  side: 'BUY' | 'SELL';
  kind: 'LUMPSUM' | 'MARKET' | 'LIMIT';
  quantity?: number;
  amount?: number;
  limitPrice?: number;
  cardId?: string;
}

export interface TradeOrderResponse {
  orderId: string;
  userId: string;
  instrumentId: string;
  instrumentName?: string;
  symbol?: string;
  side: string;
  kind: string;
  quantity: number;
  price: number;
  limitPrice: number | null;
  amount: number;
  status: string;
  createdAt: Date;
  gstAmount?: number;
  simulated: true;
}

export interface OrderFilterDto {
  limit?: number;
  status?: string;
}

export interface PortfolioHoldingResponse {
  holdingId: string;
  instrumentId: string;
  symbol: string;
  name: string;
  assetClass: string;
  category: string;
  bucket: string;
  quantity: number;
  avgPrice: number;
  price: number;
  currentValue: number;
  invested: number;
  pnl: number;
  pnlPct: number;
  dayChange: number;
  instrument: InstrumentResponse;
}

export interface BucketAllocation {
  value: number;
  pct: number;
}

export interface PortfolioSummaryResponse {
  currentValue: number;
  invested: number;
  pnl: number;
  pnlPct: number;
  dayChange: number;
  xirr: number | null;
  allocation: {
    EQUITY: BucketAllocation;
    DEBT: BucketAllocation;
    COMMODITY: BucketAllocation;
  };
  asOf: Date | null;
  stale: boolean;
}

export interface CreateSipDto {
  instrumentId: string;
  amount: number;
  dayOfMonth: number;
  cardId?: string;
}

export interface UpdateSipStatusDto {
  status: 'ACTIVE' | 'PAUSED' | 'CANCELLED';
}

export interface SipResponse {
  sipId: string;
  userId: string;
  instrumentId: string;
  instrumentName?: string;
  symbol?: string;
  amount: number;
  dayOfMonth: number;
  installmentsPaid: number;
  lastExecutedAt: Date | null;
  status: string;
  createdAt: Date;
}
