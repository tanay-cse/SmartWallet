import { CashFlow, Holding, Instrument, InvestOrder, MarketIndex, Sip } from '../types/invest';
import { DAY } from '../utils/invest';

// ==========================================
// INSTRUMENT UNIVERSE (sandbox market data)
// ==========================================

export const INSTRUMENTS: Instrument[] = [
  // ---------- Stocks (NSE) ----------
  {
    id: 'RELIANCE',
    symbol: 'RELIANCE',
    name: 'Reliance Industries',
    assetClass: 'stock',
    category: 'Energy & Retail',
    exchange: 'NSE',
    price: 1486.4,
    dayChangePct: 1.24,
    logoText: 'RIL',
    logoColor: '#1E3A8A',
    seed: 11,
    unit: 'share',
    about:
      "India's largest private-sector conglomerate with businesses spanning oil-to-chemicals, Jio digital services and Reliance Retail.",
    stats: [
      { label: 'Market cap', value: '₹20.11L Cr' },
      { label: 'P/E ratio', value: '24.6' },
      { label: '52W high', value: '₹1,608.80' },
      { label: '52W low', value: '₹1,156.00' },
      { label: 'Div. yield', value: '0.34%' },
      { label: 'Volume', value: '1.08 Cr' },
    ],
  },
  {
    id: 'HDFCBANK',
    symbol: 'HDFCBANK',
    name: 'HDFC Bank',
    assetClass: 'stock',
    category: 'Private Bank',
    exchange: 'NSE',
    price: 1742.1,
    dayChangePct: 0.85,
    logoText: 'HDFC',
    logoColor: '#0B4A8B',
    seed: 23,
    unit: 'share',
    about:
      "India's largest private-sector bank by assets, offering retail, wholesale and treasury banking services.",
    stats: [
      { label: 'Market cap', value: '₹13.32L Cr' },
      { label: 'P/E ratio', value: '19.8' },
      { label: '52W high', value: '₹1,794.00' },
      { label: '52W low', value: '₹1,488.25' },
      { label: 'Div. yield', value: '1.12%' },
      { label: 'Volume', value: '1.42 Cr' },
    ],
  },
  {
    id: 'INFY',
    symbol: 'INFY',
    name: 'Infosys',
    assetClass: 'stock',
    category: 'IT Services',
    exchange: 'NSE',
    price: 1568.3,
    dayChangePct: 1.92,
    logoText: 'INFY',
    logoColor: '#0369A1',
    seed: 37,
    unit: 'share',
    about:
      'Global leader in next-generation digital services and consulting, helping enterprises across 56 countries navigate digital transformation.',
    stats: [
      { label: 'Market cap', value: '₹6.51L Cr' },
      { label: 'P/E ratio', value: '23.1' },
      { label: '52W high', value: '₹2,006.45' },
      { label: '52W low', value: '₹1,307.00' },
      { label: 'Div. yield', value: '2.71%' },
      { label: 'Volume', value: '68.4 L' },
    ],
  },
  {
    id: 'BHARTIARTL',
    symbol: 'BHARTIARTL',
    name: 'Bharti Airtel',
    assetClass: 'stock',
    category: 'Telecom',
    exchange: 'NSE',
    price: 1965.2,
    dayChangePct: 2.11,
    logoText: 'AIRTL',
    logoColor: '#9F1239',
    seed: 41,
    unit: 'share',
    about:
      'Leading global telecommunications company with operations in 15 countries across South Asia and Africa.',
    stats: [
      { label: 'Market cap', value: '₹11.79L Cr' },
      { label: 'P/E ratio', value: '38.2' },
      { label: '52W high', value: '₹2,045.80' },
      { label: '52W low', value: '₹1,511.00' },
      { label: 'Div. yield', value: '0.41%' },
      { label: 'Volume', value: '54.9 L' },
    ],
  },
  {
    id: 'ITC',
    symbol: 'ITC',
    name: 'ITC Ltd',
    assetClass: 'stock',
    category: 'FMCG',
    exchange: 'NSE',
    price: 428.55,
    dayChangePct: -0.34,
    logoText: 'ITC',
    logoColor: '#334155',
    seed: 53,
    unit: 'share',
    about:
      'Diversified conglomerate with presence in FMCG, hotels, paperboards & packaging, agri-business and information technology.',
    stats: [
      { label: 'Market cap', value: '₹5.36L Cr' },
      { label: 'P/E ratio', value: '26.4' },
      { label: '52W high', value: '₹499.70' },
      { label: '52W low', value: '₹390.15' },
      { label: 'Div. yield', value: '3.36%' },
      { label: 'Volume', value: '1.21 Cr' },
    ],
  },
  {
    id: 'ETERNAL',
    symbol: 'ETERNAL',
    name: 'Eternal Ltd',
    assetClass: 'stock',
    category: 'Consumer Tech',
    exchange: 'NSE',
    price: 318.4,
    dayChangePct: 3.42,
    logoText: 'ETRN',
    logoColor: '#BE123C',
    seed: 67,
    unit: 'share',
    about:
      'Parent company of Zomato, Blinkit, District and Hyperpure — building food delivery, quick commerce and going-out experiences.',
    stats: [
      { label: 'Market cap', value: '₹3.07L Cr' },
      { label: 'P/E ratio', value: '412.5' },
      { label: '52W high', value: '₹342.20' },
      { label: '52W low', value: '₹194.80' },
      { label: 'Div. yield', value: '—' },
      { label: 'Volume', value: '4.86 Cr' },
    ],
  },
  {
    id: 'TCS',
    symbol: 'TCS',
    name: 'Tata Consultancy Services',
    assetClass: 'stock',
    category: 'IT Services',
    exchange: 'NSE',
    price: 3412.75,
    dayChangePct: -0.62,
    logoText: 'TCS',
    logoColor: '#0F172A',
    seed: 71,
    unit: 'share',
    about:
      "IT services, consulting and business solutions organisation and part of the Tata group, India's largest multinational business group.",
    stats: [
      { label: 'Market cap', value: '₹12.35L Cr' },
      { label: 'P/E ratio', value: '25.9' },
      { label: '52W high', value: '₹4,494.90' },
      { label: '52W low', value: '₹2,991.60' },
      { label: 'Div. yield', value: '1.76%' },
      { label: 'Volume', value: '24.1 L' },
    ],
  },
  {
    id: 'ICICIBANK',
    symbol: 'ICICIBANK',
    name: 'ICICI Bank',
    assetClass: 'stock',
    category: 'Private Bank',
    exchange: 'NSE',
    price: 1388.6,
    dayChangePct: 0.46,
    logoText: 'ICICI',
    logoColor: '#B45309',
    seed: 83,
    unit: 'share',
    about:
      'Leading private-sector bank offering a wide range of banking products and financial services to corporate and retail customers.',
    stats: [
      { label: 'Market cap', value: '₹9.91L Cr' },
      { label: 'P/E ratio', value: '18.7' },
      { label: '52W high', value: '₹1,500.00' },
      { label: '52W low', value: '₹1,186.00' },
      { label: 'Div. yield', value: '0.79%' },
      { label: 'Volume', value: '1.12 Cr' },
    ],
  },
  {
    id: 'LT',
    symbol: 'LT',
    name: 'Larsen & Toubro',
    assetClass: 'stock',
    category: 'Infrastructure',
    exchange: 'NSE',
    price: 3890.25,
    dayChangePct: -1.05,
    logoText: 'L&T',
    logoColor: '#0E7490',
    seed: 97,
    unit: 'share',
    about:
      'Indian multinational engaged in EPC projects, hi-tech manufacturing and services across infrastructure, energy and defence.',
    stats: [
      { label: 'Market cap', value: '₹5.35L Cr' },
      { label: 'P/E ratio', value: '34.8' },
      { label: '52W high', value: '₹4,021.00' },
      { label: '52W low', value: '₹2,965.30' },
      { label: 'Div. yield', value: '0.88%' },
      { label: 'Volume', value: '19.6 L' },
    ],
  },
  {
    id: 'SUNPHARMA',
    symbol: 'SUNPHARMA',
    name: 'Sun Pharmaceutical',
    assetClass: 'stock',
    category: 'Pharma',
    exchange: 'NSE',
    price: 1812.4,
    dayChangePct: 0.62,
    logoText: 'SUN',
    logoColor: '#C2410C',
    seed: 101,
    unit: 'share',
    about:
      "World's fourth-largest specialty generic pharmaceutical company and India's top pharma company by revenue.",
    stats: [
      { label: 'Market cap', value: '₹4.35L Cr' },
      { label: 'P/E ratio', value: '36.1' },
      { label: '52W high', value: '₹1,960.35' },
      { label: '52W low', value: '₹1,548.00' },
      { label: 'Div. yield', value: '0.88%' },
      { label: 'Volume', value: '21.3 L' },
    ],
  },
  {
    id: 'TATASTEEL',
    symbol: 'TATASTEEL',
    name: 'Tata Steel',
    assetClass: 'stock',
    category: 'Metals',
    exchange: 'NSE',
    price: 168.35,
    dayChangePct: -1.48,
    logoText: 'TSTL',
    logoColor: '#475569',
    seed: 113,
    unit: 'share',
    about:
      "One of the world's most geographically diversified steel producers with operations in 26 countries.",
    stats: [
      { label: 'Market cap', value: '₹2.10L Cr' },
      { label: 'P/E ratio', value: '48.3' },
      { label: '52W high', value: '₹184.60' },
      { label: '52W low', value: '₹122.60' },
      { label: 'Div. yield', value: '2.14%' },
      { label: 'Volume', value: '3.12 Cr' },
    ],
  },

  // ---------- Mutual funds (Direct, Growth) ----------
  {
    id: 'PPFAS_FLEXI',
    symbol: 'PPFCF',
    name: 'Parag Parikh Flexi Cap Fund',
    assetClass: 'mf',
    category: 'Equity · Flexi Cap',
    price: 92.84,
    dayChangePct: 0.42,
    logoText: 'PP',
    logoColor: '#0F766E',
    seed: 131,
    unit: 'unit',
    fundType: 'equity',
    returns1y: 17.9,
    returns3y: 22.4,
    returns5y: 24.1,
    risk: 'Very High',
    minInvest: 1000,
    expenseRatio: 0.63,
    rating: 5,
    about:
      'Value-oriented flexi cap fund investing across Indian large, mid and small caps with up to 35% in global equities.',
    stats: [
      { label: 'Fund size', value: '₹1,18,284 Cr' },
      { label: 'Expense ratio', value: '0.63%' },
      { label: 'Exit load', value: '2% < 365 days' },
      { label: 'Min SIP', value: '₹1,000' },
      { label: 'Benchmark', value: 'NIFTY 500 TRI' },
      { label: 'Fund age', value: '13 yrs' },
    ],
  },
  {
    id: 'NIPPON_SMALL',
    symbol: 'NISCF',
    name: 'Nippon India Small Cap Fund',
    assetClass: 'mf',
    category: 'Equity · Small Cap',
    price: 178.32,
    dayChangePct: 0.91,
    logoText: 'NIP',
    logoColor: '#B45309',
    seed: 149,
    unit: 'unit',
    fundType: 'equity',
    returns1y: 12.6,
    returns3y: 27.8,
    returns5y: 33.2,
    risk: 'Very High',
    minInvest: 100,
    expenseRatio: 0.68,
    rating: 4,
    about:
      'Aggressive small cap fund that seeks long-term capital appreciation from a diversified portfolio of emerging companies.',
    stats: [
      { label: 'Fund size', value: '₹66,602 Cr' },
      { label: 'Expense ratio', value: '0.68%' },
      { label: 'Exit load', value: '1% < 365 days' },
      { label: 'Min SIP', value: '₹100' },
      { label: 'Benchmark', value: 'NIFTY Smallcap 250' },
      { label: 'Fund age', value: '15 yrs' },
    ],
  },
  {
    id: 'UTI_NIFTY50',
    symbol: 'UTIN50',
    name: 'UTI Nifty 50 Index Fund',
    assetClass: 'mf',
    category: 'Index · Large Cap',
    price: 168.47,
    dayChangePct: 0.58,
    logoText: 'UTI',
    logoColor: '#1E3A8A',
    seed: 157,
    unit: 'unit',
    fundType: 'index',
    returns1y: 11.2,
    returns3y: 14.2,
    returns5y: 16.8,
    risk: 'Very High',
    minInvest: 500,
    expenseRatio: 0.18,
    rating: 4,
    about:
      "Low-cost passive fund that mirrors the NIFTY 50 — India's 50 largest companies — with minimal tracking error.",
    stats: [
      { label: 'Fund size', value: '₹23,914 Cr' },
      { label: 'Expense ratio', value: '0.18%' },
      { label: 'Exit load', value: 'Nil' },
      { label: 'Min SIP', value: '₹500' },
      { label: 'Tracking error', value: '0.03%' },
      { label: 'Fund age', value: '12 yrs' },
    ],
  },
  {
    id: 'HDFC_FLEXI',
    symbol: 'HDFCFX',
    name: 'HDFC Flexi Cap Fund',
    assetClass: 'mf',
    category: 'Equity · Flexi Cap',
    price: 2086.15,
    dayChangePct: 0.37,
    logoText: 'HDFC',
    logoColor: '#0B4A8B',
    seed: 163,
    unit: 'unit',
    fundType: 'equity',
    returns1y: 16.4,
    returns3y: 21.6,
    returns5y: 26.9,
    risk: 'Very High',
    minInvest: 100,
    expenseRatio: 0.79,
    rating: 5,
    about:
      'One of the oldest flexi cap funds in India, dynamically allocating across market caps based on valuations.',
    stats: [
      { label: 'Fund size', value: '₹81,936 Cr' },
      { label: 'Expense ratio', value: '0.79%' },
      { label: 'Exit load', value: '1% < 365 days' },
      { label: 'Min SIP', value: '₹100' },
      { label: 'Benchmark', value: 'NIFTY 500 TRI' },
      { label: 'Fund age', value: '30 yrs' },
    ],
  },
  {
    id: 'SBI_CONTRA',
    symbol: 'SBICON',
    name: 'SBI Contra Fund',
    assetClass: 'mf',
    category: 'Equity · Contra',
    price: 412.9,
    dayChangePct: 0.48,
    logoText: 'SBI',
    logoColor: '#0284C7',
    seed: 173,
    unit: 'unit',
    fundType: 'equity',
    returns1y: 10.8,
    returns3y: 24.3,
    returns5y: 30.5,
    risk: 'Very High',
    minInvest: 500,
    expenseRatio: 0.66,
    rating: 4,
    about:
      'Follows a contrarian strategy — buying fundamentally strong businesses that are temporarily out of favour.',
    stats: [
      { label: 'Fund size', value: '₹47,105 Cr' },
      { label: 'Expense ratio', value: '0.66%' },
      { label: 'Exit load', value: '1% < 365 days' },
      { label: 'Min SIP', value: '₹500' },
      { label: 'Benchmark', value: 'BSE 500 TRI' },
      { label: 'Fund age', value: '12 yrs' },
    ],
  },
  {
    id: 'ICICI_LIQUID',
    symbol: 'ICILIQ',
    name: 'ICICI Prudential Liquid Fund',
    assetClass: 'mf',
    category: 'Debt · Liquid',
    price: 392.11,
    dayChangePct: 0.02,
    logoText: 'ICICI',
    logoColor: '#C2410C',
    seed: 181,
    unit: 'unit',
    fundType: 'debt',
    returns1y: 7.2,
    returns3y: 7.1,
    returns5y: 5.9,
    risk: 'Low to Moderate',
    minInvest: 500,
    expenseRatio: 0.2,
    rating: 4,
    about:
      'Parks money in high-quality short-term debt (≤91 days). Ideal for emergency funds and parking monthly surplus.',
    stats: [
      { label: 'Fund size', value: '₹52,436 Cr' },
      { label: 'Expense ratio', value: '0.20%' },
      { label: 'Exit load', value: 'Nil after 7 days' },
      { label: 'Min SIP', value: '₹500' },
      { label: 'Avg maturity', value: '48 days' },
      { label: 'Yield to maturity', value: '6.92%' },
    ],
  },

  // ---------- Digital metals ----------
  {
    id: 'GOLD24',
    symbol: 'GOLD',
    name: 'Digital Gold 24K',
    assetClass: 'gold',
    category: '99.9% pure · Insured vault',
    price: 13250.0,
    dayChangePct: 0.28,
    logoText: 'Au',
    logoColor: '#B45309',
    seed: 191,
    unit: 'gram',
    minInvest: 10,
    about:
      '24K 99.9% pure gold stored in insured, independently audited vaults. Buy from ₹10 and convert to coins or sell anytime.',
    stats: [
      { label: 'Buy rate', value: '₹13,250/g' },
      { label: 'Sell rate', value: '₹12,918/g' },
      { label: 'Purity', value: '24K · 99.9%' },
      { label: 'GST', value: '3% on buy' },
      { label: 'Custodian', value: 'Insured vault' },
      { label: 'Min. buy', value: '₹10' },
    ],
  },
  {
    id: 'SILVER',
    symbol: 'SILVER',
    name: 'Digital Silver',
    assetClass: 'gold',
    category: '99.9% pure · Insured vault',
    price: 182.4,
    dayChangePct: -0.42,
    logoText: 'Ag',
    logoColor: '#64748B',
    seed: 199,
    unit: 'gram',
    minInvest: 10,
    about:
      '99.9% pure silver held in insured vaults on your behalf. Accumulate gram by gram with daily or one-time purchases.',
    stats: [
      { label: 'Buy rate', value: '₹182.40/g' },
      { label: 'Sell rate', value: '₹176.90/g' },
      { label: 'Purity', value: '99.9% fine' },
      { label: 'GST', value: '3% on buy' },
      { label: 'Custodian', value: 'Insured vault' },
      { label: 'Min. buy', value: '₹10' },
    ],
  },
];

