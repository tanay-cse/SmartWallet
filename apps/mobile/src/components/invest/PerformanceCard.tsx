import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors } from '../../theme/colors';
import { ChartRange } from '../../types/invest';
import {
  buildSeriesLabels,
  formatINR,
  formatPct,
  formatSignedINR,
  seriesBetween,
} from '../../utils/invest';
import { toneFor } from './InvestPrimitives';
import { LineChart } from './LineChart';

const RANGES: Exclude<ChartRange, '1D'>[] = ['1W', '1M', '3M', '1Y', 'ALL'];

const RANGE_CAPTION: Record<Exclude<ChartRange, '1D'>, string> = {
  '1W': 'past week',
  '1M': 'past month',
  '3M': 'past 3 months',
  '1Y': 'past year',
  ALL: 'since first investment',
};

/** Simulated growth of the whole portfolio over each window */
const RANGE_GROWTH: Record<Exclude<ChartRange, '1D'>, number> = {
  '1W': 1.42,
  '1M': 3.61,
  '3M': 5.94,
  '1Y': 17.2,
  ALL: 0,
};

const RANGE_POINTS: Record<Exclude<ChartRange, '1D'>, number> = {
  '1W': 35,
  '1M': 30,
  '3M': 45,
  '1Y': 52,
  ALL: 60,
};

type PerformanceCardProps = {
  currentValue: number;
  investedValue: number;
  hidden: boolean;
};

export function PerformanceCard({ currentValue, investedValue, hidden }: PerformanceCardProps) {
  const [range, setRange] = useState<Exclude<ChartRange, '1D'>>('1M');
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);

  const series = useMemo(() => {
    const count = RANGE_POINTS[range];
    const start =
      range === 'ALL' ? investedValue * 0.36 : currentValue / (1 + RANGE_GROWTH[range] / 100);
    const vol = range === 'ALL' ? 0.022 : range === '1Y' ? 0.012 : 0.0065;
    return seriesBetween(400 + range.charCodeAt(0) + range.length * 17, count, start, currentValue, vol);
  }, [range, currentValue, investedValue]);

  const labels = useMemo(() => buildSeriesLabels(range, series.length), [range, series.length]);

  // For "ALL" the honest number is total returns (value − money put in), not start-to-end delta.
  const rangeDelta = range === 'ALL' ? currentValue - investedValue : currentValue - series[0];
  const rangeBase = range === 'ALL' ? investedValue : series[0];
  const rangePct = rangeBase > 0 ? (rangeDelta / rangeBase) * 100 : 0;

  const scrubbing = scrubIndex !== null && scrubIndex < series.length;
  const color = toneFor(rangeDelta);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Performance</Text>
          {scrubbing ? (
            <View style={styles.readoutRow}>
              <Text style={styles.readoutValue}>
                {hidden ? '₹ ••••••' : formatINR(series[scrubIndex], 0)}
              </Text>
              <Text style={styles.readoutLabel}>{labels[scrubIndex]}</Text>
            </View>
          ) : (
            <View style={styles.readoutRow}>
              <Text style={[styles.readoutDelta, { color }]}>
                {hidden ? '••••' : formatSignedINR(rangeDelta, 0)} ({formatPct(rangePct)})
              </Text>
              <Text style={styles.readoutLabel}>{RANGE_CAPTION[range]}</Text>
            </View>
          )}
        </View>
      </View>

      <LineChart
        data={series}
        height={150}
        color={color}
        gradientId="portfolioPerfGrad"
        onScrub={setScrubIndex}
      />

      <View style={styles.rangeSelector}>
        {RANGES.map((r) => {
          const isActive = r === range;
          return (
            <TouchableOpacity
              key={r}
              style={[styles.rangeTab, isActive && styles.rangeTabActive]}
              onPress={() => setRange(r)}
              activeOpacity={0.7}
            >
              <Text style={[styles.rangeText, isActive && styles.rangeTextActive]}>{r}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.hint}>Press and drag on the chart to inspect any day</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  readoutRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
    minHeight: 20,
  },
  readoutValue: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  readoutDelta: {
    fontSize: 13.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  readoutLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  rangeSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: Colors.background,
    borderRadius: 14,
    padding: 3,
    marginTop: 8,
  },
  rangeTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 11,
  },
  rangeTabActive: {
    backgroundColor: Colors.forestGreen,
  },
  rangeText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  rangeTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  hint: {
    fontSize: 10.5,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 8,
    fontWeight: '500',
  },
});
