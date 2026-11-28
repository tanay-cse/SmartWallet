import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabIcon } from '../components/icons/TabIcon';
import { AllocationCard, AllocationSlice, RebalanceSuggestion } from '../components/invest/AllocationCard';
import { DiscoverFilter, DiscoverSheet } from '../components/invest/DiscoverSheet';
import { HoldingFilter, HoldingRowData, HoldingsSection } from '../components/invest/HoldingsSection';
import { CoinIcon, LayersIcon, RepeatIcon, SearchIcon } from '../components/invest/InvestIcons';
import {
  ComplianceNote,
  ExploreGrid,
  ForexCard,
  IndicesStrip,
  MoversSection,
  RecentOrders,
  SipSection,
} from '../components/invest/InvestSections';
import { PerformanceCard } from '../components/invest/PerformanceCard';
import { PortfolioHeroCard } from '../components/invest/PortfolioHeroCard';
import { SurplusCard, SurplusRow } from '../components/invest/SurplusCard';
import { TradeIntent, TradeSheet } from '../components/invest/TradeSheet';
import { MOCK_BUDGET_OVERVIEW } from '../data/mockBudgetData';
import {
  buildInitialCashflows,
  buildInitialOrders,
  INITIAL_HOLDINGS,
  INITIAL_SIPS,
  INSTRUMENT_MAP,
  INSTRUMENTS,
  MARKET_INDICES,
  SURPLUS_SPLIT,
  TARGET_ALLOCATION,
} from '../data/mockInvestData';
import { Colors } from '../theme/colors';
import {
  AllocationBucket,
  CashFlow,
  Holding,
  InvestOrder,
  OrderRequest,
  Sip,
} from '../types/invest';
import { bucketFor, computeXirr } from '../utils/invest';

type PriceMap = Record<string, { price: number; dayChangePct: number }>;

const TICK_MS = 3000;
const GST_RATE = 0.03;

const REBALANCE_INSTRUMENT: Record<AllocationBucket, string> = {
  equity: 'UTI_NIFTY50',
  debt: 'ICICI_LIQUID',
  commodities: 'GOLD24',
};

function initialPrices(): PriceMap {
  return INSTRUMENTS.reduce((acc, i) => {
    acc[i.id] = { price: i.price, dayChangePct: i.dayChangePct };
    return acc;
  }, {} as PriceMap);
}