export const INSTRUMENT_MAP: Record<string, Instrument> = INSTRUMENTS.reduce(
  (acc, inst) => {
    acc[inst.id] = inst;
    return acc;
  },
  {} as Record<string, Instrument>
);

// ==========================================
// MARKET INDICES
// ==========================================

export const MARKET_INDICES: MarketIndex[] = [
  { id: 'nifty50', name: 'NIFTY 50', value: 26184.35, changePct: 0.72, seed: 211 },
  { id: 'sensex', name: 'SENSEX', value: 85612.4, changePct: 0.68, seed: 223 },
  { id: 'banknifty', name: 'BANK NIFTY', value: 59420.15, changePct: 0.41, seed: 227 },
  { id: 'niftyit', name: 'NIFTY IT', value: 37880.6, changePct: -0.35, seed: 229 },
  { id: 'midcap', name: 'NIFTY MIDCAP', value: 61245.8, changePct: 1.06, seed: 233 },
];

// ==========================================
// USER PORTFOLIO (seed state)
// ==========================================

type SeedHolding = Holding & {
  /** months since first investment */
  sinceMonths: number;
  /** spread the investment monthly (SIP-funded) instead of a single lump sum */
  monthly?: boolean;
};

const SEED_HOLDINGS: SeedHolding[] = [
  { instrumentId: 'RELIANCE', quantity: 24, avgPrice: 1312.5, sinceMonths: 14 },
  { instrumentId: 'HDFCBANK', quantity: 30, avgPrice: 1598.0, sinceMonths: 20 },
  { instrumentId: 'INFY', quantity: 18, avgPrice: 1622.4, sinceMonths: 8 },
  { instrumentId: 'BHARTIARTL', quantity: 12, avgPrice: 1540.0, sinceMonths: 16 },
  { instrumentId: 'ITC', quantity: 80, avgPrice: 452.1, sinceMonths: 10 },
  { instrumentId: 'ETERNAL', quantity: 150, avgPrice: 246.8, sinceMonths: 6 },
  { instrumentId: 'PPFAS_FLEXI', quantity: 812.45, avgPrice: 74.1, sinceMonths: 18, monthly: true },
  { instrumentId: 'NIPPON_SMALL', quantity: 310.2, avgPrice: 142.5, sinceMonths: 9, monthly: true },
  { instrumentId: 'UTI_NIFTY50', quantity: 420.8, avgPrice: 151.2, sinceMonths: 24, monthly: true },
  { instrumentId: 'GOLD24', quantity: 6.25, avgPrice: 10980, sinceMonths: 15 },
  { instrumentId: 'SILVER', quantity: 120, avgPrice: 141, sinceMonths: 11 },
];

