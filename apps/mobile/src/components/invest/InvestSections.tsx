import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors } from '../../theme/colors';
import { Instrument, InvestOrder, MarketIndex, Sip } from '../../types/invest';
import {
  buildInstrumentSeries,
  formatINR,
  formatPct,
  formatQuantity,
  formatRelativeDate,
  formatShortDate,
  nextSipDate,
  ordinal,
  seriesBetween,
} from '../../utils/invest';
import { ChevronRightIcon, PlusIcon, ShieldCheckIcon } from '../icons/BudgetIcons';
import {
  BestSipFundsIcon,
  BuyGoldIcon,
  BuySilverIcon,
  ChotiSipIcon,
  DailyGoldIcon,
  DailySilverIcon,
  DailySipIcon,
  HighGrowthFundsIcon,
} from '../pay/PayIcons';
import { PlaneIcon, RepeatIcon } from './InvestIcons';
import { AssetLogo, ChangePill, SectionHeader, Sparkline, toneFor } from './InvestPrimitives';

// ==========================================
// MARKET INDICES STRIP
// ==========================================

export function IndicesStrip({ indices }: { indices: MarketIndex[] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.indicesContent}
      style={styles.indicesScroll}
    >
      {indices.map((idx) => {
        const series = seriesBetween(idx.seed, 32, idx.value / (1 + idx.changePct / 100), idx.value, 0.002);
        return (
          <View key={idx.id} style={styles.indexCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.indexName}>{idx.name}</Text>
              <Text style={styles.indexValue}>
                {idx.value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </Text>
              <Text style={[styles.indexChange, { color: toneFor(idx.changePct) }]}>
                {formatPct(idx.changePct)}
              </Text>
            </View>
            <Sparkline data={series} width={46} height={28} />
          </View>
        );
      })}
    </ScrollView>
  );
}

// ==========================================
// ACTIVE SIPs
// ==========================================

type SipSectionProps = {
  sips: Sip[];
  instruments: Record<string, Instrument>;
  onSelect: (sip: Sip) => void;
  onStartNew: () => void;
  onTogglePause: (sip: Sip) => void;
};

export function SipSection({ sips, instruments, onSelect, onStartNew, onTogglePause }: SipSectionProps) {
  const monthly = sips.filter((s) => s.status === 'ACTIVE').reduce((sum, s) => sum + s.amount, 0);
  const upcoming = sips
    .filter((s) => s.status === 'ACTIVE')
    .map((s) => ({ sip: s, date: nextSipDate(s.dayOfMonth) }))
    .sort((a, b) => a.date.getTime() - b.date.getTime())[0];

  return (
    <View>
      <SectionHeader
        title="Active SIPs"
        subtitle={`${formatINR(monthly, 0)} invested every month`}
        right={
          <View style={styles.sipBadge}>
            <RepeatIcon size={13} color={Colors.navyBlue} />
            <Text style={styles.sipBadgeText}>Auto-debit</Text>
          </View>
        }
      />

      {upcoming && (
        <View style={styles.nextDebit}>
          <Text style={styles.nextDebitLabel}>Next debit</Text>
          <Text style={styles.nextDebitValue}>
            {formatINR(upcoming.sip.amount, 0)} on {formatShortDate(upcoming.date.getTime())} ·{' '}
            {instruments[upcoming.sip.instrumentId]?.name}
          </Text>
        </View>
      )}

      <View style={styles.listCard}>
        {sips.map((sip, idx) => {
          const inst = instruments[sip.instrumentId];
          if (!inst) return null;
          const paused = sip.status === 'PAUSED';
          return (
            <TouchableOpacity
              key={sip.id}
              style={[styles.sipRow, idx < sips.length - 1 && styles.rowBorder]}
              onPress={() => onSelect(sip)}
              activeOpacity={0.7}
            >
              <AssetLogo instrument={inst} size={38} style={paused ? { opacity: 0.45 } : undefined} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, paused && styles.mutedText]} numberOfLines={1}>
                  {inst.name}
                </Text>
                <Text style={styles.rowSub}>
                  {formatINR(sip.amount, 0)} · {ordinal(sip.dayOfMonth)} of every month
                </Text>
                <Text style={styles.sipPaid}>{sip.installmentsPaid} instalments paid</Text>
              </View>
              <TouchableOpacity
                onPress={() => onTogglePause(sip)}
                style={[styles.sipStatus, paused ? styles.sipStatusPaused : styles.sipStatusActive]}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.sipStatusText,
                    { color: paused ? Colors.warning : Colors.forestGreen },
                  ]}
                >
                  {paused ? 'PAUSED' : `NEXT ${formatShortDate(nextSipDate(sip.dayOfMonth).getTime()).toUpperCase()}`}
                </Text>
              </TouchableOpacity>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity style={styles.newSipBtn} onPress={onStartNew} activeOpacity={0.75}>
          <View style={styles.newSipIcon}>
            <PlusIcon size={15} color={Colors.forestGreen} />
          </View>
          <Text style={styles.newSipText}>Start a new SIP</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.footnote}>Tap a status chip to pause or resume a SIP.</Text>
    </View>
  );
}