function makeOrderId(now: number) {
  const d = new Date(now);
  const yy = String(d.getFullYear()).slice(2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const rand = String(Math.floor(Math.random() * 100000)).padStart(5, '0');
  return `SW${yy}${mm}${dd}${rand}`;
}

function applyFill(
  prev: Holding[],
  instrumentId: string,
  side: 'BUY' | 'SELL',
  quantity: number,
  costPerUnit: number
): Holding[] {
  const existing = prev.find((h) => h.instrumentId === instrumentId);
  if (side === 'BUY') {
    if (!existing) return [...prev, { instrumentId, quantity, avgPrice: costPerUnit }];
    return prev.map((h) => {
      if (h.instrumentId !== instrumentId) return h;
      const qty = h.quantity + quantity;
      return {
        ...h,
        quantity: Math.round(qty * 10000) / 10000,
        avgPrice: (h.quantity * h.avgPrice + quantity * costPerUnit) / qty,
      };
    });
  }
  if (!existing) return prev;
  const remaining = Math.round((existing.quantity - quantity) * 10000) / 10000;
  if (remaining <= 0.0001) return prev.filter((h) => h.instrumentId !== instrumentId);
  return prev.map((h) => (h.instrumentId === instrumentId ? { ...h, quantity: remaining } : h));
}

export function InvestScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();

  const topPadding = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 28 : 44
  );

  // ==========================================
  // State
  // ==========================================
  const [prices, setPrices] = useState<PriceMap>(initialPrices);
  const [holdings, setHoldings] = useState<Holding[]>(INITIAL_HOLDINGS);
  const [cashflows, setCashflows] = useState<CashFlow[]>(() => buildInitialCashflows());
  const [orders, setOrders] = useState<InvestOrder[]>(() => buildInitialOrders());
  const [sips, setSips] = useState<Sip[]>(INITIAL_SIPS);
  const [hidden, setHidden] = useState(false);
  const [holdingFilter, setHoldingFilter] = useState<HoldingFilter>('all');
  const [tradeIntent, setTradeIntent] = useState<TradeIntent | null>(null);
  const [discover, setDiscover] = useState<{ visible: boolean; filter: DiscoverFilter }>({
    visible: false,
    filter: 'all',
  });
  const [refreshing, setRefreshing] = useState(false);

  const pricesRef = useRef(prices);
  pricesRef.current = prices;

  // ==========================================
  // Live price ticks (stocks + metals) while the tab is visible
  // ==========================================
  const tickPrices = useCallback((intensity = 1) => {
    setPrices((prev) => {
      const next: PriceMap = { ...prev };
      INSTRUMENTS.forEach((inst) => {
        if (inst.assetClass === 'mf') return; // NAVs update once a day
        const prevClose = inst.price / (1 + inst.dayChangePct / 100);
        const vol = (inst.assetClass === 'stock' ? 0.0011 : 0.0004) * intensity;
        let p = prev[inst.id].price * (1 + (Math.random() - 0.5) * 2 * vol);
        p += (inst.price - p) * 0.05; // gentle mean reversion keeps the sandbox realistic
        p = Math.round(p * 20) / 20; // NSE tick size ₹0.05
        next[inst.id] = { price: p, dayChangePct: (p / prevClose - 1) * 100 };
      });
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isFocused) return;
    const id = setInterval(() => tickPrices(), TICK_MS);
    return () => clearInterval(id);
  }, [isFocused, tickPrices]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    tickPrices(3);
    setTimeout(() => setRefreshing(false), 700);
  }, [tickPrices]);

  // ==========================================
  // Portfolio analytics
  // ==========================================
  const holdingRows: HoldingRowData[] = useMemo(
    () =>
      holdings
        .filter((h) => INSTRUMENT_MAP[h.instrumentId])
        .map((h) => ({
          instrument: INSTRUMENT_MAP[h.instrumentId],
          holding: h,
          price: prices[h.instrumentId].price,
          dayChangePct: prices[h.instrumentId].dayChangePct,
        })),
    [holdings, prices]
  );

  const { currentValue, investedValue, dayChange, dayChangePct } = useMemo(() => {
    let current = 0;
    let invested = 0;
    let day = 0;
    holdingRows.forEach(({ holding, price, dayChangePct: pct }) => {
      const value = holding.quantity * price;
      current += value;
      invested += holding.quantity * holding.avgPrice;
      day += value - value / (1 + pct / 100);
    });
    const base = current - day;
    return {
      currentValue: current,
      investedValue: invested,
      dayChange: day,
      dayChangePct: base > 0 ? (day / base) * 100 : 0,
    };
  }, [holdingRows]);

  const xirr = useMemo(
    () => computeXirr([...cashflows, { date: Date.now(), amount: currentValue }]),
    [cashflows, currentValue]
  );

  const { slices, buckets } = useMemo(() => {
    const byClass = { stocks: 0, equityFunds: 0, debt: 0, gold: 0, silver: 0 };
    const b: Record<AllocationBucket, number> = { equity: 0, debt: 0, commodities: 0 };
    holdingRows.forEach(({ instrument, holding, price }) => {
      const value = holding.quantity * price;
      b[bucketFor(instrument)] += value;
      if (instrument.assetClass === 'stock') byClass.stocks += value;
      else if (instrument.assetClass === 'mf') {
        if (instrument.fundType === 'debt') byClass.debt += value;
        else byClass.equityFunds += value;
      } else if (instrument.id === 'SILVER') byClass.silver += value;
      else byClass.gold += value;
    });
    const s: AllocationSlice[] = [
      { key: 'stocks', label: 'Stocks', value: byClass.stocks, color: Colors.forestGreen },
      { key: 'equityFunds', label: 'Equity funds', value: byClass.equityFunds, color: '#0F766E' },
      { key: 'debt', label: 'Debt & liquid', value: byClass.debt, color: Colors.navyBlue },
      { key: 'gold', label: 'Digital gold', value: byClass.gold, color: '#B45309' },
      { key: 'silver', label: 'Digital silver', value: byClass.silver, color: '#94A3B8' },
    ];
    return { slices: s, buckets: b };
  }, [holdingRows]);

  const targets: Record<AllocationBucket, number> = {
    equity: TARGET_ALLOCATION.equity,
    debt: TARGET_ALLOCATION.debt,
    commodities: TARGET_ALLOCATION.commodities,
  };

  const rebalance: RebalanceSuggestion | null = useMemo(() => {
    if (currentValue <= 0) return null;
    let worst: { bucket: AllocationBucket; gap: number } | null = null;
    (Object.keys(targets) as AllocationBucket[]).forEach((bucket) => {
      const pct = (buckets[bucket] / currentValue) * 100;
      const gap = targets[bucket] - pct;
      if (gap > 5 && (!worst || gap > worst.gap)) worst = { bucket, gap };
    });
    if (!worst) return null;
    const { bucket } = worst as { bucket: AllocationBucket; gap: number };
    const t = targets[bucket] / 100;
    // Fresh money x such that (current + x) / (total + x) = target
    const raw = (t * currentValue - buckets[bucket]) / (1 - t);
    const amount = Math.ceil(raw / 100) * 100;
    return {
      bucket,
      amount,
      instrumentName: INSTRUMENT_MAP[REBALANCE_INSTRUMENT[bucket]].name,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buckets, currentValue]);

  const surplusRows: SurplusRow[] = useMemo(
    () =>
      SURPLUS_SPLIT.map((s) => ({
        instrument: INSTRUMENT_MAP[s.instrumentId],
        share: s.share,
        reason: s.reason,
        amount: Math.round((MOCK_BUDGET_OVERVIEW.netSavings * s.share) / 50) * 50,
      })),
    []
  );

  const heldIds = useMemo(() => new Set(holdings.map((h) => h.instrumentId)), [holdings]);

  // ==========================================
  // Order execution (frontend sandbox — no backend calls)
  // ==========================================
  const executeOrder = useCallback((req: OrderRequest): InvestOrder | null => {
    const inst = INSTRUMENT_MAP[req.instrumentId];
    const live = pricesRef.current[req.instrumentId];
    if (!inst || !live) return null;

    const now = Date.now();
    let quantity = 0;
    let price = live.price;
    let amount = 0;
    let status: InvestOrder['status'] = 'EXECUTED';
    let costPerUnit = live.price;

    if (inst.assetClass === 'stock') {
      quantity = req.quantity ?? 0;
      if (req.kind === 'LIMIT' && req.limitPrice) {
        const fillable = req.side === 'BUY' ? req.limitPrice >= live.price : req.limitPrice <= live.price;
        if (!fillable) {
          status = 'OPEN';
          price = req.limitPrice;
        }
      }
      amount = Math.round(quantity * price * 100) / 100;
      costPerUnit = price;
    } else {
      amount = req.amount ?? 0;
      const gst = inst.assetClass === 'gold' && req.side === 'BUY' ? 1 + GST_RATE : 1;
      quantity = Math.round((amount / (live.price * gst)) * 10000) / 10000;
      costPerUnit = quantity > 0 ? amount / quantity : live.price;
    }

    const order: InvestOrder = {
      id: makeOrderId(now),
      instrumentId: inst.id,
      side: req.side,
      kind: req.kind,
      quantity,
      price,
      amount,
      time: now,
      status,
    };

    setOrders((prev) => [order, ...prev]);

    if (status === 'EXECUTED' && quantity > 0) {
      setHoldings((prev) => applyFill(prev, inst.id, req.side, quantity, costPerUnit));
      setCashflows((prev) => [...prev, { date: now, amount: req.side === 'BUY' ? -amount : amount }]);
    }

    if (req.kind === 'SIP' && req.sipDay) {
      setSips((prev) => [
        ...prev,
        {
          id: `sip-${now}`,
          instrumentId: inst.id,
          amount,
          dayOfMonth: req.sipDay as number,
          installmentsPaid: 1,
          status: 'ACTIVE',
        },
      ]);
    }

    return order;
  }, []);

  // ==========================================
  // Navigation helpers
  // ==========================================
  const openTrade = (intent: TradeIntent) => setTradeIntent(intent);

  const openDiscover = (filter: DiscoverFilter = 'all') => setDiscover({ visible: true, filter });

  const handleDiscoverSelect = (instrumentId: string) => {
    setDiscover((d) => ({ ...d, visible: false }));
    // Let the first sheet finish dismissing before presenting the next one
    setTimeout(() => openTrade({ instrumentId, step: 'detail' }), 350);
  };

  const toggleSipPause = (sip: Sip) => {
    setSips((prev) =>
      prev.map((s) =>
        s.id === sip.id ? { ...s, status: s.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' } : s
      )
    );
  };

  const tradeInstrument = tradeIntent ? INSTRUMENT_MAP[tradeIntent.instrumentId] ?? null : null;
  const tradeLive = tradeIntent ? prices[tradeIntent.instrumentId] : undefined;

  // ==========================================
  // Render
  // ==========================================
  const quickActions = [
    {
      key: 'stocks',
      label: 'Stocks',
      icon: <TabIcon name="chart" color={Colors.forestGreen} focused size={19} />,
      onPress: () => openDiscover('stock'),
    },
    {
      key: 'funds',
      label: 'Mutual Funds',
      icon: <LayersIcon size={19} color={Colors.forestGreen} />,
      onPress: () => openDiscover('mf'),
    },
    {
      key: 'gold',
      label: 'Digital Gold',
      icon: <CoinIcon size={19} color="#B45309" />,
      onPress: () => openTrade({ instrumentId: 'GOLD24', step: 'order', side: 'BUY' }),
    },
    {
      key: 'sip',
      label: 'Start SIP',
      icon: <RepeatIcon size={18} color={Colors.navyBlue} />,
      onPress: () => openDiscover('mf'),
    },
  ];

  return (
    <View style={[styles.root, { paddingTop: topPadding }]}>
      <RNStatusBar barStyle="dark-content" backgroundColor={Colors.background} translucent />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Invest</Text>
          <Text style={styles.subtitle}>Stocks · Mutual funds · Gold</Text>
        </View>
        <TouchableOpacity
          style={styles.searchBtn}
          onPress={() => openDiscover('all')}
          activeOpacity={0.7}
          accessibilityLabel="Search investments"
        >
          <SearchIcon size={18} color={Colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.forestGreen}
            colors={[Colors.forestGreen]}
          />
        }
      >
        <PortfolioHeroCard
          currentValue={currentValue}
          investedValue={investedValue}
          dayChange={dayChange}
          dayChangePct={dayChangePct}
          xirr={xirr}
          hidden={hidden}
          onToggleHidden={() => setHidden((h) => !h)}
        />

        {/* Quick actions */}
        <View style={styles.quickRow}>
          {quickActions.map((a) => (
            <TouchableOpacity key={a.key} style={styles.quickItem} onPress={a.onPress} activeOpacity={0.75}>
              <View style={styles.quickIcon}>{a.icon}</View>
              <Text style={styles.quickLabel} numberOfLines={1}>
                {a.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.section}>
          <IndicesStrip indices={MARKET_INDICES} />
        </View>

        <View style={styles.section}>
          <PerformanceCard currentValue={currentValue} investedValue={investedValue} hidden={hidden} />
        </View>

        <View style={styles.section}>
          <SurplusCard
            surplus={MOCK_BUDGET_OVERVIEW.netSavings}
            savingsRate={MOCK_BUDGET_OVERVIEW.savingsRate}
            rows={surplusRows}
            onInvest={(row) =>
              openTrade({
                instrumentId: row.instrument.id,
                step: 'order',
                side: 'BUY',
                mode: 'LUMPSUM',
                prefillAmount: row.amount,
              })
            }
            onOpenBudget={() => navigation.navigate('Budget', { tab: 'overview' })}
          />
        </View>

        <View style={styles.section}>
          <HoldingsSection
            rows={holdingRows}
            filter={holdingFilter}
            onChangeFilter={setHoldingFilter}
            onSelect={(row) => openTrade({ instrumentId: row.instrument.id, step: 'detail' })}
            hidden={hidden}
          />
        </View>

        <View style={styles.section}>
          <AllocationCard
            slices={slices}
            total={currentValue}
            buckets={buckets}
            targets={targets}
            profile={TARGET_ALLOCATION.profile}
            suggestion={rebalance}
            hidden={hidden}
            onRebalance={() =>
              rebalance &&
              openTrade({
                instrumentId: REBALANCE_INSTRUMENT[rebalance.bucket],
                step: 'order',
                side: 'BUY',
                mode: 'LUMPSUM',
                prefillAmount: rebalance.amount,
              })
            }
          />
        </View>

        <View style={styles.section}>
          <SipSection
            sips={sips}
            instruments={INSTRUMENT_MAP}
            onSelect={(sip) => openTrade({ instrumentId: sip.instrumentId, step: 'detail' })}
            onStartNew={() => openDiscover('mf')}
            onTogglePause={toggleSipPause}
          />
        </View>

        <View style={styles.section}>
          <MoversSection
            instruments={INSTRUMENTS}
            prices={prices}
            onSelect={(inst) => openTrade({ instrumentId: inst.id, step: 'detail' })}
            onSeeAll={() => openDiscover('all')}
          />
        </View>

        <View style={styles.section}>
          <ExploreGrid onNavigate={(route) => navigation.navigate(route)} />
        </View>

        <View style={styles.section}>
          <ForexCard
            onPress={() =>
              Alert.alert(
                'Travel Forex Card',
                'Load a multi-currency travel card at near-interbank rates. As per RBI/FEMA rules, SmartWallet only supports forex for travel use — no speculative currency trading.',
                [{ text: 'Got it', style: 'default' }]
              )
            }
          />
        </View>

        <View style={styles.section}>
          <RecentOrders
            orders={orders}
            instruments={INSTRUMENT_MAP}
            onSelect={(o) => openTrade({ instrumentId: o.instrumentId, step: 'detail' })}
          />
        </View>

        <View style={styles.section}>
          <ComplianceNote />
        </View>
      </ScrollView>

      <DiscoverSheet
        visible={discover.visible}
        initialFilter={discover.filter}
        instruments={INSTRUMENTS}
        prices={prices}
        heldIds={heldIds}
        onClose={() => setDiscover((d) => ({ ...d, visible: false }))}
        onSelect={(inst) => handleDiscoverSelect(inst.id)}
      />

      <TradeSheet
        intent={tradeIntent}
        instrument={tradeInstrument}
        price={tradeLive?.price ?? 0}
        dayChangePct={tradeLive?.dayChangePct ?? 0}
        holding={tradeIntent ? holdings.find((h) => h.instrumentId === tradeIntent.instrumentId) : undefined}
        activeSip={tradeIntent ? sips.find((s) => s.instrumentId === tradeIntent.instrumentId) : undefined}
        onClose={() => setTradeIntent(null)}
        onExecute={executeOrder}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
    marginTop: 1,
  },
  searchBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 120,
  },
  section: {
    marginTop: 24,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  quickItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: Colors.surfaceSubtle,
    gap: 8,
  },
  quickIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
});