export const INITIAL_HOLDINGS: Holding[] = SEED_HOLDINGS.map(({ instrumentId, quantity, avgPrice }) => ({
  instrumentId,
  quantity,
  avgPrice,
}));

export function buildInitialCashflows(now = Date.now()): CashFlow[] {
  const flows: CashFlow[] = [];
  const MONTH = 30.4 * DAY;
  SEED_HOLDINGS.forEach((h) => {
    const invested = h.quantity * h.avgPrice;
    if (h.monthly) {
      const per = invested / h.sinceMonths;
      for (let m = h.sinceMonths; m >= 1; m--) {
        flows.push({ date: now - m * MONTH, amount: -per });
      }
    } else {
      flows.push({ date: now - h.sinceMonths * MONTH, amount: -invested });
    }
  });
  return flows;
}

export const INITIAL_SIPS: Sip[] = [
  { id: 'sip-1', instrumentId: 'PPFAS_FLEXI', amount: 5000, dayOfMonth: 5, installmentsPaid: 18, status: 'ACTIVE' },
  { id: 'sip-2', instrumentId: 'UTI_NIFTY50', amount: 3000, dayOfMonth: 10, installmentsPaid: 24, status: 'ACTIVE' },
  { id: 'sip-3', instrumentId: 'NIPPON_SMALL', amount: 2000, dayOfMonth: 15, installmentsPaid: 9, status: 'ACTIVE' },
];

