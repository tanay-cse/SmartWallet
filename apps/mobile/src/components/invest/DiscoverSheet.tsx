import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../../theme/colors';
import { AssetClass, Instrument } from '../../types/invest';
import { buildInstrumentSeries, formatINR, formatPct } from '../../utils/invest';
import { isMockInvestEnabled, searchInstruments } from '../../services/api';
import { CloseIcon } from '../icons/BudgetIcons';
import { SearchIcon } from './InvestIcons';
import { AssetLogo, Sparkline, toneFor } from './InvestPrimitives';

export type DiscoverFilter = 'all' | AssetClass;

type DiscoverSheetProps = {
  visible: boolean;
  initialFilter?: DiscoverFilter;
  instruments: Instrument[];
  prices: Record<string, { price: number; dayChangePct: number }>;
  heldIds: Set<string>;
  onClose: () => void;
  onSelect: (inst: Instrument) => void;
};

const FILTERS: { key: DiscoverFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'stock', label: 'Stocks' },
  { key: 'mf', label: 'Mutual Funds' },
  { key: 'gold', label: 'Gold & Silver' },
];

export function DiscoverSheet({
  visible,
  initialFilter = 'all',
  instruments,
  prices,
  heldIds,
  onClose,
  onSelect,
}: DiscoverSheetProps) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<DiscoverFilter>(initialFilter);
  const [liveResults, setLiveResults] = useState<Instrument[] | null>(null);

  useEffect(() => {
    if (visible) {
      setFilter(initialFilter);
      setQuery('');
      setLiveResults(null);
    }
  }, [visible, initialFilter]);

  // Live search backend integration when mock mode is not forced
  useEffect(() => {
    if (!visible || isMockInvestEnabled()) {
      setLiveResults(null);
      return;
    }
    let isCancelled = false;
    const timer = setTimeout(() => {
      searchInstruments(filter === 'all' ? undefined : filter, query)
        .then((res) => {
          if (!isCancelled && Array.isArray(res)) {
            setLiveResults(res);
          }
        })
        .catch(() => {
          if (!isCancelled) setLiveResults(null);
        });
    }, 200);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [visible, filter, query]);

  const results = useMemo(() => {
    if (liveResults !== null) {
      return liveResults;
    }
    const q = query.trim().toLowerCase();
    return instruments.filter((i) => {
      if (filter !== 'all' && i.assetClass !== filter) return false;
      if (!q) return true;
      return (
        i.name.toLowerCase().includes(q) ||
        i.symbol.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
      );
    });
  }, [liveResults, instruments, filter, query]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} onPress={onClose} activeOpacity={1} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Discover</Text>
              <Text style={styles.subtitle}>Stocks, direct mutual funds & digital metals</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7} accessibilityLabel="Close">
              <CloseIcon size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.searchBox}>
            <SearchIcon size={17} color={Colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search Reliance, Nifty 50, gold…"
              placeholderTextColor={Colors.textMuted}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <CloseIcon size={14} color={Colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.filters}>
            {FILTERS.map((f) => {
              const active = f.key === filter;
              return (
                <TouchableOpacity
                  key={f.key}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setFilter(f.key)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>{f.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <FlatList
            data={results}
            keyExtractor={(i) => i.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 20) }}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>No matches</Text>
                <Text style={styles.emptySub}>Try a company name, ticker or fund category.</Text>
              </View>
            }
            renderItem={({ item }) => {
              const live = prices[item.id] ?? { price: item.price, dayChangePct: item.dayChangePct };
              const series = buildInstrumentSeries(
                item,
                live.price,
                live.dayChangePct,
                item.assetClass === 'stock' ? '1D' : '1M'
              );
              return (
                <TouchableOpacity style={styles.row} onPress={() => onSelect(item)} activeOpacity={0.7}>
                  <AssetLogo instrument={item} size={40} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {item.assetClass === 'stock' ? item.symbol : item.name}
                      </Text>
                      {heldIds.has(item.id) && (
                        <View style={styles.ownedPill}>
                          <Text style={styles.ownedText}>OWNED</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {item.assetClass === 'stock' ? item.name : item.category}
                      {item.assetClass === 'mf' && item.returns3y ? ` · ${item.returns3y.toFixed(1)}% 3Y` : ''}
                    </Text>
                  </View>
                  <Sparkline data={series} width={52} height={24} />
                  <View style={styles.priceCol}>
                    <Text style={styles.price}>{formatINR(live.price)}</Text>
                    <Text style={[styles.change, { color: toneFor(live.dayChangePct) }]}>
                      {formatPct(live.dayChangePct)}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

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
    height: '90%',
    backgroundColor: Colors.background,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingTop: 10,
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 20,
    paddingHorizontal: 14,
    height: 46,
    borderRadius: 14,
    backgroundColor: Colors.surfaceSubtle,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.textPrimary,
    padding: 0,
  },
  filters: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 20,
    marginTop: 12,
    marginBottom: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.surfaceSubtle,
  },
  filterChipActive: {
    backgroundColor: Colors.textPrimary,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  filterTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  separator: {
    height: 1,
    backgroundColor: Colors.borderLight,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowTitle: {
    flexShrink: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  rowSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  ownedPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: Colors.forestGreenSubtle,
  },
  ownedText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: Colors.forestGreen,
    letterSpacing: 0.4,
  },
  priceCol: {
    alignItems: 'flex-end',
    minWidth: 76,
  },
  price: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  change: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 40,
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
