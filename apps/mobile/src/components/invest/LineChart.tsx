import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, PanResponder, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { Colors } from '../../theme/colors';
import { toneFor } from './InvestPrimitives';

type LineChartProps = {
  data: number[];
  height?: number;
  color?: string;
  gradientId: string;
  /** Optional dashed reference line, e.g. previous close */
  baseline?: number;
  /** Fires with the scrubbed index while the finger is down, null on release */
  onScrub?: (index: number | null) => void;
};

const PAD_Y = 14;

/**
 * Smooth area chart with press-and-drag scrubbing — the interaction pattern
 * users expect from trading apps. Width is measured so it fills any container.
 */
export function LineChart({
  data,
  height = 180,
  color,
  gradientId,
  baseline,
  onScrub,
}: LineChartProps) {
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  const widthRef = useRef(0);
  const lengthRef = useRef(data.length);
  const scrubRef = useRef(onScrub);

  useEffect(() => {
    lengthRef.current = data.length;
    scrubRef.current = onScrub;
  });

  const resolvedColor = color ?? toneFor(data[data.length - 1] - data[0]);

  const geometry = useMemo(() => {
    if (width === 0 || data.length < 2) return null;
    const values = baseline !== undefined ? [...data, baseline] : data;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const toY = (v: number) => PAD_Y + (1 - (v - min) / span) * (height - PAD_Y * 2);

    const pts = data.map((v, i) => ({ x: (i / (data.length - 1)) * width, y: toY(v) }));
    let line = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cpX = ((p0.x + p1.x) / 2).toFixed(2);
      line += ` C ${cpX} ${p0.y.toFixed(2)}, ${cpX} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
    }
    const area = `${line} L ${width} ${height} L 0 ${height} Z`;
    const baselineY = baseline !== undefined ? toY(baseline) : null;
    return { pts, line, area, baselineY };
  }, [data, width, height, baseline]);

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => scrubTo(e.nativeEvent.locationX),
      onPanResponderMove: (e) => scrubTo(e.nativeEvent.locationX),
      onPanResponderRelease: () => endScrub(),
      onPanResponderTerminate: () => endScrub(),
      onPanResponderTerminationRequest: () => true,
    })
  ).current;

  function scrubTo(x: number) {
    const w = widthRef.current;
    const n = lengthRef.current;
    if (!w || n < 2) return;
    const idx = Math.max(0, Math.min(n - 1, Math.round((x / w) * (n - 1))));
    setActive(idx);
    scrubRef.current?.(idx);
  }

  function endScrub() {
    setActive(null);
    scrubRef.current?.(null);
  }

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    widthRef.current = w;
    setWidth(w);
  };

  const activeIdx = active !== null && geometry ? Math.min(active, geometry.pts.length - 1) : null;
  const activePt = activeIdx !== null && geometry ? geometry.pts[activeIdx] : null;
  const lastPt = geometry ? geometry.pts[geometry.pts.length - 1] : null;

  return (
    <View style={{ height }} onLayout={onLayout}>
      {geometry && (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={resolvedColor} stopOpacity="0.16" />
              <Stop offset="100%" stopColor={resolvedColor} stopOpacity="0" />
            </LinearGradient>
          </Defs>

          {geometry.baselineY !== null && (
            <Line
              x1="0"
              x2={width}
              y1={geometry.baselineY}
              y2={geometry.baselineY}
              stroke={Colors.textMuted}
              strokeWidth="1"
              strokeDasharray="2, 4"
              opacity={0.7}
            />
          )}

          <Path d={geometry.area} fill={`url(#${gradientId})`} />
          <Path
            d={geometry.line}
            fill="none"
            stroke={resolvedColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={activePt ? 0.55 : 1}
          />

          {activePt ? (
            <>
              <Line
                x1={activePt.x}
                x2={activePt.x}
                y1={0}
                y2={height}
                stroke={Colors.slateExpense}
                strokeWidth="1"
                strokeDasharray="3, 3"
                opacity={0.4}
              />
              <Circle cx={activePt.x} cy={activePt.y} r="8" fill={resolvedColor} opacity={0.16} />
              <Circle
                cx={activePt.x}
                cy={activePt.y}
                r="4"
                fill={resolvedColor}
                stroke="#FFFFFF"
                strokeWidth="2"
              />
            </>
          ) : (
            lastPt && (
              <>
                <Circle cx={lastPt.x - 4} cy={lastPt.y} r="7" fill={resolvedColor} opacity={0.15} />
                <Circle
                  cx={lastPt.x - 4}
                  cy={lastPt.y}
                  r="3.5"
                  fill={resolvedColor}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              </>
            )
          )}
        </Svg>
      )}

      {/* Transparent overlay owns the gesture so locationX is always relative to the chart */}
      <View style={StyleSheet.absoluteFill} {...responder.panHandlers} />
    </View>
  );
}
