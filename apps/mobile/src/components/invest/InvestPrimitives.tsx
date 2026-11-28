import React, { useMemo } from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { Colors } from '../../theme/colors';
import { Instrument } from '../../types/invest';
import { formatPct } from '../../utils/invest';
import { TriangleDownIcon, TriangleUpIcon } from './InvestIcons';

// ==========================================
// Semantic tones (gains = forest green, losses = neutral slate — no red)
// ==========================================

export const GainTone = {
  up: Colors.forestGreen,
  upBg: Colors.forestGreenSubtle,
  down: Colors.slateExpense,
  downBg: '#F1F5F9',
  upOnDark: '#6EE7B7',
  downOnDark: '#CBD5E1',
};

export function toneFor(value: number, onDark = false) {
  const up = value >= 0;
  if (onDark) return up ? GainTone.upOnDark : GainTone.downOnDark;
  return up ? GainTone.up : GainTone.down;
}

// ==========================================
// Asset logo badge
// ==========================================

export function AssetLogo({
  instrument,
  size = 40,
  style,
}: {
  instrument: Pick<Instrument, 'logoText' | 'logoColor'>;
  size?: number;
  style?: ViewStyle;
}) {
  const fontSize = instrument.logoText.length > 4 ? size * 0.22 : size * 0.27;
  return (
    <View
      style={[
        styles.logo,
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: instrument.logoColor,
        },
        style,
      ]}
    >
      <Text style={[styles.logoText, { fontSize }]} numberOfLines={1}>
        {instrument.logoText}
      </Text>
    </View>
  );
}

// ==========================================
// Change indicators
// ==========================================

export function ChangeText({
  pct,
  prefix,
  size = 12,
  onDark = false,
  showArrow = true,
}: {
  pct: number;
  prefix?: string;
  size?: number;
  onDark?: boolean;
  showArrow?: boolean;
}) {
  const color = toneFor(pct, onDark);
  return (
    <View style={styles.changeRow}>
      {showArrow &&
        (pct >= 0 ? (
          <TriangleUpIcon size={size * 0.62} color={color} />
        ) : (
          <TriangleDownIcon size={size * 0.62} color={color} />
        ))}
      <Text style={[styles.changeText, { color, fontSize: size }]}>
        {prefix ? `${prefix} ` : ''}
        {prefix ? `(${formatPct(pct)})` : formatPct(pct)}
      </Text>
    </View>
  );
}

export function ChangePill({ pct, compact = false }: { pct: number; compact?: boolean }) {
  const up = pct >= 0;
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: up ? GainTone.upBg : GainTone.downBg },
        compact && styles.pillCompact,
      ]}
    >
      <Text style={[styles.pillText, { color: up ? GainTone.up : GainTone.down }]}>
        {up ? '↗' : '↘'} {Math.abs(pct).toFixed(2)}%
      </Text>
    </View>
  );
}

// ==========================================
// Sparkline
// ==========================================

export function Sparkline({
  data,
  width = 64,
  height = 24,
  color,
  gradientId,
  strokeWidth = 1.6,
}: {
  data: number[];
  width?: number;
  height?: number;
  color?: string;
  gradientId?: string;
  strokeWidth?: number;
}) {
  const { line, area } = useMemo(() => {
    if (data.length < 2) return { line: '', area: '' };
    const min = Math.min(...data);
    const max = Math.max(...data);
    const span = max - min || 1;
    const pad = strokeWidth + 1;
    const pts = data.map((v, i) => ({
      x: (i / (data.length - 1)) * width,
      y: pad + (1 - (v - min) / span) * (height - pad * 2),
    }));
    let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
    for (let i = 1; i < pts.length; i++) {
      d += ` L ${pts[i].x.toFixed(2)} ${pts[i].y.toFixed(2)}`;
    }
    return { line: d, area: `${d} L ${width} ${height} L 0 ${height} Z` };
  }, [data, width, height, strokeWidth]);

  const resolved = color ?? toneFor(data[data.length - 1] - data[0]);

  return (
    <Svg width={width} height={height}>
      {gradientId && (
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={resolved} stopOpacity="0.18" />
            <Stop offset="100%" stopColor={resolved} stopOpacity="0" />
          </LinearGradient>
        </Defs>
      )}
      {gradientId && <Path d={area} fill={`url(#${gradientId})`} />}
      <Path
        d={line}
        stroke={resolved}
        strokeWidth={strokeWidth}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// ==========================================
// Section header (matches Home/Budget sections)
// ==========================================

export function SectionHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  logo: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  changeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  changeText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  pillCompact: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pillText: {
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
    marginTop: 2,
  },
});
