import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors } from '../../theme/colors';
import { AssetClass, Holding, Instrument } from '../../types/invest';
import { formatINR, formatPct, formatQuantity, formatSignedINR } from '../../utils/invest';
import { AssetLogo, SectionHeader, toneFor } from './InvestPrimitives';

export type HoldingFilter = 'all' | AssetClass;

export type HoldingRowData = {
  instrument: Instrument;
  holding: Holding;
  price: number;
  dayChangePct: number;
};

const FILTERS: { key: HoldingFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'stock', label: 'Stocks' },
  { key: 'mf', label: 'Funds' },
  { key: 'gold', label: 'Gold & Silver' },
];

type HoldingsSectionProps = {
  rows: HoldingRowData[];
  filter: HoldingFilter;
  onChangeFilter: (f: HoldingFilter) => void;
  onSelect: (row: HoldingRowData) => void;
  hidden: boolean;
};

export function HoldingsSection({ rows, filter, onChangeFilter, onSelect, hidden }: HoldingsSectionProps) {
  const filtered = filter === 'all' ? rows : rows.filter((r) => r.instrument.assetClass === filter);
  const sorted = [...filtered].sort(
    (a, b) => b.holding.quantity * b.price - a.holding.quantity * a.price
  );

  const current = sorted.reduce((s, r) => s + r.holding.quantity * r.price, 0);
  const invested = sorted.reduce((s, r) => s + r.holding.quantity * r.holding.avgPrice, 0);
  const pnl = current - invested;
  const pnlPct = invested > 0 ? (pnl / invested) * 100 : 0;

  return (
    <View>
      <SectionHeader title="Your Holdings" subtitle={`${rows.length} investments`} />

      <View style={styles.filterTrack}>
        {FILTERS.map((f) => {
          const active = f.key === filter;
          return (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterBtn, active && styles.filterBtnActive]}
              onPress={() => onChangeFilter(f.key)}
              activeOpacity={0.8}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{f.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.summaryRow}>
        <View>
          <Text style={styles.summaryLabel}>Current value</Text>
          <Text style={styles.summaryValue}>{hidden ? '₹ ••••' : formatINR(current, 0)}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.summaryLabel}>Overall P&L</Text>
          <Text style={[styles.summaryValue, { color: toneFor(pnl) }]}>
            {hidden ? '••••' : formatSignedINR(pnl, 0)}{' '}
            <Text style={styles.summaryPct}>({formatPct(pnlPct)})</Text>
          </Text>
        </View>
      </View>

      <View style={styles.list}>
        {sorted.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Nothing here yet</Text>
            <Text style={styles.emptySub}>Use Discover to make your first investment.</Text>
          </View>
        ) : (
          sorted.map((row, idx) => {
            const { instrument, holding, price, dayChangePct } = row;
            const value = holding.quantity * price;
            const cost = holding.quantity * holding.avgPrice;
            const gain = value - cost;
            const gainPct = cost > 0 ? (gain / cost) * 100 : 0;
            const tone = toneFor(gain);
            return (
              <TouchableOpacity
                key={instrument.id}
                style={[styles.row, idx < sorted.length - 1 && styles.rowBorder]}
                onPress={() => onSelect(row)}
                activeOpacity={0.7}
              >
                <AssetLogo instrument={instrument} size={40} />
                <View style={styles.rowMid}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {instrument.assetClass === 'stock' ? instrument.symbol : instrument.name}
                  </Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {formatQuantity(holding.quantity, instrument.unit)} · Avg {formatINR(holding.avgPrice)}
                  </Text>
                  <View style={styles.ltpRow}>
                    <Text style={styles.ltpText}>
                      {instrument.assetClass === 'mf' ? 'NAV' : 'LTP'} {formatINR(price)}
                    </Text>
                    <Text style={[styles.ltpChange, { color: toneFor(dayChangePct) }]}>
                      {formatPct(dayChangePct)}
                    </Text>
                  </View>
                </View>
                <View style={styles.rowRight}>
                  <Text style={styles.rowValue}>{hidden ? '₹ ••••' : formatINR(value)}</Text>
                  <Text style={[styles.rowGain, { color: tone }]}>
                    {hidden ? '••••' : formatSignedINR(gain)}
                  </Text>
                  <View
                    style={[
                      styles.gainPill,
                      { backgroundColor: gain >= 0 ? Colors.forestGreenSubtle : '#F1F5F9' },
                    ]}
                  >
                    <Text style={[styles.gainPillText, { color: tone }]}>
                      {gain >= 0 ? '↗' : '↘'} {Math.abs(gainPct).toFixed(2)}%
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  filterTrack: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 24,
    padding: 3,
    alignSelf: 'flex-start',
    marginBottom: 14,
  },
  filterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  filterBtnActive: {
    backgroundColor: Colors.background,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  filterText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  filterTextActive: {
    color: Colors.textPrimary,
    fontWeight: '700',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  summaryLabel: {
    fontSize: 11.5,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  summaryPct: {
    fontSize: 12,
    fontWeight: '700',
  },
  list: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  rowMid: {
    flex: 1,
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
  ltpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  ltpText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  ltpChange: {
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rowRight: {
    alignItems: 'flex-end',
  },
  rowValue: {
    fontSize: 13.5,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  rowGain: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  gainPill: {
    marginTop: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  gainPillText: {
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  empty: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  emptySub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 4,
  },
});
