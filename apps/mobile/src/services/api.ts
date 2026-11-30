import { NativeModules, Platform } from 'react-native';
import {
  INITIAL_SIPS,
  INSTRUMENTS,
  INSTRUMENT_MAP,
  MARKET_INDICES,
  buildInitialOrders,
} from '../data/mockInvestData';
import {
  AssetClass,
  ChartRange,
  Instrument,
  InvestOrder,
  MarketIndex,
  RiskLevel,
  Sip,
} from '../types/invest';

export interface InitiateUpiPaymentInput {
  cardId: string;
  amount: number;
  category?: string;
  payeeUpiId?: string;
}

export interface InitiateUpiPaymentResult {
  txnId: string;
  status: 'PENDING';
  upiIntentUrl: string;
  message: string;
}

export interface ConfirmUpiPaymentResult {
  txnId: string;
  status: 'SUCCESS' | 'FAILED';
  message: string;
}

export interface TransactionStatusResult {
  txnId: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  amount?: number;
  category?: string;
}

export interface CardSummaryResult {
  cardId: string;
  nickname: string;
  network: string;
  upiId: string | null;
  mockBalance: number;
  pointsEarnedThisCycle: number;
  bestCategory: string | null;
  bestMultiplier: number | null;
  spendByCategory: Record<string, number>;
  transactionCount: number;
}

export interface BackendCard {
  cardId: string;
  userId: string;
  tokenId: string;
  upiId: string | null;
  network: string;
  nickname: string;
  rewardPrograms?: Array<{
    programId: string;
    cardId: string;
    category: string;
    multiplier: number;
    capAmt: number;
  }>;
}

// Android emulator uses 10.0.2.2; physical devices running Expo Go use the host machine's LAN IP
let customBaseUrl: string | null = null;
export function setApiBaseUrl(url: string) {
  customBaseUrl = url;
}

export function getApiBaseUrl(): string {
  if (customBaseUrl) return customBaseUrl;

  try {
    const scriptURL: string | undefined = NativeModules?.SourceCode?.scriptURL;
    if (scriptURL) {
      const match = scriptURL.match(/^https?:\/\/([^:/]+)/);
      if (match && match[1]) {
        const host = match[1];
        if (host !== 'localhost' && host !== '127.0.0.1' && host !== '10.0.2.2') {
          return `http://${host}:3000/api`;
        }
      }
    }
  } catch (e) {
    // ignore
  }

  // Physical Android devices running Expo Go reach the dev machine via current LAN IP (172.16.73.175)
  return Platform.OS === 'android' ? 'http://172.16.73.175:3000/api' : 'http://localhost:3000/api';
}

/**
 * Fetch with an explicit timeout to prevent hanging when mobile devices
 * attempt to connect to an unreachable network address.
 */
