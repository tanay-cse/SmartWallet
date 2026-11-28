import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { EyeIcon, EyeOffIcon } from '../icons/TabIcon';
import { formatINR, formatPct, formatSignedINR } from '../../utils/invest';
import { toneFor } from './InvestPrimitives';
import { TriangleDownIcon, TriangleUpIcon } from './InvestIcons';

type PortfolioHeroCardProps = {
  currentValue: number;
  investedValue: number;
  dayChange: number;
  dayChangePct: number;
  xirr: number | null;
  hidden: boolean;
  onToggleHidden: () => void;
};

function LiveDot() {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.liveDotWrap}>
      <Animated.View
        style={[
          styles.liveDotHalo,
          {
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }],
          },
        ]}
      />
      <View style={styles.liveDot} />
    </View>
  );
}

export function PortfolioHeroCard({
  currentValue,
  investedValue,
  dayChange,
  dayChangePct,
  xirr,
  hidden,
  onToggleHidden,
}: PortfolioHeroCardProps) {
  const totalReturns = currentValue - investedValue;
  const totalReturnsPct = investedValue > 0 ? (totalReturns / investedValue) * 100 : 0;
  const mask = (s: string) => (hidden ? '₹ ••••••' : s);
  const dayTone = toneFor(dayChange, true);
  const returnsTone = toneFor(totalReturns, true);

  return (
    <View style={styles.card}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="portfolioHeroGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#022C22" />
            <Stop offset="55%" stopColor="#064E3B" />
            <Stop offset="100%" stopColor="#047857" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" rx="22" fill="url(#portfolioHeroGrad)" />
        <Circle cx="88%" cy="18%" r="80" fill="#FFFFFF" fillOpacity="0.045" />
        <Circle cx="98%" cy="88%" r="60" fill="#FFFFFF" fillOpacity="0.035" />
        <Circle cx="6%" cy="105%" r="46" fill="#FFFFFF" fillOpacity="0.03" />
      </Svg>

      <View style={styles.inner}>
        <View style={styles.topRow}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>PORTFOLIO VALUE</Text>
            <TouchableOpacity
              onPress={onToggleHidden}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              activeOpacity={0.7}
              accessibilityLabel={hidden ? 'Show portfolio values' : 'Hide portfolio values'}
            >
              {hidden ? (
                <EyeOffIcon size={15} color="rgba(255,255,255,0.7)" />
              ) : (
                <EyeIcon size={15} color="rgba(255,255,255,0.7)" />
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.livePill}>
            <LiveDot />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
        </View>

        <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
          {mask(formatINR(currentValue))}
        </Text>

        <View style={styles.dayPill}>
          {dayChange >= 0 ? (
            <TriangleUpIcon size={8} color={dayTone} />
          ) : (
            <TriangleDownIcon size={8} color={dayTone} />
          )}
          <Text style={[styles.dayPillText, { color: dayTone }]}>
            {hidden ? '••••' : formatSignedINR(dayChange)} ({formatPct(dayChangePct)})
          </Text>
          <Text style={styles.dayPillSuffix}>today</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.statsRow}>
          <View style={styles.statCol}>
            <Text style={styles.statLabel}>Invested</Text>
            <Text style={styles.statValue}>{mask(formatINR(investedValue, 0))}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCol}>
            <Text style={styles.statLabel}>Total returns</Text>
            <Text style={[styles.statValue, { color: returnsTone }]}>
              {hidden ? '••••' : formatSignedINR(totalReturns, 0)}
            </Text>
            <Text style={[styles.statSub, { color: returnsTone }]}>{formatPct(totalReturnsPct)}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCol}>
            <Text style={styles.statLabel}>XIRR</Text>
            <Text style={[styles.statValue, { color: toneFor(xirr ?? 0, true) }]}>
              {xirr === null ? '—' : `${(xirr * 100).toFixed(1)}%`}
            </Text>
            <Text style={styles.statSub}>annualised</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#064E3B',
    shadowColor: '#022C22',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 8,
  },
  inner: {
    padding: 18,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.7)',
    letterSpacing: 1,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  liveText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#A7F3D0',
    letterSpacing: 1,
  },
  liveDotWrap: {
    width: 7,
    height: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#34D399',
  },
  liveDotHalo: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#34D399',
  },
  value: {
    fontSize: 34,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -1,
    marginTop: 8,
    fontVariant: ['tabular-nums'],
  },
  dayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  dayPillText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dayPillSuffix: {
    fontSize: 11,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.6)',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginTop: 16,
    marginBottom: 14,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  statCol: {
    flex: 1,
  },
  statDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginHorizontal: 12,
  },
  statLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
  },
  statSub: {
    fontSize: 10.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.55)',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
});
