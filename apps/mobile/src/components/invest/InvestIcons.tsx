import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type IconProps = {
  size?: number;
  color?: string;
};

export function SearchIcon({ size = 18, color = '#0F172A' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="11" cy="11" r="7" stroke={color} strokeWidth="2" />
      <Path d="M20 20l-3.5-3.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

export function TriangleUpIcon({ size = 8, color = '#065F46' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 10 10">
      <Path d="M5 1.5L9 8H1L5 1.5Z" fill={color} />
    </Svg>
  );
}

export function TriangleDownIcon({ size = 8, color = '#334155' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 10 10">
      <Path d="M5 8.5L1 2H9L5 8.5Z" fill={color} />
    </Svg>
  );
}

export function RebalanceIcon({ size = 18, color = '#065F46' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 7h13l-3-3M20 17H7l3 3"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PlaneIcon({ size = 20, color = '#1E3A8A' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 00-3 0V8.5l-8 5v2l8-2.5V18l-2 1.5V21l3.5-1 3.5 1v-1.5L13 18v-5l8 2.5z"
        stroke={color}
        strokeWidth="1.6"
        strokeLinejoin="round"
        fill={`${color}14`}
      />
    </Svg>
  );
}

export function MinusIcon({ size = 18, color = '#0F172A' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5 12h14" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
    </Svg>
  );
}

export function PlusSmallIcon({ size = 18, color = '#0F172A' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
    </Svg>
  );
}

export function RepeatIcon({ size = 18, color = '#1E3A8A' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M17 2l3 3-3 3M3 11V9a4 4 0 014-4h13M7 22l-3-3 3-3M21 13v2a4 4 0 01-4 4H4"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ReceiptIcon({ size = 18, color = '#0F172A' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21V3z"
        stroke={color}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <Path d="M9 8h6M9 12h6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

export function InfoIcon({ size = 14, color = '#64748B' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth="2" />
      <Path d="M12 11v5" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <Circle cx="12" cy="7.8" r="1.2" fill={color} />
    </Svg>
  );
}

export function StarIcon({
  size = 12,
  color = '#D97706',
  filled = true,
}: IconProps & { filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8L12 2.5z"
        fill={filled ? color : 'none'}
        stroke={color}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PieIcon({ size = 18, color = '#065F46' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 3a9 9 0 109 9h-9V3z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
      <Path d="M15 3.5A9 9 0 0120.5 9H15V3.5z" fill={color} />
    </Svg>
  );
}

export function BankIcon({ size = 18, color = '#0F172A' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 9l9-5 9 5"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M5 10v7M9.5 10v7M14.5 10v7M19 10v7M3 20h18"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function LayersIcon({ size = 18, color = '#065F46' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 3l9 5-9 5-9-5 9-5z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
      <Path
        d="M3 13l9 5 9-5"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CoinIcon({ size = 18, color = '#B45309' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth="1.8" fill={`${color}18`} />
      <Rect x="9" y="8" width="6" height="8" rx="1.5" stroke={color} strokeWidth="1.6" />
    </Svg>
  );
}