export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 5000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return response;
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw new Error(`Connection timed out after ${timeoutMs / 1000}s. Could not reach server at ${url}.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// In-memory token storage (persisted across the session)
let storedAccessToken: string | null = null;

export function setAccessToken(token: string | null) {
  storedAccessToken = token;
}

export function getAccessToken(): string | null {
  return storedAccessToken;
}

/**
 * Returns a valid access token. If none is stored, attempts automatic login
 * with the seeded test credentials.
 */
export async function ensureAccessToken(): Promise<string> {
  if (storedAccessToken) {
    return storedAccessToken;
  }

  const baseUrl = getApiBaseUrl();
  try {
    const res = await fetchWithTimeout(
      `${baseUrl}/auth/login`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'testuser@example.com',
          password: 'Password123!',
        }),
      },
      5000
    );

    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      throw new Error(errJson?.message || `Auth failed with status ${res.status}`);
    }

    const data = await res.json();
    if (data.accessToken) {
      storedAccessToken = data.accessToken;
      return data.accessToken;
    }
    throw new Error('Access token missing in login response');
  } catch (err: any) {
    console.warn(`[API] Could not auto-authenticate with test user at ${baseUrl}:`, err.message);
    throw err;
  }
}

/**
 * Initiates sandboxed UPI Payment.
 * Calls POST /api/payments/upi/initiate.
 */
export async function initiateUpiPayment(
  input: InitiateUpiPaymentInput
): Promise<InitiateUpiPaymentResult> {
  const token = await ensureAccessToken();
  const baseUrl = getApiBaseUrl();

  const payload = {
    cardId: input.cardId,
    amount: input.amount,
    category: input.category || 'General',
    payeeUpiId: input.payeeUpiId || 'merchant@upi',
  };

  const response = await fetchWithTimeout(
    `${baseUrl}/payments/upi/initiate`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
    6000
  );

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(
      errorBody?.message || `Payment initiation failed with HTTP ${response.status}`
    );
  }

  const data: InitiateUpiPaymentResult = await response.json();
  return data;
}

/**
 * Confirms sandboxed UPI Payment (simulates PSP settlement webhook).
 * Calls POST /api/payments/upi/confirm.
 */
export async function confirmUpiPayment(
  txnId: string,
  outcome: 'SUCCESS' | 'FAILED' = 'SUCCESS'
): Promise<ConfirmUpiPaymentResult> {
  const token = await ensureAccessToken();
  const baseUrl = getApiBaseUrl();

  const response = await fetchWithTimeout(
    `${baseUrl}/payments/upi/confirm`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ txnId, outcome }),
    },
    6000
  );

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(
      errorBody?.message || `Payment confirmation failed with HTTP ${response.status}`
    );
  }

  const data: ConfirmUpiPaymentResult = await response.json();
  return data;
}

/**
 * Checks transaction status for a given txnId.
 * Calls GET /api/transactions/:txnId.
 */
export async function checkTransactionStatus(txnId: string): Promise<TransactionStatusResult> {
  const token = await ensureAccessToken();
  const baseUrl = getApiBaseUrl();

  const response = await fetchWithTimeout(
    `${baseUrl}/transactions/${txnId}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    5000
  );

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(
      errorBody?.message || `Failed to check transaction: HTTP ${response.status}`
    );
  }

  const data = await response.json();
  return {
    txnId,
    status: data.status,
    amount: data.amount,
    category: data.category,
  };
}

/**
 * Fetches cards for the authenticated user from the backend vault.
 * Calls GET /api/cards.
 */
export async function fetchUserCards(): Promise<BackendCard[]> {
  try {
    const token = await ensureAccessToken();
    const baseUrl = getApiBaseUrl();

    const response = await fetchWithTimeout(
      `${baseUrl}/cards`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      5000
    );

    if (!response.ok) return [];
    return await response.json();
  } catch (err) {
    console.warn('[API] Could not fetch cards from backend:', err);
    return [];
  }
}

/**
 * Fetches cycle card summary including real points earned and category breakdown.
 * Calls GET /api/cards/:cardId/summary.
 */
export async function fetchCardSummary(cardId: string): Promise<CardSummaryResult | null> {
  try {
    const token = await ensureAccessToken();
    const baseUrl = getApiBaseUrl();

    const response = await fetchWithTimeout(
      `${baseUrl}/cards/${cardId}/summary`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      5000
    );

    if (!response.ok) return null;
    return await response.json();
  } catch (err) {
    console.warn('[API] Could not fetch card summary:', err);
    return null;
  }
}

export interface RankedCard {
  cardId: string;
  nickname: string;
  rate: number;
  milestoneBonus: boolean;
  score: number;
  reasoning: string;
}

export interface ParsedUpiQr {
  payeeUpiId: string;
  amount?: number;
  payeeName?: string;
  note?: string;
  rawPayload: string;
}

export interface BackendTransaction {
  txnId: string;
  cardId: string;
  amount: number;
  category: string;
  paymentRail: string;
  txnTime: string | Date;
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  payeeUpiId?: string | null;
  card?: {
    nickname: string;
    network: string;
  };
}

/**
 * Parses a scanned QR payload or UPI intent string.
 * Supports standard format: upi://pay?pa=<payeeUpiId>&am=<amount>&...
 * Returns null if the string is invalid or missing the payee UPI ID.
 */
