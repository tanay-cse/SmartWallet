import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PAYMENT_SOURCE } from '../../data/mockInvestData';
import {
  ChartPoint,
  fetchInstrumentChart,
  formatPointTimestamp,
  isMockInvestEnabled,
} from '../../services/api';
import { Colors } from '../../theme/colors';
import {
  ChartRange,
  Holding,
  Instrument,
  InvestOrder,
  OrderKind,
  OrderRequest,
  OrderSide,
  Sip,
} from '../../types/invest';
import {
  buildInstrumentSeries,
  buildSeriesLabels,
  formatINR,
  formatPct,
  formatQuantity,
  formatRelativeDate,
  formatSignedINR,
  nextSipDate,
  formatShortDate,
  ordinal,
} from '../../utils/invest';
import { CheckIcon, CloseIcon } from '../icons/BudgetIcons';
import { ChevronLeftIcon } from '../icons/TabIcon';
import { UpiPinModal } from '../UpiPinModal';
import { BankIcon, InfoIcon, MinusIcon, PlusSmallIcon, StarIcon } from './InvestIcons';
import { AssetLogo, ChangeText, toneFor } from './InvestPrimitives';
import { LineChart } from './LineChart';

// ==========================================
// Types
// ==========================================

export type TradeIntent = {
  instrumentId: string;
  step: 'detail' | 'order';
  side?: OrderSide;
  mode?: 'LUMPSUM' | 'SIP';
  prefillAmount?: number;
};

type Step = 'detail' | 'order' | 'processing' | 'success';

type TradeSheetProps = {
  intent: TradeIntent | null;
  instrument: Instrument | null;
  price: number;
  dayChangePct: number;
  holding?: Holding;
  activeSip?: Sip;
  onClose: () => void;
  onExecute: (req: OrderRequest) => Promise<InvestOrder | null> | InvestOrder | null;
};

const STOCK_RANGES: ChartRange[] = ['1D', '1W', '1M', '1Y', 'ALL'];
const FUND_RANGES: ChartRange[] = ['1M', '3M', '1Y', 'ALL'];
const SIP_DAYS = [1, 5, 10, 15, 20, 25];
const GST_RATE = 0.03;
const RISK_SCALE = ['Low', 'Low to Moderate', 'Moderate', 'High', 'Very High'];

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

// ==========================================
// Component
// ==========================================

