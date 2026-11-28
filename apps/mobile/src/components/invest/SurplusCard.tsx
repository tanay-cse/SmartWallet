import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors } from '../../theme/colors';
import { Instrument } from '../../types/invest';
import { formatINR } from '../../utils/invest';
import { ChevronRightIcon } from '../icons/BudgetIcons';
import { SparklesIcon } from '../icons/VaultIcons';
import { AssetLogo } from './InvestPrimitives';

export type SurplusRow = {
  instrument: Instrument;
  amount: number;
  share: number;
  reason: string;
};

type SurplusCardProps = {
  surplus: number;
  savingsRate: number;
  rows: SurplusRow[];
  onInvest: (row: SurplusRow) => void;
  onOpenBudget: () => void;
};

/**
 * Closed-loop budgeting: last month's unspent budget becomes a concrete,
 * one-tap investment suggestion (Budget Tracker → Portfolio module).
 */
export function SurplusCard({ surplus, savingsRate, rows, onInvest, onOpenBudget }: SurplusCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.iconWrap}>
          <SparklesIcon size={16} color={Colors.forestGreen} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>SMART SURPLUS</Text>
          <Text style={styles.title}>
            You have {formatINR(surplus, 0)} left over this month
          </Text>
        </View>
      </View>

      <Text style={styles.body}>
        You saved {savingsRate}% of your income. Here's how SmartWallet suggests putting it to work:
      </Text>

      <View style={styles.list}>
        {rows.map((row, idx) => (
          <TouchableOpacity
            key={row.instrument.id}
            style={[styles.row, idx < rows.length - 1 && styles.rowBorder]}
            onPress={() => onInvest(row)}
            activeOpacity={0.75}
          >
            <AssetLogo instrument={row.instrument} size={34} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {row.instrument.name}
              </Text>
              <Text style={styles.rowSub}>
                {Math.round(row.share * 100)}% · {row.reason}
              </Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.rowAmount}>{formatINR(row.amount, 0)}</Text>
              <View style={styles.investChip}>
                <Text style={styles.investChipText}>Invest</Text>
                <ChevronRightIcon size={11} color={Colors.forestGreen} />
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity onPress={onOpenBudget} activeOpacity={0.7} style={styles.footerLink}>
        <Text style={styles.footerLinkText}>View budget breakdown</Text>
        <ChevronRightIcon size={13} color={Colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.forestGreenLight,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.forestGreenBorder,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.forestGreen,
    letterSpacing: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
    marginTop: 2,
  },
  body: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.slateLight,
    marginTop: 10,
  },
  list: {
    marginTop: 12,
    backgroundColor: Colors.background,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  rowTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  rowSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 3,
  },
  rowAmount: {
    fontSize: 13.5,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  investChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  investChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.forestGreen,
  },
  footerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 12,
  },
  footerLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
});