export function parseUpiQr(qrString: string): ParsedUpiQr | null {
  if (!qrString || typeof qrString !== 'string') return null;
  const trimmed = qrString.trim();

  let queryString = '';
  if (trimmed.toLowerCase().startsWith('upi://pay')) {
    const qIndex = trimmed.indexOf('?');
    queryString = qIndex !== -1 ? trimmed.slice(qIndex + 1) : '';
  } else if (trimmed.includes('pa=')) {
    const qIndex = trimmed.indexOf('?');
    queryString = qIndex !== -1 ? trimmed.slice(qIndex + 1) : trimmed;
  } else if (trimmed.includes('@') && !trimmed.includes(' ') && !trimmed.includes('/')) {
    // Direct UPI ID entered
    return {
      payeeUpiId: trimmed,
      amount: undefined,
      rawPayload: trimmed,
    };
  } else {
    return null;
  }

  const params: Record<string, string> = {};
  const pairs = queryString.split('&');
  for (const pair of pairs) {
    const [rawKey, rawVal] = pair.split('=');
    if (rawKey && rawVal !== undefined) {
      params[decodeURIComponent(rawKey.trim()).toLowerCase()] = decodeURIComponent(rawVal.trim());
    }
  }

  const payeeUpiId = params['pa'];
  if (!payeeUpiId) {
    return null;
  }

  const rawAm = params['am'];
  let parsedAmount: number | undefined = undefined;
  if (rawAm) {
    const num = parseFloat(rawAm);
    if (!isNaN(num) && num > 0) {
      parsedAmount = num;
    }
  }

  return {
    payeeUpiId,
    amount: parsedAmount,
    payeeName: params['pn'] || undefined,
    note: params['tn'] || undefined,
    rawPayload: trimmed,
  };
}

// Local in-memory store for instantaneous reactive updates
let localRecentTransactions: BackendTransaction[] = [];

/**
 * Registers a newly completed transaction locally so it appears immediately
 * on the Home Screen even before or in case of backend sync latency.
 */
export function registerRecentTransaction(txn: BackendTransaction) {
  localRecentTransactions = [
    txn,
    ...localRecentTransactions.filter((t) => t.txnId !== txn.txnId),
  ];
}

export function getLocalRecentTransactions(): BackendTransaction[] {
  return localRecentTransactions;
}

/**
 * Fetches real transaction history from backend and merges with any local recent payments.
 * Calls GET /api/transactions.
 */
export async function fetchTransactions(): Promise<BackendTransaction[]> {
  try {
    const token = await ensureAccessToken();
    const baseUrl = getApiBaseUrl();

    const response = await fetchWithTimeout(
      `${baseUrl}/transactions`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      4000
    );

    if (response.ok) {
      const data: BackendTransaction[] = await response.json();
      // Merge backend data with local transactions, avoiding duplicate IDs
      const merged = [...localRecentTransactions];
      for (const item of data) {
        if (!merged.some((m) => m.txnId === item.txnId)) {
          merged.push(item);
        }
      }
      return merged;
    }
  } catch (err) {
    console.warn('[API] Could not fetch transactions:', err);
  }
  return localRecentTransactions;
}

/**
 * Calls GET /recommendation?category=&amount= with auth token.
 * Provides AI explainability reasoning for the recommended cards.
 * If backend endpoint is unavailable or returns 404, runs deterministic scoring
 * on user cards so the user always sees explainable recommendation reasoning.
 */