export function TradeSheet({
  intent,
  instrument,
  price,
  dayChangePct,
  holding,
  activeSip,
  onClose,
  onExecute,
}: TradeSheetProps) {
  const insets = useSafeAreaInsets();
  const visible = !!intent && !!instrument;

  const [step, setStep] = useState<Step>('detail');
  const [side, setSide] = useState<OrderSide>('BUY');
  const [stockKind, setStockKind] = useState<'MARKET' | 'LIMIT'>('MARKET');
  const [fundMode, setFundMode] = useState<'LUMPSUM' | 'SIP'>('SIP');
  const [qtyStr, setQtyStr] = useState('1');
  const [amountStr, setAmountStr] = useState('');
  const [limitStr, setLimitStr] = useState('');
  const [sipDay, setSipDay] = useState(5);
  const [range, setRange] = useState<ChartRange>('1D');
  const [scrubIdx, setScrubIdx] = useState<number | null>(null);
  const [pinVisible, setPinVisible] = useState(false);
  const [result, setResult] = useState<InvestOrder | null>(null);
  const [pendingReq, setPendingReq] = useState<OrderRequest | null>(null);
  const [openedFromDetail, setOpenedFromDetail] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const successScale = useRef(new Animated.Value(0)).current;

  const isStock = instrument?.assetClass === 'stock';
  const isFund = instrument?.assetClass === 'mf';
  const isMetal = instrument?.assetClass === 'gold';

  useEffect(() => {
    setServerError(null);
  }, [qtyStr, amountStr, limitStr, side, fundMode, stockKind]);

  // Reset whenever a new trade intent arrives
  useEffect(() => {
    if (!intent || !instrument) return;
    setServerError(null);
    setStep(intent.step);
    setOpenedFromDetail(intent.step === 'detail');
    setSide(intent.side ?? 'BUY');
    setStockKind('MARKET');
    setFundMode(intent.mode ?? (instrument.assetClass === 'mf' && instrument.fundType !== 'debt' ? 'SIP' : 'LUMPSUM'));
    setQtyStr('1');
    const defaultAmount =
      intent.prefillAmount ??
      (instrument.assetClass === 'mf' ? Math.max(1000, instrument.minInvest ?? 0) : 1000);
    setAmountStr(String(Math.round(defaultAmount)));
    setLimitStr(price.toFixed(2));
    setSipDay(5);
    setRange(instrument.assetClass === 'stock' ? '1D' : '1Y');
    setScrubIdx(null);
    setPinVisible(false);
    setResult(null);
    setPendingReq(null);
    successScale.setValue(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // ---------- Chart data ----------
  const [livePoints, setLivePoints] = useState<ChartPoint[] | null>(null);

  useEffect(() => {
    let active = true;
    if (!instrument?.id || isMockInvestEnabled()) {
      setLivePoints(null);
      return;
    }
    fetchInstrumentChart(instrument.id, range).then((pts) => {
      if (active) setLivePoints(pts);
    });
    return () => {
      active = false;
    };
  }, [instrument?.id, range]);

  const series = useMemo(() => {
    if (livePoints && livePoints.length >= 2) {
      return livePoints.map((p) => p.v);
    }
    return instrument ? buildInstrumentSeries(instrument, price, dayChangePct, range) : [];
  }, [livePoints, instrument, price, dayChangePct, range]);

  const labels = useMemo(() => {
    if (livePoints && livePoints.length >= 2) {
      return livePoints.map((p) => formatPointTimestamp(p.t, range));
    }
    return buildSeriesLabels(range, series.length);
  }, [livePoints, range, series.length]);

  const prevClose = price / (1 + dayChangePct / 100);

  if (!instrument || !intent) {
    return null;
  }

  // ---------- Order maths ----------
  const heldQty = holding?.quantity ?? 0;
  const heldValue = heldQty * price;
  const qty = Math.max(0, Math.floor(Number(qtyStr) || 0));
  const limitPrice = Number(limitStr) || 0;
  const execPrice = isStock && stockKind === 'LIMIT' ? limitPrice : price;
  const amount = Number(amountStr) || 0;
  const minInvest = instrument.minInvest ?? 0;

  let estAmount = 0;
  let estUnits = 0;
  let error: string | null = null;

  if (isStock) {
    estAmount = qty * execPrice;
    estUnits = qty;
    if (qty < 1) error = 'Enter a quantity of at least 1 share';
    else if (side === 'SELL' && qty > heldQty) error = `You only hold ${heldQty} shares`;
    else if (stockKind === 'LIMIT' && limitPrice <= 0) error = 'Enter a valid limit price';
  } else {
    estAmount = amount;
    if (side === 'BUY') {
      estUnits = isMetal ? amount / (price * (1 + GST_RATE)) : amount / price;
      if (amount < Math.max(1, minInvest)) error = `Minimum investment is ${formatINR(Math.max(1, minInvest), 0)}`;
    } else {
      estUnits = amount / price;
      if (amount <= 0) error = 'Enter an amount to withdraw';
      else if (amount > heldValue + 0.5) error = `You can withdraw up to ${formatINR(heldValue)}`;
    }
  }

  const orderKind: OrderKind = isStock ? stockKind : isFund && side === 'BUY' ? fundMode : 'LUMPSUM';
  const isSipOrder = orderKind === 'SIP';

  const ctaLabel = (() => {
    if (isStock) {
      return `${side === 'BUY' ? 'Buy' : 'Sell'} ${qty || ''} ${qty === 1 ? 'share' : 'shares'} · ${formatINR(estAmount)}`;
    }
    if (side === 'SELL') {
      return isFund ? `Redeem ${formatINR(amount, 0)}` : `Sell ${estUnits.toFixed(4)} g · ${formatINR(amount, 0)}`;
    }
    if (isSipOrder) return `Start SIP · ${formatINR(amount, 0)}/month`;
    if (isMetal) return `Buy ${instrument.name.includes('Silver') ? 'silver' : 'gold'} · ${formatINR(amount, 0)}`;
    return `Invest ${formatINR(amount, 0)}`;
  })();

  const buildRequest = (): OrderRequest => ({
    instrumentId: instrument.id,
    side,
    kind: orderKind,
    quantity: isStock ? qty : undefined,
    amount: isStock ? undefined : round2(amount),
    limitPrice: isStock && stockKind === 'LIMIT' ? limitPrice : undefined,
    sipDay: isSipOrder ? sipDay : undefined,
  });

  const runExecute = async (req: OrderRequest) => {
    setStep('processing');
    setServerError(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    try {
      const order = await onExecute(req);
      if (!order) {
        setStep('order');
        return;
      }
      setResult(order);
      setStep('success');
      Animated.spring(successScale, {
        toValue: 1,
        friction: 5,
        tension: 80,
        useNativeDriver: true,
      }).start();
    } catch (err: any) {
      setStep('order');
      setServerError(err?.message || 'Order failed. Please try again.');
    }
  };

  const handleConfirm = () => {
    if (error) return;
    const req = buildRequest();
    if (side === 'BUY') {
      // Step-up authentication for every debit, per RBI 2FA guidance
      setPendingReq(req);
      setPinVisible(true);
    } else {
      runExecute(req);
    }
  };

  const handleClose = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setPinVisible(false);
    onClose();
  };

  const goToOrder = (nextSide: OrderSide, mode?: 'LUMPSUM' | 'SIP') => {
    setSide(nextSide);
    if (mode) setFundMode(mode);
    if (nextSide === 'SELL' && !isStock) {
      setAmountStr(String(Math.floor(heldValue)));
    }
    if (nextSide === 'SELL' && isStock) {
      setQtyStr(String(Math.max(1, heldQty)));
    }
    setStep('order');
  };

  // ==========================================
  // Render helpers
  // ==========================================

  const renderHeader = (title?: string, showBack?: boolean) => (
    <View style={styles.headerRow}>
      {showBack ? (
        <TouchableOpacity
          onPress={() => setStep('detail')}
          style={styles.headerIconBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.7}
        >
          <ChevronLeftIcon size={20} color={Colors.textPrimary} />
        </TouchableOpacity>
      ) : (
        <AssetLogo instrument={instrument} size={42} />
      )}
      <View style={{ flex: 1 }}>
        {title ? (
          <Text style={styles.headerTitle}>{title}</Text>
        ) : (
          <>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {instrument.name}
            </Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {instrument.exchange ? `${instrument.exchange}: ${instrument.symbol} · ` : ''}
              {instrument.category}
            </Text>
          </>
        )}
      </View>
      <TouchableOpacity
        onPress={handleClose}
        style={styles.headerIconBtn}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        activeOpacity={0.7}
        accessibilityLabel="Close"
      >
        <CloseIcon size={18} color={Colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );

  const renderDetail = () => {
    const ranges = isStock ? STOCK_RANGES : FUND_RANGES;
    const scrubbing = scrubIdx !== null && scrubIdx < series.length;
    const displayPrice = scrubbing ? series[scrubIdx] : price;
    const rangeDelta = range === '1D' ? price - prevClose : series[series.length - 1] - series[0];
    const rangeBase = range === '1D' ? prevClose : series[0];
    const rangePct = rangeBase > 0 ? (rangeDelta / rangeBase) * 100 : 0;
    const rangeCaption =
      range === '1D' ? 'today' : range === 'ALL' ? 'past 5 years' : `past ${range.replace('1W', 'week').replace('1M', 'month').replace('3M', '3 months').replace('1Y', 'year')}`;

    const holdingCost = holding ? holding.quantity * holding.avgPrice : 0;
    const holdingGain = heldValue - holdingCost;
    const holdingGainPct = holdingCost > 0 ? (holdingGain / holdingCost) * 100 : 0;

    return (
      <>
        {renderHeader()}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
          {/* Price block */}
          <Text style={styles.priceLabel}>
            {isFund ? 'NAV' : isMetal ? 'Buy rate per gram' : 'Last traded price'}
          </Text>
          <Text style={styles.priceValue}>{formatINR(displayPrice)}</Text>
          <View style={styles.priceChangeRow}>
            {scrubbing ? (
              <Text style={styles.scrubLabel}>{labels[scrubIdx]}</Text>
            ) : (
              <>
                <ChangeText pct={rangePct} prefix={formatSignedINR(rangeDelta)} size={13} />
                <Text style={styles.rangeCaption}>{rangeCaption}</Text>
              </>
            )}
          </View>

          {/* Chart */}
          <View style={styles.chartWrap}>
            <LineChart
              data={series}
              height={180}
              color={toneFor(rangeDelta)}
              gradientId={`detail-${instrument.id}`}
              baseline={range === '1D' ? prevClose : undefined}
              onScrub={setScrubIdx}
            />
          </View>

          <View style={styles.rangeRow}>
            {ranges.map((r) => {
              const active = r === range;
              return (
                <TouchableOpacity
                  key={r}
                  onPress={() => {
                    setScrubIdx(null);
                    setRange(r);
                  }}
                  style={[styles.rangeChip, active && styles.rangeChipActive]}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.rangeChipText, active && styles.rangeChipTextActive]}>
                    {r === 'ALL' ? '5Y' : r}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Your position */}
          {holding && (
            <View style={styles.positionCard}>
              <Text style={styles.cardEyebrow}>YOUR POSITION</Text>
              <View style={styles.positionGrid}>
                <View style={styles.positionCell}>
                  <Text style={styles.cellLabel}>Quantity</Text>
                  <Text style={styles.cellValue}>{formatQuantity(holding.quantity, instrument.unit)}</Text>
                </View>
                <View style={styles.positionCell}>
                  <Text style={styles.cellLabel}>Avg. price</Text>
                  <Text style={styles.cellValue}>{formatINR(holding.avgPrice)}</Text>
                </View>
                <View style={styles.positionCell}>
                  <Text style={styles.cellLabel}>Current value</Text>
                  <Text style={styles.cellValue}>{formatINR(heldValue)}</Text>
                </View>
                <View style={styles.positionCell}>
                  <Text style={styles.cellLabel}>Total returns</Text>
                  <Text style={[styles.cellValue, { color: toneFor(holdingGain) }]}>
                    {formatSignedINR(holdingGain)}
                  </Text>
                  <Text style={[styles.cellSub, { color: toneFor(holdingGain) }]}>{formatPct(holdingGainPct)}</Text>
                </View>
              </View>
              {activeSip && (
                <View style={styles.sipNote}>
                  <Text style={styles.sipNoteText}>
                    SIP {activeSip.status === 'ACTIVE' ? 'active' : 'paused'} · {formatINR(activeSip.amount, 0)} on the{' '}
                    {ordinal(activeSip.dayOfMonth)} · next {formatShortDate(nextSipDate(activeSip.dayOfMonth).getTime())}
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* Fund insights */}
          {isFund && (
            <View style={styles.fundCard}>
              <Text style={styles.cardEyebrow}>ANNUALISED RETURNS</Text>
              <View style={styles.returnsRow}>
                {[
                  { label: '1Y', value: instrument.returns1y },
                  { label: '3Y', value: instrument.returns3y },
                  { label: '5Y', value: instrument.returns5y },
                ].map((r) => (
                  <View key={r.label} style={styles.returnCell}>
                    <Text style={styles.returnValue}>{r.value?.toFixed(1)}%</Text>
                    <Text style={styles.returnLabel}>{r.label}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.riskRow}>
                <Text style={styles.cellLabel}>Risk</Text>
                <View style={styles.riskMeter}>
                  {RISK_SCALE.map((lvl, i) => {
                    const activeIdx = RISK_SCALE.indexOf(instrument.risk ?? 'Moderate');
                    return (
                      <View
                        key={lvl}
                        style={[
                          styles.riskSeg,
                          {
                            backgroundColor:
                              i <= activeIdx
                                ? i >= 3
                                  ? Colors.warning
                                  : Colors.forestGreen
                                : Colors.borderSubtle,
                          },
                        ]}
                      />
                    );
                  })}
                </View>
                <Text style={styles.riskText}>{instrument.risk}</Text>
              </View>
              <View style={styles.ratingRow}>
                <Text style={styles.cellLabel}>SmartWallet rating</Text>
                <View style={styles.stars}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <StarIcon key={s} size={13} filled={s <= (instrument.rating ?? 0)} />
                  ))}
                </View>
              </View>
            </View>
          )}

          {/* Key stats */}
          <Text style={styles.blockTitle}>{isFund ? 'Fund details' : isMetal ? 'Rates & storage' : 'Key statistics'}</Text>
          <View style={styles.statsGrid}>
            {instrument.stats.map((s) => (
              <View key={s.label} style={styles.statCell}>
                <Text style={styles.cellLabel}>{s.label}</Text>
                <Text style={styles.statValue}>{s.value}</Text>
              </View>
            ))}
          </View>

          <Text style={styles.blockTitle}>About</Text>
          <Text style={styles.aboutText}>{instrument.about}</Text>
        </ScrollView>

        {/* Footer actions */}
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          {isFund ? (
            <>
              {holding && (
                <TouchableOpacity style={[styles.btn, styles.btnGhost]} onPress={() => goToOrder('SELL')} activeOpacity={0.8}>
                  <Text style={styles.btnGhostText}>Redeem</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.btn, styles.btnOutline]}
                onPress={() => goToOrder('BUY', 'LUMPSUM')}
                activeOpacity={0.8}
              >
                <Text style={styles.btnOutlineText}>One-time</Text>
              </TouchableOpacity>
              {instrument.fundType !== 'debt' && (
                <TouchableOpacity
                  style={[styles.btn, styles.btnPrimary]}
                  onPress={() => goToOrder('BUY', 'SIP')}
                  activeOpacity={0.85}
                >
                  <Text style={styles.btnPrimaryText}>Start SIP</Text>
                </TouchableOpacity>
              )}
            </>
          ) : (
            <>
              {holding && (
                <TouchableOpacity style={[styles.btn, styles.btnOutline]} onPress={() => goToOrder('SELL')} activeOpacity={0.8}>
                  <Text style={styles.btnOutlineText}>Sell</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={[styles.btn, styles.btnPrimary]} onPress={() => goToOrder('BUY')} activeOpacity={0.85}>
                <Text style={styles.btnPrimaryText}>Buy</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </>
    );
  };

  const renderAmountBox = (subtitle: string) => (
    <>
      <View style={styles.amountBox}>
        <Text style={styles.currency}>₹</Text>
        <TextInput
          style={styles.amountInput}
          value={amountStr}
          onChangeText={(t) => setAmountStr(t.replace(/[^0-9.]/g, ''))}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={Colors.textMuted}
          maxLength={9}
        />
      </View>
      <Text style={styles.amountSub}>{subtitle}</Text>
    </>
  );

  const renderChips = (items: { label: string; value: string }[], onPick: (v: string) => void, active?: string) => (
    <View style={styles.chipsRow}>
      {items.map((c) => {
        const isActive = active === c.value;
        return (
          <TouchableOpacity
            key={c.label}
            style={[styles.chip, isActive && styles.chipActive]}
            onPress={() => onPick(c.value)}
            activeOpacity={0.7}
          >
            <Text style={[styles.chipText, isActive && styles.chipTextActive]}>{c.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const renderOrder = () => {
    const title = (() => {
      if (side === 'SELL') return isFund ? `Redeem ${instrument.symbol}` : `Sell ${isStock ? instrument.symbol : instrument.name}`;
      if (isStock) return `Buy ${instrument.symbol}`;
      if (isMetal) return `Buy ${instrument.name}`;
      return isSipOrder ? 'Start a SIP' : 'One-time investment';
    })();

    const summaryRows: { label: string; value: string; strong?: boolean }[] = [];
    if (isStock) {
      summaryRows.push({ label: stockKind === 'LIMIT' ? 'Limit price' : 'Market price', value: formatINR(execPrice) });
      summaryRows.push({ label: 'Quantity', value: formatQuantity(qty, 'share') });
      summaryRows.push({ label: 'Brokerage & charges', value: '₹0.00' });
      summaryRows.push({ label: side === 'BUY' ? 'Est. amount payable' : 'Est. amount credited', value: formatINR(estAmount), strong: true });
    } else if (isFund) {
      summaryRows.push({ label: 'Current NAV', value: formatINR(price) });
      summaryRows.push({ label: side === 'BUY' ? 'Est. units allotted' : 'Units redeemed', value: estUnits.toFixed(3) });
      if (isSipOrder) {
        summaryRows.push({ label: 'First instalment', value: 'Today' });
        summaryRows.push({ label: 'Then every month on', value: `${ordinal(sipDay)}` });
      }
      summaryRows.push({ label: side === 'BUY' ? 'Amount' : 'Credited to bank', value: formatINR(amount), strong: true });
    } else {
      summaryRows.push({ label: side === 'BUY' ? 'Buy rate' : 'Sell rate', value: `${formatINR(price)}/g` });
      if (side === 'BUY') summaryRows.push({ label: 'GST (3%)', value: formatINR(amount - amount / (1 + GST_RATE)) });
      summaryRows.push({ label: side === 'BUY' ? 'You get' : 'You sell', value: `${estUnits.toFixed(4)} g`, strong: true });
    }

    return (
      <>
        {renderHeader(title, openedFromDetail)}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollBody}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Instrument mini row */}
          <View style={styles.miniRow}>
            <AssetLogo instrument={instrument} size={34} />
            <View style={{ flex: 1 }}>
              <Text style={styles.miniTitle} numberOfLines={1}>
                {instrument.name}
              </Text>
              <Text style={styles.miniSub}>
                {isFund ? 'NAV ' : ''}
                {formatINR(price)}
                {isMetal ? '/g' : ''}
              </Text>
            </View>
            <ChangeText pct={dayChangePct} size={12} />
          </View>

          {/* Buy / Sell toggle */}
          {holding && (
            <View style={styles.sideToggle}>
              {(['BUY', 'SELL'] as OrderSide[]).map((s) => {
                const active = s === side;
                return (
                  <TouchableOpacity
                    key={s}
                    style={[styles.sideBtn, active && (s === 'BUY' ? styles.sideBtnBuy : styles.sideBtnSell)]}
                    onPress={() => goToOrder(s)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.sideBtnText, active && styles.sideBtnTextActive]}>
                      {s === 'BUY' ? (isFund ? 'Invest' : 'Buy') : isFund ? 'Redeem' : 'Sell'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Stock order form */}
          {isStock && (
            <>
              <View style={styles.segment}>
                {(['MARKET', 'LIMIT'] as const).map((k) => {
                  const active = stockKind === k;
                  return (
                    <TouchableOpacity
                      key={k}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                      onPress={() => {
                        setStockKind(k);
                        if (k === 'LIMIT') setLimitStr(price.toFixed(2));
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                        {k === 'MARKET' ? 'Market' : 'Limit'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Quantity</Text>
              <View style={styles.stepper}>
                <TouchableOpacity
                  style={styles.stepperBtn}
                  onPress={() => setQtyStr(String(Math.max(1, qty - 1)))}
                  activeOpacity={0.7}
                  accessibilityLabel="Decrease quantity"
                >
                  <MinusIcon size={18} color={Colors.textPrimary} />
                </TouchableOpacity>
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <TextInput
                    style={styles.stepperInput}
                    value={qtyStr}
                    onChangeText={(t) => setQtyStr(t.replace(/[^0-9]/g, ''))}
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                  <Text style={styles.stepperCaption}>
                    {side === 'SELL' ? `of ${heldQty} shares held` : qty === 1 ? 'share' : 'shares'}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.stepperBtn}
                  onPress={() => setQtyStr(String(qty + 1))}
                  activeOpacity={0.7}
                  accessibilityLabel="Increase quantity"
                >
                  <PlusSmallIcon size={18} color={Colors.textPrimary} />
                </TouchableOpacity>
              </View>

              {side === 'BUY'
                ? renderChips(
                    [1, 5, 10, 25].map((n) => ({ label: `${n}`, value: String(n) })),
                    setQtyStr,
                    qtyStr
                  )
                : renderChips(
                    [
                      { label: '25%', value: String(Math.max(1, Math.floor(heldQty * 0.25))) },
                      { label: '50%', value: String(Math.max(1, Math.floor(heldQty * 0.5))) },
                      { label: 'All', value: String(heldQty) },
                    ],
                    setQtyStr,
                    qtyStr
                  )}

              {stockKind === 'LIMIT' && (
                <>
                  <Text style={styles.fieldLabel}>Limit price</Text>
                  <View style={styles.limitBox}>
                    <Text style={styles.limitCurrency}>₹</Text>
                    <TextInput
                      style={styles.limitInput}
                      value={limitStr}
                      onChangeText={(t) => setLimitStr(t.replace(/[^0-9.]/g, ''))}
                      keyboardType="decimal-pad"
                      maxLength={10}
                    />
                  </View>
                  <View style={styles.hintRow}>
                    <InfoIcon size={12} color={Colors.textMuted} />
                    <Text style={styles.hintText}>
                      {side === 'BUY'
                        ? 'Executes when the price falls to or below your limit.'
                        : 'Executes when the price rises to or above your limit.'}
                    </Text>
                  </View>
                </>
              )}
            </>
          )}

          {/* Fund order form */}
          {isFund && (
            <>
              {side === 'BUY' && instrument.fundType !== 'debt' && (
                <View style={styles.segment}>
                  {(['SIP', 'LUMPSUM'] as const).map((m) => {
                    const active = fundMode === m;
                    return (
                      <TouchableOpacity
                        key={m}
                        style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                        onPress={() => setFundMode(m)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                          {m === 'SIP' ? 'Monthly SIP' : 'One-time'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
              {renderAmountBox(
                side === 'SELL'
                  ? `Available to redeem: ${formatINR(heldValue)}`
                  : isSipOrder
                  ? `Monthly amount · min ${formatINR(minInvest, 0)}`
                  : `One-time amount · min ${formatINR(minInvest, 0)}`
              )}
              {side === 'BUY'
                ? renderChips(
                    [1000, 2500, 5000, 10000].map((n) => ({ label: formatINR(n, 0), value: String(n) })),
                    setAmountStr,
                    amountStr
                  )
                : renderChips(
                    [
                      { label: '25%', value: String(Math.floor(heldValue * 0.25)) },
                      { label: '50%', value: String(Math.floor(heldValue * 0.5)) },
                      { label: 'Max', value: String(Math.floor(heldValue)) },
                    ],
                    setAmountStr,
                    amountStr
                  )}
              {isSipOrder && (
                <>
                  <Text style={styles.fieldLabel}>SIP date</Text>
                  <View style={styles.chipsRowLeft}>
                    {SIP_DAYS.map((d) => {
                      const active = d === sipDay;
                      return (
                        <TouchableOpacity
                          key={d}
                          style={[styles.dayChip, active && styles.dayChipActive]}
                          onPress={() => setSipDay(d)}
                          activeOpacity={0.7}
                        >
                          <Text style={[styles.dayChipText, active && styles.dayChipTextActive]}>{ordinal(d)}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}
            </>
          )}

          {/* Metal order form */}
          {isMetal && (
            <>
              {renderAmountBox(
                side === 'SELL'
                  ? `You hold ${heldQty.toFixed(4)} g · worth ${formatINR(heldValue)}`
                  : `≈ ${estUnits.toFixed(4)} g of 24K, 99.9% pure`
              )}
              {side === 'BUY'
                ? renderChips(
                    [500, 1000, 5000, 10000].map((n) => ({ label: formatINR(n, 0), value: String(n) })),
                    setAmountStr,
                    amountStr
                  )
                : renderChips(
                    [
                      { label: '25%', value: String(Math.floor(heldValue * 0.25)) },
                      { label: '50%', value: String(Math.floor(heldValue * 0.5)) },
                      { label: 'Max', value: String(Math.floor(heldValue)) },
                    ],
                    setAmountStr,
                    amountStr
                  )}
            </>
          )}

          {/* Summary */}
          <View style={styles.summaryCard}>
            {summaryRows.map((r, i) => (
              <View key={r.label} style={[styles.summaryRow, i === summaryRows.length - 1 && styles.summaryRowLast]}>
                <Text style={[styles.summaryLabel, r.strong && styles.summaryLabelStrong]}>{r.label}</Text>
                <Text style={[styles.summaryValue, r.strong && styles.summaryValueStrong]}>{r.value}</Text>
              </View>
            ))}
          </View>

          {/* Payment source */}
          <View style={styles.sourceRow}>
            <View style={styles.sourceIcon}>
              <BankIcon size={16} color={Colors.navyBlue} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sourceTitle}>
                {side === 'BUY' ? 'Pay via UPI' : 'Credit to bank account'}
              </Text>
              <Text style={styles.sourceSub}>
                {PAYMENT_SOURCE.bank} •• {PAYMENT_SOURCE.last4}
                {side === 'SELL' ? (isStock ? ' · T+1 settlement' : isFund ? ' · T+1 to T+3' : ' · instant') : ''}
              </Text>
            </View>
            {side === 'BUY' && (
              <View style={styles.upiBadge}>
                <Text style={styles.upiBadgeText}>UPI</Text>
              </View>
            )}
          </View>

          {(serverError || error) && <Text style={styles.errorText}>{serverError || error}</Text>}
        </ScrollView>

        <View style={[styles.footerColumn, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          <TouchableOpacity
            style={[
              styles.ctaBtn,
              side === 'SELL' && styles.ctaBtnSell,
              (!!error || !!serverError) && styles.ctaBtnDisabled,
            ]}
            onPress={handleConfirm}
            disabled={!!error || !!serverError}
            activeOpacity={0.85}
          >
            <Text style={styles.ctaText}>{ctaLabel}</Text>
          </TouchableOpacity>
          <Text style={styles.sandboxNote}>
            Sandbox mode · order is simulated and routed to a mock SEBI-registered broker
          </Text>
        </View>
      </>
    );
  };

  const renderProcessing = () => (
    <View style={styles.centerState}>
      <ActivityIndicator size="large" color={Colors.forestGreen} />
      <Text style={styles.stateTitle}>Placing your order…</Text>
      <Text style={styles.stateSub}>
        {isFund ? 'Routing to BSE StAR MF via AMFI-registered partner' : 'Routing to SEBI-registered broker partner'}
      </Text>
    </View>
  );

  const renderSuccess = () => {
    if (!result) return renderProcessing();
    const isOpen = result.status === 'OPEN';
    const verb = result.side === 'BUY' ? (isFund ? 'invested in' : 'bought') : isFund ? 'redeemed' : 'sold';
    const headline = isOpen
      ? 'Limit order placed'
      : result.kind === 'SIP'
      ? 'SIP started'
      : result.side === 'SELL'
      ? isFund
        ? 'Redemption placed'
        : 'Sold successfully'
      : 'Order executed';

    const rows: { label: string; value: string }[] = [
      { label: 'Order ID', value: result.id },
      { label: 'Type', value: `${result.side} · ${result.kind}` },
      { label: isStock ? 'Quantity' : isMetal ? 'Grams' : 'Units', value: formatQuantity(result.quantity, instrument.unit) },
      { label: isFund ? 'NAV' : 'Price', value: formatINR(result.price) },
      { label: 'Amount', value: formatINR(result.amount) },
      { label: 'Time', value: formatRelativeDate(result.time) },
    ];
    if (result.gstAmount && result.gstAmount > 0) {
      rows.splice(5, 0, { label: 'GST (3%)', value: formatINR(result.gstAmount) });
    }

    return (
      <View style={{ flex: 1 }}>
        <View style={styles.successTop}>
          <TouchableOpacity
            onPress={handleClose}
            style={[styles.headerIconBtn, { alignSelf: 'flex-end' }]}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <CloseIcon size={18} color={Colors.textSecondary} />
          </TouchableOpacity>
          <Animated.View
            style={[
              styles.successCircle,
              isOpen && { backgroundColor: Colors.warning },
              { transform: [{ scale: successScale }] },
            ]}
          >
            <CheckIcon size={34} color="#FFFFFF" />
          </Animated.View>
          <Text style={styles.successTitle}>{headline}</Text>
          <Text style={styles.successSub}>
            {isOpen
              ? `Your order to ${result.side.toLowerCase()} ${result.quantity} ${instrument.symbol} at ${formatINR(result.price)} is open and will execute when the price is reached.`
              : `You ${verb} ${isStock ? `${result.quantity} ${result.quantity === 1 ? 'share' : 'shares'} of ${instrument.symbol}` : instrument.name} for ${formatINR(result.amount)}.`}
            {result.kind === 'SIP' ? ` Next instalment on ${formatShortDate(nextSipDate(sipDay).getTime())}.` : ''}
          </Text>
        </View>

        <View style={styles.receiptCard}>
          {rows.map((r, i) => (
            <View key={r.label} style={[styles.summaryRow, i === rows.length - 1 && styles.summaryRowLast]}>
              <Text style={styles.summaryLabel}>{r.label}</Text>
              <Text style={styles.summaryValue}>{r.value}</Text>
            </View>
          ))}
        </View>

        <View style={{ flex: 1 }} />

        <View style={[styles.footerColumn, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          <TouchableOpacity style={styles.ctaBtn} onPress={handleClose} activeOpacity={0.85}>
            <Text style={styles.ctaText}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} onPress={handleClose} activeOpacity={1} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheet}
        >
          <View style={styles.grabber} />
          {step === 'detail' && renderDetail()}
          {step === 'order' && renderOrder()}
          {step === 'processing' && renderProcessing()}
          {step === 'success' && renderSuccess()}
        </KeyboardAvoidingView>

        {/* Nested so it can present above this sheet on iOS as well */}
        <UpiPinModal
          visible={pinVisible}
          amount={estAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          payeeUpiId={isFund ? 'BSE StAR MF · Clearing' : 'SmartWallet Invest · Broker'}
          cardName={PAYMENT_SOURCE.bank}
          cardLast4={PAYMENT_SOURCE.last4}
          onClose={() => setPinVisible(false)}
          onPinSubmit={() => {
            setPinVisible(false);
            if (pendingReq) runExecute(pendingReq);
          }}
        />
      </View>
    </Modal>
  );
}

// ==========================================
// Styles
// ==========================================

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
  },
  sheet: {
    height: '92%',
    backgroundColor: Colors.background,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingTop: 10,
    overflow: 'hidden',
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  headerSub: {
    fontSize: 11.5,
    color: Colors.textSecondary,
    marginTop: 2,
    fontWeight: '500',
  },
  scrollBody: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },

  // Price
  priceLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 4,
  },
  priceValue: {
    fontSize: 32,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.8,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  priceChangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    minHeight: 20,
  },
  rangeCaption: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  scrubLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  chartWrap: {
    marginTop: 12,
    marginHorizontal: -4,
  },
  rangeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    marginBottom: 18,
  },
  rangeChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    marginHorizontal: 3,
    borderRadius: 12,
  },
  rangeChipActive: {
    backgroundColor: Colors.forestGreenSubtle,
  },
  rangeChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  rangeChipTextActive: {
    color: Colors.forestGreen,
    fontWeight: '800',
  },

  // Cards
  cardEyebrow: {
    fontSize: 10.5,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  positionCard: {
    backgroundColor: Colors.forestGreenLight,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.forestGreenBorder,
  },
  positionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 12,
  },
  positionCell: {
    width: '50%',
  },
  cellLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  cellValue: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },
  cellSub: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  sipNote: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.forestGreenBorder,
  },
  sipNoteText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.forestGreen,
  },
  fundCard: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  returnsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  returnCell: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  returnValue: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.forestGreen,
    fontVariant: ['tabular-nums'],
  },
  returnLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.textMuted,
    marginTop: 2,
  },
  riskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  riskMeter: {
    flex: 1,
    flexDirection: 'row',
    gap: 3,
  },
  riskSeg: {
    flex: 1,
    height: 6,
    borderRadius: 3,
  },
  riskText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  stars: {
    flexDirection: 'row',
    gap: 2,
  },
  blockTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 10,
    marginTop: 4,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingTop: 12,
    marginBottom: 18,
  },
  statCell: {
    width: '50%',
    marginBottom: 12,
  },
  statValue: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },
  aboutText: {
    fontSize: 12.5,
    lineHeight: 19,
    color: Colors.slateLight,
  },

  // Footer
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    backgroundColor: Colors.background,
  },
  footerColumn: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    backgroundColor: Colors.background,
  },
  btn: {
    flex: 1,
    height: 50,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimary: {
    backgroundColor: Colors.forestGreen,
  },
  btnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  btnOutline: {
    borderWidth: 1.5,
    borderColor: Colors.forestGreen,
    backgroundColor: Colors.background,
  },
  btnOutlineText: {
    color: Colors.forestGreen,
    fontSize: 15,
    fontWeight: '700',
  },
  btnGhost: {
    backgroundColor: Colors.surfaceHover,
  },
  btnGhostText: {
    color: Colors.slateExpense,
    fontSize: 15,
    fontWeight: '700',
  },
  ctaBtn: {
    height: 52,
    borderRadius: 16,
    backgroundColor: Colors.forestGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaBtnSell: {
    backgroundColor: Colors.slateDark,
  },
  ctaBtnDisabled: {
    opacity: 0.4,
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sandboxNote: {
    fontSize: 10.5,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 8,
  },

  // Order form
  miniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: Colors.surfaceSubtle,
    marginBottom: 14,
  },
  miniTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  miniSub: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  sideToggle: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 14,
    padding: 3,
    marginBottom: 14,
  },
  sideBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 11,
  },
  sideBtnBuy: {
    backgroundColor: Colors.forestGreen,
  },
  sideBtnSell: {
    backgroundColor: Colors.slateDark,
  },
  sideBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  sideBtnTextActive: {
    color: '#FFFFFF',
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 24,
    padding: 3,
    alignSelf: 'flex-start',
    marginBottom: 16,
  },
  segmentBtn: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
  },
  segmentBtnActive: {
    backgroundColor: Colors.background,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  segmentTextActive: {
    color: Colors.textPrimary,
    fontWeight: '700',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 16,
    padding: 10,
  },
  stepperBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperInput: {
    fontSize: 32,
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: 'center',
    minWidth: 80,
    padding: 0,
    fontVariant: ['tabular-nums'],
  },
  stepperCaption: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 16,
    paddingVertical: 16,
  },
  currency: {
    fontSize: 30,
    fontWeight: '800',
    color: Colors.forestGreen,
    marginRight: 6,
  },
  amountInput: {
    fontSize: 34,
    fontWeight: '800',
    color: Colors.textPrimary,
    minWidth: 90,
    padding: 0,
    fontVariant: ['tabular-nums'],
  },
  amountSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    fontWeight: '500',
  },
  chipsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    marginBottom: 16,
  },
  chipsRowLeft: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: Colors.surfaceSubtle,
  },
  chipActive: {
    backgroundColor: Colors.forestGreenSubtle,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: Colors.forestGreen,
    fontWeight: '700',
  },
  dayChip: {
    width: 48,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: Colors.surfaceSubtle,
  },
  dayChipActive: {
    backgroundColor: Colors.forestGreen,
  },
  dayChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  dayChipTextActive: {
    color: '#FFFFFF',
  },
  limitBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
  },
  limitCurrency: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.forestGreen,
    marginRight: 6,
  },
  limitInput: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
    padding: 0,
    fontVariant: ['tabular-nums'],
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    marginBottom: 16,
  },
  hintText: {
    flex: 1,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  summaryCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    gap: 12,
  },
  summaryRowLast: {
    borderBottomWidth: 0,
  },
  summaryLabel: {
    fontSize: 12.5,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  summaryLabelStrong: {
    color: Colors.textPrimary,
    fontWeight: '700',
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
    textAlign: 'right',
  },
  summaryValueStrong: {
    fontSize: 15,
    fontWeight: '800',
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: Colors.navyBlueSubtle,
  },
  sourceIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  sourceSub: {
    fontSize: 11.5,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  upiBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: Colors.navyBlue,
  },
  upiBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.warning,
    marginTop: 12,
    textAlign: 'center',
  },

  // States
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 10,
  },
  stateTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 8,
  },
  stateSub: {
    fontSize: 12.5,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  successTop: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingBottom: 20,
  },
  successCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: Colors.forestGreen,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: Colors.forestGreen,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  successTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 16,
    letterSpacing: -0.4,
  },
  successSub: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
  },
  receiptCard: {
    marginHorizontal: 20,
    borderRadius: 16,
    backgroundColor: Colors.surfaceSubtle,
    paddingHorizontal: 14,
  },
});