export function buildInitialOrders(now = Date.now()): InvestOrder[] {
  return [
    {
      id: 'SW26112800412',
      instrumentId: 'ETERNAL',
      side: 'BUY',
      kind: 'MARKET',
      quantity: 50,
      price: 309.2,
      amount: 15460,
      time: now - 2 * DAY - 3 * 60 * 60 * 1000,
      status: 'EXECUTED',
    },
    {
      id: 'SW26111500388',
      instrumentId: 'NIPPON_SMALL',
      side: 'BUY',
      kind: 'SIP',
      quantity: 11.34,
      price: 176.37,
      amount: 2000,
      time: now - 13 * DAY,
      status: 'EXECUTED',
    },
    {
      id: 'SW26111400271',
      instrumentId: 'ITC',
      side: 'SELL',
      kind: 'MARKET',
      quantity: 20,
      price: 431.1,
      amount: 8622,
      time: now - 14 * DAY,
      status: 'EXECUTED',
    },
    {
      id: 'SW26111000154',
      instrumentId: 'UTI_NIFTY50',
      side: 'BUY',
      kind: 'SIP',
      quantity: 18.07,
      price: 166.02,
      amount: 3000,
      time: now - 18 * DAY,
      status: 'EXECUTED',
    },
  ];
}

// ==========================================
// GOALS: target allocation for a "Moderate" risk profile
// ==========================================

export const TARGET_ALLOCATION = {
  profile: 'Moderate',
  equity: 65,
  debt: 15,
  commodities: 20,
};

/** Where month-end budget surplus is routed (Budget → Portfolio loop) */
export const SURPLUS_SPLIT = [
  { instrumentId: 'UTI_NIFTY50', share: 0.5, reason: 'Long-term compounding' },
  { instrumentId: 'ICICI_LIQUID', share: 0.3, reason: 'Emergency buffer' },
  { instrumentId: 'GOLD24', share: 0.2, reason: 'Hedge & diversify' },
];

export const PAYMENT_SOURCE = {
  bank: 'HDFC Bank',
  last4: '8821',
  upiId: 'chirag@hdfcbank',
};