export async function getAiRecommendation(
  category: string,
  amount: number
): Promise<RankedCard[]> {
  try {
    const token = await ensureAccessToken();
    const baseUrl = getApiBaseUrl();

    const response = await fetch(
      `${baseUrl}/recommendation?category=${encodeURIComponent(category)}&amount=${amount}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    }
  } catch (err) {
    console.warn('[API] Recommendation endpoint request error:', err);
  }

  // Graceful client fallback: Fetch user's cards and compute explainable ranking
  return computeRecommendationFallback(category, amount);
}

async function computeRecommendationFallback(
  category: string,
  amount: number
): Promise<RankedCard[]> {
  const cards = await fetchUserCards();
  const normalizedCategory = category.toLowerCase();

  // Baseline card definitions with rewards if user vault is empty
  const candidateCards: Array<{
    cardId: string;
    nickname: string;
    rewardPrograms: Array<{ category: string; multiplier: number; capAmt: number }>;
  }> = cards.length > 0
    ? cards.map((c) => ({
        cardId: c.cardId,
        nickname: c.nickname,
        rewardPrograms: c.rewardPrograms || [],
      }))
    : [
        {
          cardId: 'card-1',
          nickname: 'HDFC Regalia Gold',
          rewardPrograms: [
            { category: 'dining', multiplier: 5.0, capAmt: 10000 },
            { category: 'travel', multiplier: 5.0, capAmt: 20000 },
            { category: 'shopping', multiplier: 3.0, capAmt: 15000 },
            { category: 'general', multiplier: 1.5, capAmt: 0 },
            { category: 'transfer', multiplier: 1.0, capAmt: 0 },
          ],
        },
        {
          cardId: 'card-2',
          nickname: 'ICICI Sapphiro',
          rewardPrograms: [
            { category: 'shopping', multiplier: 4.0, capAmt: 12000 },
            { category: 'travel', multiplier: 3.5, capAmt: 15000 },
            { category: 'dining', multiplier: 2.0, capAmt: 8000 },
            { category: 'general', multiplier: 1.25, capAmt: 0 },
            { category: 'transfer', multiplier: 1.0, capAmt: 0 },
          ],
        },
        {
          cardId: 'card-3',
          nickname: 'Axis Magnus',
          rewardPrograms: [
            { category: 'travel', multiplier: 6.0, capAmt: 25000 },
            { category: 'dining', multiplier: 4.0, capAmt: 12000 },
            { category: 'shopping', multiplier: 2.5, capAmt: 10000 },
            { category: 'general', multiplier: 2.0, capAmt: 0 },
            { category: 'transfer', multiplier: 1.0, capAmt: 0 },
          ],
        },
      ];

  const ranked: RankedCard[] = candidateCards.map((card) => {
    // Find matching program
    let program = card.rewardPrograms.find(
      (p) => p.category.toLowerCase() === normalizedCategory
    );
    if (!program) {
      program = card.rewardPrograms.find((p) => p.category.toLowerCase() === 'general');
    }

    const rate = program?.multiplier ?? 1.0;
    const isMilestone = program?.capAmt && program.capAmt > 0 && amount >= program.capAmt * 0.1;
    const score = rate + (isMilestone ? 0.5 : 0);
    const estimatedPoints = Math.round((amount / 100) * rate);

    let reasoning = `Earns ${rate}x on ${category} — gives ~${estimatedPoints} reward points for ₹${amount}.`;
    if (isMilestone) {
      reasoning += ` Plus, this spend accelerates your milestone progress toward the ₹${program?.capAmt} reward bonus tier.`;
    }

    return {
      cardId: card.cardId,
      nickname: card.nickname,
      rate,
      milestoneBonus: Boolean(isMilestone),
      score,
      reasoning,
    };
  });

  return ranked.sort((a, b) => b.score - a.score);
}

// ==========================================
// PORTFOLIO & INVEST API WRAPPERS
// ==========================================

export function isMockInvestEnabled(): boolean {
  return (
    process.env.EXPO_PUBLIC_USE_MOCK_INVEST === 'true' ||
    process.env.EXPO_PUBLIC_USE_MOCK_INVEST === '1'
  );
}

export interface PortfolioSummary {
  currentValue: number;
  invested: number;
  pnl: number;
  pnlPct: number;
  dayChange: number;
  xirr: number | null;
  allocation: {
    EQUITY: { value: number; pct: number };
    DEBT: { value: number; pct: number };
    COMMODITY: { value: number; pct: number };
  };
  asOf: string | null;
  stale: boolean;
}

export interface BackendHoldingItem {
  holdingId: string;
  instrumentId: string;
  quantity: number;
  avgPrice: number;
  currentPrice: number;
  currentValue: number;
  invested: number;
  pnl: number;
  pnlPct: number;
  dayChange: number;
  instrument: {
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
    about?: string | null;
    riskLevel?: string | null;
    minInvest?: number | null;
    lastUpdated?: string | null;
    stale?: boolean;
  };
}

export function mapBackendInstrument(backendInst: any): Instrument {
  const base = INSTRUMENT_MAP[backendInst.id || backendInst.instrumentId] || {
    id: backendInst.id || backendInst.instrumentId,
    symbol: backendInst.symbol || '',
    name: backendInst.name || '',
    assetClass: (backendInst.assetClass as AssetClass) || 'stock',
    category: backendInst.category || 'General',
    price: backendInst.price ?? 0,
    dayChangePct: backendInst.dayChangePct ?? 0,
    logoText: (backendInst.symbol || backendInst.name || 'SW').slice(0, 4).toUpperCase(),
    logoColor: '#065F46',
    seed: 42,
    unit: (backendInst.unit as any) || 'share',
    about: backendInst.about || '',
    stats: [],
  };

  return {
    ...base,
    id: backendInst.id || backendInst.instrumentId || base.id,
    price: typeof backendInst.price === 'number' ? backendInst.price : base.price,
    dayChangePct:
      typeof backendInst.dayChangePct === 'number' ? backendInst.dayChangePct : base.dayChangePct,
    category: backendInst.category || base.category,
    name: backendInst.name || base.name,
    symbol: backendInst.symbol || base.symbol,
    assetClass: (backendInst.assetClass as AssetClass) || base.assetClass,
    unit: (backendInst.unit as any) || base.unit,
    about: backendInst.about || base.about,
    risk: (backendInst.riskLevel as RiskLevel) || base.risk,
    minInvest: typeof backendInst.minInvest === 'number' ? backendInst.minInvest : base.minInvest,
  };
}

/**
 * Fetches portfolio summary (current value, invested, pnl, dayChange, xirr, allocation).
 * Calls GET /api/portfolio/summary.
 */
export async function fetchPortfolioSummary(): Promise<PortfolioSummary | null> {
  if (isMockInvestEnabled()) return null;
  try {
    const token = await ensureAccessToken();
    const baseUrl = getApiBaseUrl();

    const response = await fetchWithTimeout(
      `${baseUrl}/portfolio/summary`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      5000
    );

    if (!response.ok) return null;
    return await response.json();
  } catch (err) {
    console.warn('[API] Could not fetch portfolio summary, falling back to mock:', err);
    return null;
  }
}

/**
 * Fetches current user portfolio holdings from backend.
 * Calls GET /api/portfolio/holdings.
 */
export async function fetchHoldings(): Promise<BackendHoldingItem[]> {
  if (isMockInvestEnabled()) return [];
  try {
    const token = await ensureAccessToken();
    const baseUrl = getApiBaseUrl();

    const response = await fetchWithTimeout(
      `${baseUrl}/portfolio/holdings`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      5000
    );

    if (!response.ok) return [];
    return await response.json();
  } catch (err) {
    console.warn('[API] Could not fetch portfolio holdings, falling back to mock:', err);
    return [];
  }
}

/**
 * Fetches market indices (NIFTY 50, SENSEX, NIFTY BANK) from backend.
 * Calls GET /api/portfolio/indices.
 */
export async function fetchIndices(): Promise<MarketIndex[]> {
  if (isMockInvestEnabled()) return MARKET_INDICES;
  try {
    const token = await ensureAccessToken();
    const baseUrl = getApiBaseUrl();

    const response = await fetchWithTimeout(
      `${baseUrl}/portfolio/indices`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      5000
    );

    if (!response.ok) return MARKET_INDICES;
    const data = await response.json();
    if (!Array.isArray(data) || data.length === 0) return MARKET_INDICES;

    return data.map((idx: any, i: number) => {
      const fallback =
        MARKET_INDICES.find((m) => m.id === idx.id) ||
        MARKET_INDICES[i] || {
          id: idx.id,
          name: idx.name,
          value: idx.level ?? 0,
          changePct: idx.changePct ?? 0,
          seed: i + 1,
        };
      return {
        id: idx.id,
        name: idx.name || fallback.name,
        value: typeof idx.level === 'number' ? idx.level : (idx.value ?? fallback.value),
        changePct: typeof idx.changePct === 'number' ? idx.changePct : fallback.changePct,
        seed: fallback.seed,
      };
    });
  } catch (err) {
    console.warn('[API] Could not fetch indices, falling back to mock:', err);
    return MARKET_INDICES;
  }
}

/**
 * Filters or searches instruments from backend catalog.
 * Calls GET /api/portfolio/instruments?class=&q=&sort=&limit=.
 */
export async function searchInstruments(
  filter?: string,
  query?: string,
  sort?: 'gainers' | 'losers',
  limit?: number
): Promise<Instrument[]> {
  if (isMockInvestEnabled()) {
    return filterMockInstruments(filter, query, sort, limit);
  }
  try {
    const token = await ensureAccessToken();
    const baseUrl = getApiBaseUrl();

    const params = new URLSearchParams();
    if (filter && filter !== 'all') {
      params.append('class', filter);
    }
    if (query && query.trim()) {
      params.append('q', query.trim());
    }
    if (sort) {
      params.append('sort', sort);
    }
    if (limit) {
      params.append('limit', String(limit));
    }

    const qs = params.toString();
    const url = `${baseUrl}/portfolio/instruments${qs ? `?${qs}` : ''}`;

    const response = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      5000
    );

    if (!response.ok) {
      return filterMockInstruments(filter, query, sort, limit);
    }
    const data = await response.json();
    if (!Array.isArray(data)) {
      return filterMockInstruments(filter, query, sort, limit);
    }

    return data.map((inst: any) => mapBackendInstrument(inst));
  } catch (err) {
    console.warn('[API] Could not fetch instruments, falling back to mock:', err);
    return filterMockInstruments(filter, query, sort, limit);
  }
}

function filterMockInstruments(
  filter?: string,
  query?: string,
  sort?: 'gainers' | 'losers',
  limit?: number
): Instrument[] {
  let list = [...INSTRUMENTS];
  if (filter && filter !== 'all') {
    list = list.filter((i) => i.assetClass === filter);
  }
  if (query && query.trim()) {
    const q = query.trim().toLowerCase();
    list = list.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.symbol.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
    );
  }
  if (sort === 'gainers') {
    list = list.sort((a, b) => b.dayChangePct - a.dayChangePct);
  } else if (sort === 'losers') {
    list = list.sort((a, b) => a.dayChangePct - b.dayChangePct);
  }
  if (limit && limit > 0) {
    list = list.slice(0, limit);
  }
  return list;
}

/**
 * Fetches trade order history for authenticated user.
 * Calls GET /api/portfolio/orders.
 */
export async function fetchOrders(): Promise<InvestOrder[]> {
  if (isMockInvestEnabled()) return buildInitialOrders();
  try {
    const token = await ensureAccessToken();
    const baseUrl = getApiBaseUrl();

    const response = await fetchWithTimeout(
      `${baseUrl}/portfolio/orders`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      5000
    );

    if (!response.ok) return buildInitialOrders();
    const data = await response.json();
    if (!Array.isArray(data)) return buildInitialOrders();

    return data.map((o: any) => ({
      id: o.orderId,
      instrumentId: o.instrumentId,
      side: o.side,
      kind: o.kind,
      quantity: o.quantity,
      price: o.executedPrice ?? o.limitPrice ?? 0,
      amount: o.amount,
      time: new Date(o.createdAt).getTime(),
      status: o.status === 'CANCELLED' ? 'OPEN' : o.status,
      gstAmount: o.gstAmount,
    }));
  } catch (err) {
    console.warn('[API] Could not fetch orders, falling back to mock:', err);
    return buildInitialOrders();
  }
}

export interface PlaceOrderInput {
  instrumentId: string;
  side: 'BUY' | 'SELL';
  kind: 'LUMPSUM' | 'MARKET' | 'LIMIT';
  quantity?: number;
  amount?: number;
  limitPrice?: number;
  cardId?: string;
}

export interface PlaceOrderResult {
  orderId: string;
  userId: string;
  instrumentId: string;
  side: 'BUY' | 'SELL';
  kind: 'LUMPSUM' | 'MARKET' | 'LIMIT';
  status: 'OPEN' | 'EXECUTED' | 'CANCELLED';
  quantity: number;
  amount: number;
  limitPrice?: number | null;
  executedPrice?: number | null;
  gstAmount?: number;
  executedAt?: string | null;
  createdAt: string;
}

export interface CreateSipInput {
  instrumentId: string;
  amount: number;
  dayOfMonth: number;
  cardId?: string;
}

export interface CreateSipResult {
  sipId: string;
  instrumentId: string;
  amount: number;
  dayOfMonth: number;
  installmentsPaid: number;
  status: string;
  firstOrder?: PlaceOrderResult;
}

function parseOrderErrorMessage(status: number, rawMsg: any): string {
  let msg = Array.isArray(rawMsg) ? rawMsg.join('. ') : String(rawMsg || '');
  if (status === 403 || /kyc/i.test(msg)) {
    return 'KYC not verified. Please complete your KYC verification to trade.';
  }
  if (/sell more than|insufficient/i.test(msg)) {
    return 'Cannot sell more than your current holding.';
  }
  if (/no payment card|no card/i.test(msg)) {
    return 'No active payment card found in your vault to fund this purchase.';
  }
  if (/below minimum/i.test(msg)) {
    return msg;
  }
  return msg || `Order failed (HTTP ${status})`;
}

/**
 * Places a trade order (stock/fund/gold) through backend API.
 * Calls POST /api/portfolio/orders.
 */
export async function placeInvestOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const token = await ensureAccessToken();
  const baseUrl = getApiBaseUrl();

  const response = await fetchWithTimeout(
    `${baseUrl}/portfolio/orders`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(input),
    },
    7000
  );

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const readableError = parseOrderErrorMessage(response.status, errorBody?.message);
    throw new Error(readableError);
  }

  return await response.json();
}

/**
 * Creates a mutual fund SIP mandate through backend API.
 * Calls POST /api/portfolio/sips.
 */
export async function createSip(input: CreateSipInput): Promise<CreateSipResult> {
  const token = await ensureAccessToken();
  const baseUrl = getApiBaseUrl();

  const response = await fetchWithTimeout(
    `${baseUrl}/portfolio/sips`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(input),
    },
    7000
  );

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const readableError = parseOrderErrorMessage(response.status, errorBody?.message);
    throw new Error(readableError);
  }

  return await response.json();
}

/**
 * Fetches user's active/paused SIP mandates.
 * Calls GET /api/portfolio/sips.
 */
export async function fetchSips(): Promise<Sip[]> {
  if (isMockInvestEnabled()) return INITIAL_SIPS;
  try {
    const token = await ensureAccessToken();
    const baseUrl = getApiBaseUrl();

    const response = await fetchWithTimeout(
      `${baseUrl}/portfolio/sips`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      5000
    );

    if (!response.ok) return INITIAL_SIPS;
    const data = await response.json();
    if (!Array.isArray(data)) return INITIAL_SIPS;

    return data
      .filter((s: any) => s.status !== 'CANCELLED')
      .map((s: any) => ({
        id: s.sipId,
        instrumentId: s.instrumentId,
        amount: s.amount,
        dayOfMonth: s.dayOfMonth,
        installmentsPaid: s.installmentsPaid,
        status: s.status === 'PAUSED' ? 'PAUSED' : 'ACTIVE',
      }));
  } catch (err) {
    console.warn('[API] Could not fetch SIPs, falling back to mock:', err);
    return INITIAL_SIPS;
  }
}

/**
 * Pauses or resumes an active/paused SIP mandate.
 * Calls PATCH /api/portfolio/sips/:id/status.
 */
export async function toggleSipStatus(
  sipId: string,
  currentStatus: 'ACTIVE' | 'PAUSED'
): Promise<Sip> {
  const nextStatus: 'ACTIVE' | 'PAUSED' = currentStatus === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
  if (isMockInvestEnabled()) {
    return {
      id: sipId,
      instrumentId: '',
      amount: 0,
      dayOfMonth: 1,
      installmentsPaid: 0,
      status: nextStatus,
    };
  }

  const token = await ensureAccessToken();
  const baseUrl = getApiBaseUrl();

  const response = await fetchWithTimeout(
    `${baseUrl}/portfolio/sips/${sipId}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: nextStatus }),
    },
    5000
  );

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(
      errorBody?.message || `Failed to update SIP status (HTTP ${response.status})`
    );
  }

  const s = await response.json();
  return {
    id: s.sipId || sipId,
    instrumentId: s.instrumentId,
    amount: s.amount,
    dayOfMonth: s.dayOfMonth,
    installmentsPaid: s.installmentsPaid,
    status: s.status === 'PAUSED' ? 'PAUSED' : 'ACTIVE',
  };
}

