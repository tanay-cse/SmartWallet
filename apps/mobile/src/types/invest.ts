export type AssetClass = 'stock' | 'mf' | 'gold';

export type FundType = 'equity' | 'index' | 'debt';

export type RiskLevel = 'Low' | 'Low to Moderate' | 'Moderate' | 'High' | 'Very High';

export type ChartRange = '1D' | '1W' | '1M' | '3M' | '1Y' | 'ALL';

export type InstrumentStat = {
  label: string;
  value: string;
};

export type Instrument = {
  id: string;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  /** Sector for stocks, fund category for MFs, purity for metals */
  category: string;
  exchange?: string;
  /** Last traded price / NAV / price per gram */
  price: number;
  dayChangePct: number;
  logoText: string;
  logoColor: string;
  /** Deterministic seed used to generate chart history */
  seed: number;
  unit: 'share' | 'unit' | 'gram';
  about: string;
  stats: InstrumentStat[];
  // Mutual fund specific
  fundType?: FundType;
  returns1y?: number;
  returns3y?: number;
  returns5y?: number;
  risk?: RiskLevel;
  minInvest?: number;
  expenseRatio?: number;
  rating?: number;
};

export type Holding = {
  instrumentId: string;
  quantity: number;
  avgPrice: number;
};

export type CashFlow = {
  /** epoch ms */
  date: number;
  /** negative = money invested, positive = money received */
  amount: number;
};

export type OrderSide = 'BUY' | 'SELL';
export type OrderKind = 'MARKET' | 'LIMIT' | 'LUMPSUM' | 'SIP';
export type OrderStatus = 'EXECUTED' | 'OPEN';

export type InvestOrder = {
  id: string;
  instrumentId: string;
  side: OrderSide;
  kind: OrderKind;
  quantity: number;
  price: number;
  amount: number;
  time: number;
  status: OrderStatus;
  gstAmount?: number;
};

export type OrderRequest = {
  instrumentId: string;
  side: OrderSide;
  kind: OrderKind;
  /** shares for stocks */
  quantity?: number;
  /** rupee amount for funds / metals */
  amount?: number;
  limitPrice?: number;
  sipDay?: number;
};

export type Sip = {
  id: string;
  instrumentId: string;
  amount: number;
  dayOfMonth: number;
  installmentsPaid: number;
  status: 'ACTIVE' | 'PAUSED';
};

export type MarketIndex = {
  id: string;
  name: string;
  value: number;
  changePct: number;
  seed: number;
};

export type AllocationBucket = 'equity' | 'debt' | 'commodities';
