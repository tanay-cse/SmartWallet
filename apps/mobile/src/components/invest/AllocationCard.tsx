import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors } from '../../theme/colors';
import { AllocationBucket } from '../../types/invest';
import { formatINR } from '../../utils/invest';
import { CheckIcon } from '../icons/BudgetIcons';
import { RebalanceIcon } from './InvestIcons';
import { SectionHeader } from './InvestPrimitives';

export type AllocationSlice = {
  key: string;
  label: string;
  value: number;
  color: string;
};

export type RebalanceSuggestion = {
  bucket: AllocationBucket;
  amount: number;
  instrumentName: string;
};

type AllocationCardProps = {
  slices: AllocationSlice[];
  total: number;
  buckets: Record<AllocationBucket, number>;
  targets: Record<AllocationBucket, number>;
  profile: string;
  suggestion: RebalanceSuggestion | null;
  hidden: boolean;
  onRebalance: () => void;
};

const BUCKET_LABEL: Record<AllocationBucket, string> = {
  equity: 'Equity',
  debt: 'Debt & Liquid',
  commodities: 'Gold & Silver',
};

const BUCKET_COLOR: Record<AllocationBucket, string> = {
  equity: Colors.forestGreen,
  debt: Colors.navyBlue,
  commodities: '#B45309',
};

export function AllocationCard({
  slices,
  total,
  buckets,
  targets,
  profile,
  suggestion,
  hidden,
  onRebalance,
}: AllocationCardProps) {
  const visibleSlices = slices.filter((s) => s.value > 0);

  return (
    <View>
      <SectionHeader
        title="Asset Allocation"
        subtitle="Across stocks, funds & metals"
        right={
          <View style={styles.profilePill}>
            <Text style={styles.profilePillText}>{profile} profile</Text>
          </View>
        }
      />

      <View style={styles.card}>
        {/* Stacked allocation bar */}
        <View style={styles.stackedBar}>
          {visibleSlices.map((s, i) => (
            <View
              key={s.key}
              style={{
                flex: s.value,
                backgroundColor: s.color,
                marginLeft: i === 0 ? 0 : 2,
              }}
            />
          ))}
        </View>

        {/* Legend */}
        <View style={styles.legendGrid}>
          {visibleSlices.map((s) => {
            const pct = total > 0 ? (s.value / total) * 100 : 0;
            return (
              <View key={s.key} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: s.color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.legendLabel} numberOfLines={1}>
                    {s.label}
                  </Text>
                  <Text style={styles.legendValue}>
                    {pct.toFixed(1)}%
                    <Text style={styles.legendAmount}>
                      {'  '}
                      {hidden ? '••••' : formatINR(s.value, 0)}
                    </Text>
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.divider} />

        {/* Current vs target */}
        <Text style={styles.subheading}>Current vs target</Text>
        {(Object.keys(BUCKET_LABEL) as AllocationBucket[]).map((bucket) => {
          const current = total > 0 ? (buckets[bucket] / total) * 100 : 0;
          const target = targets[bucket];
          const drift = current - target;
          return (
            <View key={bucket} style={styles.targetRow}>
              <Text style={styles.targetLabel}>{BUCKET_LABEL[bucket]}</Text>
              <View style={styles.targetTrack}>
                <View
                  style={[
                    styles.targetFill,
                    { width: `${Math.min(100, current)}%`, backgroundColor: BUCKET_COLOR[bucket] },
                  ]}
                />
                <View style={[styles.targetMarker, { left: `${target}%` }]} />
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.targetDrift,
                  Math.abs(drift) > 5 ? styles.targetDriftWarn : null,
                ]}
              >
                {current.toFixed(0)}% / {target}%
              </Text>
            </View>
          );
        })}

        {/* Rebalancing insight */}
        {suggestion ? (
          <View style={styles.insightBox}>
            <View style={styles.insightIcon}>
              <RebalanceIcon size={16} color={Colors.navyBlue} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.insightTitle}>Rebalancing suggestion</Text>
              <Text style={styles.insightBody}>
                Your {BUCKET_LABEL[suggestion.bucket].toLowerCase()} allocation is below target.
                Adding {hidden ? 'funds' : formatINR(suggestion.amount, 0)} to {suggestion.instrumentName}{' '}
                brings it back in line.
              </Text>
              <TouchableOpacity style={styles.insightBtn} onPress={onRebalance} activeOpacity={0.85}>
                <Text style={styles.insightBtnText}>Rebalance now</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={[styles.insightBox, styles.insightBoxOk]}>
            <View style={[styles.insightIcon, { backgroundColor: Colors.forestGreenSubtle }]}>
              <CheckIcon size={14} color={Colors.forestGreen} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.insightTitle}>Portfolio is balanced</Text>
              <Text style={styles.insightBody}>
                Every asset class is within 5% of your {profile.toLowerCase()} target.
              </Text>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 18,
    padding: 16,
  },
  profilePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: Colors.navyBlueSubtle,
  },
  profilePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.navyBlue,
  },
  stackedBar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
  },
  legendGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 14,
    rowGap: 12,
  },
  legendItem: {
    width: '50%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingRight: 8,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 4,
  },
  legendLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  legendValue: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  legendAmount: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderSubtle,
    marginVertical: 16,
  },
  subheading: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  targetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 10,
  },
  targetLabel: {
    width: 88,
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  targetTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.borderSubtle,
    overflow: 'visible',
  },
  targetFill: {
    height: 6,
    borderRadius: 3,
  },
  targetMarker: {
    position: 'absolute',
    top: -3,
    width: 2,
    height: 12,
    marginLeft: -1,
    borderRadius: 1,
    backgroundColor: Colors.textPrimary,
  },
  targetDrift: {
    width: 78,
    textAlign: 'right',
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  targetDriftWarn: {
    color: Colors.warning,
  },
  insightBox: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
    padding: 14,
    borderRadius: 14,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  insightBoxOk: {
    borderColor: Colors.forestGreenBorder,
  },
  insightIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.navyBlueSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insightTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  insightBody: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textSecondary,
    marginTop: 3,
  },
  insightBtn: {
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: Colors.navyBlue,
  },
  insightBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