// ==========================================
// MARKET MOVERS
// ==========================================

type MoversTab = 'gainers' | 'losers' | 'funds';

type MoversSectionProps = {
  instruments: Instrument[];
  prices: Record<string, { price: number; dayChangePct: number }>;
  onSelect: (inst: Instrument) => void;
  onSeeAll: () => void;
};

export function MoversSection({ instruments, prices, onSelect, onSeeAll }: MoversSectionProps) {
  const [tab, setTab] = useState<MoversTab>('gainers');

  const list = useMemo(() => {
    const withLive = instruments.map((i) => ({
      inst: i,
      price: prices[i.id]?.price ?? i.price,
      pct: prices[i.id]?.dayChangePct ?? i.dayChangePct,
    }));
    if (tab === 'funds') {
      return withLive
        .filter((x) => x.inst.assetClass === 'mf' && x.inst.fundType !== 'debt')
        .sort((a, b) => (b.inst.returns3y ?? 0) - (a.inst.returns3y ?? 0));
    }
    const stocks = withLive.filter((x) => x.inst.assetClass === 'stock');
    return tab === 'gainers'
      ? stocks.filter((x) => x.pct >= 0).sort((a, b) => b.pct - a.pct).slice(0, 6)
      : stocks.filter((x) => x.pct < 0).sort((a, b) => a.pct - b.pct).slice(0, 6);
  }, [instruments, prices, tab]);

  const tabs: { key: MoversTab; label: string }[] = [
    { key: 'gainers', label: 'Top gainers' },
    { key: 'losers', label: 'Top losers' },
    { key: 'funds', label: 'Popular funds' },
  ];

  return (
    <View>
      <SectionHeader
        title="Discover"
        subtitle="Markets today"
        right={
          <TouchableOpacity onPress={onSeeAll} activeOpacity={0.7}>
            <Text style={styles.seeAll}>See all</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.moverTabs}>
        {tabs.map((t) => {
          const active = t.key === tab;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.moverTab, active && styles.moverTabActive]}
              onPress={() => setTab(t.key)}
              activeOpacity={0.8}
            >
              <Text style={[styles.moverTabText, active && styles.moverTabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.moversScroll}
        contentContainerStyle={styles.moversContent}
      >
        {list.map(({ inst, price, pct }) => {
          const series = buildInstrumentSeries(inst, price, pct, inst.assetClass === 'mf' ? '1Y' : '1D');
          return (
            <TouchableOpacity
              key={inst.id}
              style={styles.moverCard}
              onPress={() => onSelect(inst)}
              activeOpacity={0.8}
            >
              <View style={styles.moverTop}>
                <AssetLogo instrument={inst} size={32} />
                {inst.assetClass === 'mf' ? (
                  <View style={styles.returnsPill}>
                    <Text style={styles.returnsPillText}>{inst.returns3y?.toFixed(1)}% 3Y</Text>
                  </View>
                ) : (
                  <ChangePill pct={pct} compact />
                )}
              </View>
              <Text style={styles.moverName} numberOfLines={2}>
                {inst.assetClass === 'stock' ? inst.symbol : inst.name}
              </Text>
              <Text style={styles.moverSub} numberOfLines={1}>
                {inst.category}
              </Text>
              <View style={styles.moverSpark}>
                <Sparkline data={series} width={124} height={30} gradientId={`mv-${inst.id}`} />
              </View>
              <Text style={styles.moverPrice}>
                {inst.assetClass === 'mf' ? 'NAV ' : ''}
                {formatINR(price)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ==========================================
// EXPLORE GRID — links to existing investment screens
// ==========================================

const EXPLORE_ITEMS: { id: string; title: string; route: string; Icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'best_sip', title: 'Best SIP\nFunds', route: 'BestSipFunds', Icon: BestSipFundsIcon },
  { id: 'choti_sip', title: 'Choti\nSIP', route: 'ChotiSip', Icon: ChotiSipIcon },
  { id: 'high_growth', title: 'High Growth\nFunds', route: 'HighGrowthFunds', Icon: HighGrowthFundsIcon },
  { id: 'daily_sip', title: 'Daily\nSIP', route: 'DailySip', Icon: DailySipIcon },
  { id: 'buy_gold', title: 'Buy\nGold', route: 'BuyGold', Icon: BuyGoldIcon },
  { id: 'daily_gold', title: 'Daily\nGold', route: 'DailyGold', Icon: DailyGoldIcon },
  { id: 'buy_silver', title: 'Buy\nSilver', route: 'BuySilver', Icon: BuySilverIcon },
  { id: 'daily_silver', title: 'Daily\nSilver', route: 'DailySilver', Icon: DailySilverIcon },
];

export function ExploreGrid({ onNavigate }: { onNavigate: (route: string) => void }) {
  return (
    <View>
      <SectionHeader title="Explore More" subtitle="Curated funds, SIPs & metals" />
      <View style={styles.exploreCard}>
        {EXPLORE_ITEMS.map(({ id, title, route, Icon }) => (
          <TouchableOpacity
            key={id}
            style={styles.exploreItem}
            onPress={() => onNavigate(route)}
            activeOpacity={0.7}
          >
            <View style={styles.exploreIconCircle}>
              <Icon size={30} />
            </View>
            <Text style={styles.exploreLabel}>{title}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

// ==========================================
// TRAVEL FOREX (FEMA-compliant use case only)
// ==========================================

export function ForexCard({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.forexCard} onPress={onPress} activeOpacity={0.85}>
      <View style={styles.forexIcon}>
        <PlaneIcon size={20} color={Colors.navyBlue} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.forexTitle}>Travel Forex Card</Text>
        <Text style={styles.forexBody}>
          Load USD, EUR, GBP & 13 more currencies at near-interbank rates before you fly.
        </Text>
        <Text style={styles.forexRates}>
          USD ₹88.42{'  ·  '}EUR ₹102.15{'  ·  '}GBP ₹116.80
        </Text>
      </View>
      <ChevronRightIcon size={16} color={Colors.navyBlue} />
    </TouchableOpacity>
  );
}

// ==========================================
// RECENT ORDERS
// ==========================================

type RecentOrdersProps = {
  orders: InvestOrder[];
  instruments: Record<string, Instrument>;
  onSelect: (order: InvestOrder) => void;
};

export function RecentOrders({ orders, instruments, onSelect }: RecentOrdersProps) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? orders : orders.slice(0, 4);

  return (
    <View>
      <SectionHeader
        title="Recent Orders"
        subtitle="Executed via SEBI-registered broker"
        right={
          orders.length > 4 ? (
            <TouchableOpacity onPress={() => setExpanded((e) => !e)} activeOpacity={0.7}>
              <Text style={styles.seeAll}>{expanded ? 'Show less' : 'See all'}</Text>
            </TouchableOpacity>
          ) : undefined
        }
      />
      <View style={styles.listCard}>
        {visible.map((order, idx) => {
          const inst = instruments[order.instrumentId];
          if (!inst) return null;
          const isSip = order.kind === 'SIP';
          const sideLabel = isSip ? 'SIP' : order.side;
          const sideStyle =
            order.side === 'SELL'
              ? styles.sideSell
              : isSip
              ? styles.sideSip
              : styles.sideBuy;
          const sideTextColor =
            order.side === 'SELL' ? Colors.slateExpense : isSip ? Colors.navyBlue : Colors.forestGreen;
          const open = order.status === 'OPEN';
          return (
            <TouchableOpacity
              key={order.id}
              style={[styles.orderRow, idx < visible.length - 1 && styles.rowBorder]}
              onPress={() => onSelect(order)}
              activeOpacity={0.7}
            >
              <View style={[styles.sideBadge, sideStyle]}>
                <Text style={[styles.sideBadgeText, { color: sideTextColor }]}>{sideLabel}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {inst.assetClass === 'stock' ? inst.symbol : inst.name}
                </Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {formatQuantity(order.quantity, inst.unit)} @ {formatINR(order.price)} ·{' '}
                  {formatRelativeDate(order.time)}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.orderAmount}>{formatINR(order.amount)}</Text>
                <View style={[styles.statusPill, open ? styles.statusOpen : styles.statusDone]}>
                  <Text
                    style={[styles.statusText, { color: open ? Colors.warning : '#059669' }]}
                  >
                    {order.status}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

// ==========================================
// COMPLIANCE NOTE
// ==========================================

export function ComplianceNote() {
  return (
    <View style={styles.complianceBox}>
      <ShieldCheckIcon size={16} color={Colors.forestGreen} />
      <Text style={styles.complianceText}>
        Orders are routed through a SEBI-registered broker and an AMFI-registered MF platform (BSE StAR MF).
        SmartWallet never holds your securities or funds. Digital gold & silver are held in insured vaults.
        Investments are subject to market risks — read all scheme documents carefully.
        {'\n\n'}Sandbox mode: prices and orders are simulated.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Indices
  indicesScroll: {
    marginHorizontal: -20,
  },
  indicesContent: {
    paddingHorizontal: 20,
    gap: 10,
  },
  indexCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: 158,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: Colors.surfaceSubtle,
  },
  indexName: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.4,
  },
  indexValue: {
    fontSize: 13.5,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  indexChange: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },

  // Shared list
  listCard: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  rowTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  rowSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  mutedText: {
    color: Colors.textMuted,
  },
  seeAll: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.forestGreen,
  },

  // SIPs
  sipBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: Colors.navyBlueSubtle,
  },
  sipBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.navyBlue,
  },
  nextDebit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: Colors.navyBlueSubtle,
    marginBottom: 10,
  },
  nextDebitLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.navyBlue,
    letterSpacing: 0.3,
  },
  nextDebitValue: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.slateDark,
  },
  sipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  sipPaid: {
    fontSize: 10.5,
    color: Colors.textMuted,
    fontWeight: '600',
    marginTop: 3,
  },
  sipStatus: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  sipStatusActive: {
    backgroundColor: Colors.forestGreenLight,
    borderColor: Colors.forestGreenBorder,
  },
  sipStatusPaused: {
    backgroundColor: Colors.warningBg,
    borderColor: '#FDE68A',
  },
  sipStatusText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  newSipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginVertical: 10,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.forestGreenBorder,
    backgroundColor: Colors.background,
  },
  newSipIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.forestGreenSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newSipText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.forestGreen,
  },
  footnote: {
    fontSize: 10.5,
    color: Colors.textMuted,
    marginTop: 8,
    textAlign: 'center',
  },

  // Movers
  moverTabs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  moverTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.surfaceSubtle,
  },
  moverTabActive: {
    backgroundColor: Colors.textPrimary,
  },
  moverTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  moverTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  moversScroll: {
    marginHorizontal: -20,
  },
  moversContent: {
    paddingHorizontal: 20,
    gap: 12,
  },
  moverCard: {
    width: 152,
    padding: 14,
    borderRadius: 18,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  moverTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  moverName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 10,
    minHeight: 17,
  },
  moverSub: {
    fontSize: 10.5,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  moverSpark: {
    marginTop: 8,
  },
  moverPrice: {
    fontSize: 13.5,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  returnsPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: Colors.forestGreenSubtle,
  },
  returnsPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.forestGreen,
  },

  // Explore
  exploreCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 6,
    rowGap: 14,
  },
  exploreItem: {
    width: '25%',
    alignItems: 'center',
    gap: 6,
  },
  exploreIconCircle: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  exploreLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.textPrimary,
    textAlign: 'center',
    lineHeight: 13,
  },

  // Forex
  forexCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 18,
    backgroundColor: Colors.navyBlueSubtle,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  forexIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forexTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  forexBody: {
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.slateLight,
    marginTop: 2,
  },
  forexRates: {
    marginTop: 6,
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.navyBlue,
    fontVariant: ['tabular-nums'],
  },

  // Orders
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  sideBadge: {
    width: 42,
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: 'center',
  },
  sideBuy: {
    backgroundColor: Colors.forestGreenSubtle,
  },
  sideSell: {
    backgroundColor: '#E2E8F0',
  },
  sideSip: {
    backgroundColor: '#DBEAFE',
  },
  sideBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  orderAmount: {
    fontSize: 13.5,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  statusPill: {
    marginTop: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusDone: {
    backgroundColor: '#D1FAE5',
    borderColor: '#A7F3D0',
  },
  statusOpen: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  statusText: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },

  // Compliance
  complianceBox: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: Colors.surfaceSubtle,
  },
  complianceText: {
    flex: 1,
    fontSize: 10.5,
    lineHeight: 15,
    color: Colors.textSecondary,
  },
});