export interface ChartPoint {
  t: number;
  v: number;
}

/**
 * Formats a point timestamp for charting labels based on the active range.
 */
export function formatPointTimestamp(t: number, range: ChartRange): string {
  const d = new Date(t);
  if (isNaN(d.getTime())) return '';

  if (range === '1D') {
    const h = d.getHours();
    const m = d.getMinutes();
    const suffix = h >= 12 ? 'PM' : 'AM';
    const hh = h % 12 === 0 ? 12 : h % 12;
    return `${hh}:${m < 10 ? '0' : ''}${m} ${suffix}`;
  }

  const day = d.getDate();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[d.getMonth()];

  if (range === '1W') {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return `${days[d.getDay()]}, ${day} ${month}`;
  }

  if (range === '1M' || range === '3M') {
    return `${day} ${month}`;
  }

  return `${month} '${String(d.getFullYear()).slice(2)}`;
}

/**
 * Fetches historical portfolio valuation series from backend.
 * Calls GET /api/portfolio/performance?range=.
 */
export async function fetchPortfolioPerformance(
  range: ChartRange = '1M'
): Promise<ChartPoint[] | null> {
  if (isMockInvestEnabled()) return null;
  try {
    const token = await ensureAccessToken();
    const baseUrl = getApiBaseUrl();

    const response = await fetchWithTimeout(
      `${baseUrl}/portfolio/performance?range=${encodeURIComponent(range)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      6000
    );

    if (!response.ok) return null;
    const data = await response.json();
    if (!Array.isArray(data)) return null;
    return data;
  } catch (err) {
    console.warn('[API] Could not fetch portfolio performance, falling back to mock:', err);
    return null;
  }
}

/**
 * Fetches historical price/NAV chart data for a single instrument from backend.
 * Calls GET /api/portfolio/instruments/:id/chart?range=.
 */
export async function fetchInstrumentChart(
  instrumentId: string,
  range: ChartRange = '1M'
): Promise<ChartPoint[] | null> {
  if (isMockInvestEnabled()) return null;
  try {
    const token = await ensureAccessToken();
    const baseUrl = getApiBaseUrl();

    const response = await fetchWithTimeout(
      `${baseUrl}/portfolio/instruments/${encodeURIComponent(instrumentId)}/chart?range=${encodeURIComponent(range)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      6000
    );

    if (!response.ok) return null;
    const data = await response.json();
    if (!Array.isArray(data)) return null;
    return data;
  } catch (err) {
    console.warn(`[API] Could not fetch chart for ${instrumentId}, falling back to mock:`, err);
    return null;
  }
}





