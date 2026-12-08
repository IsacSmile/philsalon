import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SHOP_CURRENCY, type AdminLedgerItem, type PaymentMethod } from '@philsalon/shared';
import { toUserErrorMessage } from '@/api/errors';
import { useAdminBarbers, useAdminLedger, useAdminSummary } from '@/api/hooks';
import {
  AppText,
  Button,
  CalendarPickerModal,
  Card,
  EmptyState,
  ErrorState,
  SkeletonList,
  SwitchRow,
  TimeKeypadModal,
} from '@/components';
import {
  getLedgerPresetRange,
  type LedgerFilters,
  type LedgerPreset,
} from '@/domain/ledger';
import { formatAedAmount } from '@/domain/moneyFormat';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { hapticSelect, hapticTap } from '@/utils/haptics';

const LedgerListRow = memo(function LedgerListRow({
  item,
  onOpen,
}: {
  item: AdminLedgerItem;
  onOpen: (id: string) => void;
}) {
  const hasTip = item.tip !== '0.00';
  const isEdited = item.editCount > 0 && item.editedDubaiTime;
  const datePart = item.createdAt.slice(0, 10);

  return (
    <Card
      onPress={() => onOpen(item.id)}
      accessibilityLabel={`Counter ${item.counterNo}, ${item.barberName}, ${item.paymentMethod}, ${formatAedAmount(item.amount)} ${SHOP_CURRENCY}${item.isVoided ? ', voided' : ''}. Tap for audit details.`}
      style={item.isVoided ? styles.voidedCard : undefined}
    >
      <View style={styles.rowTop}>
        <View style={styles.rowMeta}>
          <AppText variant="label" tone="primary" tabular dense>
            {item.dubaiTime}
          </AppText>
          <AppText variant="caption" tone="secondary" tabular dense>
            {datePart}
          </AppText>
          <View style={styles.methodBadge}>
            <Ionicons
              name={item.paymentMethod === 'CASH' ? 'cash-outline' : 'card-outline'}
              size={14}
              color={colors.accent}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <AppText variant="caption" tone="accent" dense>
              {item.paymentMethod === 'CASH' ? 'Cash' : 'Card'}
            </AppText>
          </View>
        </View>

        <View style={styles.amountCol}>
          <AppText
            variant="numeralMedium"
            tone={item.isVoided ? 'disabled' : 'primary'}
            dense
            style={item.isVoided ? styles.strikeText : undefined}
          >
            {SHOP_CURRENCY} {formatAedAmount(item.amount)}
          </AppText>
          {hasTip ? (
            <AppText variant="caption" tone={item.isVoided ? 'disabled' : 'accent'} tabular dense>
              + {SHOP_CURRENCY} {formatAedAmount(item.tip)} tip
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={styles.barberLine}>
        <AppText variant="body" tone="primary">
          Counter {item.counterNo} - {item.barberName}
        </AppText>
        {item.isVoided ? (
          <View style={styles.voidedBadge}>
            <AppText variant="caption" tone="danger" dense>
              Voided
            </AppText>
          </View>
        ) : isEdited ? (
          <View style={styles.editedBadge}>
            <AppText variant="caption" tone="secondary" dense>
              Edited {item.editedDubaiTime}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.chipsRow}>
        {item.services.map((svc, idx) => (
          <View key={`${svc.id}-${idx}`} style={styles.chip}>
            <AppText variant="caption" tone="secondary" dense>
              {svc.name}
            </AppText>
          </View>
        ))}
      </View>
    </Card>
  );
});

const INITIAL_FILTERS: LedgerFilters = {
  fromDate: null,
  toDate: null,
  fromTime: '',
  toTime: '',
  barberId: null,
  paymentMethod: null,
  includeVoided: true,
};

export default function AdminLedgerScreen() {
  const router = useRouter();
  const { contentMaxWidth, isTablet, isShortHeight, touchTarget } = useLayout();

  const params = useLocalSearchParams<{ date?: string; includeVoided?: string }>();
  const [filters, setFilters] = useState<LedgerFilters>(INITIAL_FILTERS);
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  const [calendarTarget, setCalendarTarget] = useState<'from' | 'to' | null>(null);
  const [timeTarget, setTimeTarget] = useState<'from' | 'to' | null>(null);

  // Sync incoming navigation params from Daily Closing's "N voided entries" link
  useEffect(() => {
    const paramDate = typeof params.date === 'string' && params.date ? params.date : null;
    const paramVoided =
      params.includeVoided === 'true'
        ? true
        : params.includeVoided === 'false'
          ? false
          : undefined;
    if (paramDate || paramVoided !== undefined) {
      setFilters((prev) => ({
        ...prev,
        fromDate: paramDate ?? prev.fromDate,
        toDate: paramDate ?? prev.toDate,
        fromTime: paramDate ? '' : prev.fromTime,
        toTime: paramDate ? '' : prev.toTime,
        includeVoided: paramVoided ?? prev.includeVoided,
      }));
    }
  }, [params.date, params.includeVoided]);

  const summaryForToday = useAdminSummary();
  const todayDubai = summaryForToday.data?.todayDubai ?? '2026-12-08';

  const barbersQuery = useAdminBarbers();
  const ledgerQuery = useAdminLedger(filters);
  const { fetchNextPage } = ledgerQuery;

  const items = useMemo(
    () => ledgerQuery.data?.pages.flatMap((p) => p.items) ?? [],
    [ledgerQuery.data],
  );

  const applyPreset = (preset: LedgerPreset) => {
    hapticSelect();
    const { fromDate, toDate } = getLedgerPresetRange(preset, todayDubai);
    setFilters((prev) => ({
      ...prev,
      fromDate,
      toDate,
      fromTime: '',
      toTime: '',
    }));
  };

  const clearFilters = useCallback(() => {
    hapticTap();
    setFilters(INITIAL_FILTERS);
  }, []);

  const handleOpenEntry = useCallback(
    (id: string) => {
      router.push({
        pathname: '/(admin)/entry/[id]',
        params: { id },
      });
    },
    [router],
  );

  const renderLedgerRow = useCallback(
    ({ item }: { item: AdminLedgerItem }) => (
      <LedgerListRow item={item} onOpen={handleOpenEntry} />
    ),
    [handleOpenEntry],
  );

  const summaryParts: string[] = [];
  if (filters.fromDate || filters.toDate) {
    const fromText = filters.fromDate
      ? `${filters.fromDate}${filters.fromTime ? ` ${filters.fromTime}` : ''}`
      : 'Start';
    const toText = filters.toDate
      ? `${filters.toDate}${filters.toTime ? ` ${filters.toTime}` : ''}`
      : 'Now';
    summaryParts.push(`${fromText} → ${toText}`);
  } else {
    summaryParts.push('All dates');
  }
  if (filters.barberId !== null) {
    const b = barbersQuery.data?.find((x) => x.id === filters.barberId);
    summaryParts.push(b ? `C${b.counterNo} ${b.name}` : `Barber #${filters.barberId}`);
  }
  if (filters.paymentMethod) {
    summaryParts.push(filters.paymentMethod === 'CASH' ? 'Cash' : 'Card');
  }
  if (!filters.includeVoided) {
    summaryParts.push('Active only');
  }

  return (
    <View style={styles.root}>
      <View style={[styles.container, { maxWidth: contentMaxWidth }]}>
        <View style={[styles.filterHeader, isShortHeight && styles.filterHeaderCompact]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle ledger filters"
            accessibilityState={{ expanded: filtersExpanded }}
            onPress={() => {
              hapticTap();
              setFiltersExpanded((prev) => !prev);
            }}
            style={[styles.filterSummaryBtn, { minHeight: touchTarget }]}
          >
            <Ionicons
              name="options-outline"
              size={18}
              color={colors.accent}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <AppText variant="caption" tone="primary" numberOfLines={1} dense style={styles.flex1}>
              {summaryParts.join(' · ')}
            </AppText>
            <Ionicons
              name={filtersExpanded ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={colors.textSecondary}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
          </Pressable>

          <Button title="Clear" variant="ghost" onPress={clearFilters} />
        </View>

        {filtersExpanded ? (
          <ScrollView
            style={[styles.filtersDrawerScroll, isShortHeight && styles.filtersDrawerShort]}
            contentContainerStyle={styles.filtersDrawer}
            keyboardShouldPersistTaps="handled"
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              {(['today', 'yesterday', 'last7'] as const).map((preset) => (
                <Pressable
                  key={preset}
                  accessibilityRole="button"
                  onPress={() => applyPreset(preset)}
                  style={[styles.pill, { minHeight: 38 }]}
                >
                  <AppText variant="caption" tone="primary" dense>
                    {preset === 'today'
                      ? 'Today'
                      : preset === 'yesterday'
                        ? 'Yesterday'
                        : 'Last 7 days'}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>

            <View style={styles.dateRangeRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="From date"
                onPress={() => {
                  hapticTap();
                  setCalendarTarget('from');
                }}
                style={[styles.rangeBox, { minHeight: touchTarget }]}
              >
                <AppText variant="caption" tone="secondary" dense>
                  From date
                </AppText>
                <AppText variant="label" tone="primary" tabular dense>
                  {filters.fromDate ?? 'Any'}
                </AppText>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="From time"
                disabled={!filters.fromDate}
                onPress={() => {
                  hapticTap();
                  setTimeTarget('from');
                }}
                style={[
                  styles.rangeBoxSmall,
                  { minHeight: touchTarget },
                  !filters.fromDate && styles.disabledBox,
                ]}
              >
                <AppText variant="caption" tone="secondary" dense>
                  Time
                </AppText>
                <AppText variant="label" tone="primary" tabular dense>
                  {filters.fromTime || '00:00'}
                </AppText>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="To date"
                onPress={() => {
                  hapticTap();
                  setCalendarTarget('to');
                }}
                style={[styles.rangeBox, { minHeight: touchTarget }]}
              >
                <AppText variant="caption" tone="secondary" dense>
                  To date
                </AppText>
                <AppText variant="label" tone="primary" tabular dense>
                  {filters.toDate ?? 'Any'}
                </AppText>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="To time"
                disabled={!filters.toDate}
                onPress={() => {
                  hapticTap();
                  setTimeTarget('to');
                }}
                style={[
                  styles.rangeBoxSmall,
                  { minHeight: touchTarget },
                  !filters.toDate && styles.disabledBox,
                ]}
              >
                <AppText variant="caption" tone="secondary" dense>
                  Time
                </AppText>
                <AppText variant="label" tone="primary" tabular dense>
                  {filters.toTime || '23:59'}
                </AppText>
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: filters.barberId === null }}
                onPress={() => {
                  hapticSelect();
                  setFilters((prev) => ({ ...prev, barberId: null }));
                }}
                style={[
                  styles.pill,
                  filters.barberId === null && styles.pillActive,
                ]}
              >
                <AppText
                  variant="caption"
                  tone={filters.barberId === null ? 'accent' : 'secondary'}
                  dense
                >
                  All Barbers
                </AppText>
              </Pressable>
              {(barbersQuery.data ?? []).map((b) => {
                const active = filters.barberId === b.id;
                return (
                  <Pressable
                    key={b.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      hapticSelect();
                      setFilters((prev) => ({ ...prev, barberId: b.id }));
                    }}
                    style={[styles.pill, active && styles.pillActive]}
                  >
                    <AppText variant="caption" tone={active ? 'accent' : 'secondary'} dense>
                      C{b.counterNo} · {b.name}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.methodVoidRow}>
              <View style={styles.methodChips}>
                {([null, 'CASH', 'CARD'] as Array<PaymentMethod | null>).map((m) => {
                  const active = filters.paymentMethod === m;
                  return (
                    <Pressable
                      key={m ?? 'ALL'}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        hapticSelect();
                        setFilters((prev) => ({ ...prev, paymentMethod: m }));
                      }}
                      style={[styles.pill, active && styles.pillActive]}
                    >
                      <AppText variant="caption" tone={active ? 'accent' : 'secondary'} dense>
                        {m === null ? 'All' : m === 'CASH' ? 'Cash' : 'Card'}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <SwitchRow
              label="Include voided entries"
              value={filters.includeVoided}
              onValueChange={(next) =>
                setFilters((prev) => ({ ...prev, includeVoided: next }))
              }
            />
          </ScrollView>
        ) : null}

        {ledgerQuery.isPending ? (
          <SkeletonList rows={5} label="Loading ledger" />
        ) : ledgerQuery.isError ? (
          <ErrorState
            title="Could not load ledger"
            message={toUserErrorMessage(
              ledgerQuery.error,
              'Could not load ledger. Pull down or tap retry.',
            )}
            onRetry={() => {
              void ledgerQuery.refetch();
            }}
          />
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            renderItem={renderLedgerRow}
            initialNumToRender={12}
            windowSize={7}
            contentContainerStyle={[
              styles.listContent,
              items.length === 0 && styles.emptyContainer,
              isTablet && styles.listContentTablet,
            ]}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            onEndReachedThreshold={0.35}
            onEndReached={() => {
              if (
                ledgerQuery.hasNextPage &&
                !ledgerQuery.isFetchingNextPage &&
                !ledgerQuery.isFetchNextPageError
              ) {
                void fetchNextPage();
              }
            }}
            refreshControl={
              <RefreshControl
                refreshing={ledgerQuery.isRefetching && !ledgerQuery.isFetchingNextPage}
                onRefresh={() => {
                  void ledgerQuery.refetch();
                }}
                tintColor={colors.accent}
                colors={[colors.accent]}
              />
            }
            ListFooterComponent={
              ledgerQuery.isFetchingNextPage ? (
                <View style={styles.footerPad}>
                  <ActivityIndicator color={colors.accent} />
                </View>
              ) : ledgerQuery.isFetchNextPageError ? (
                <View style={styles.footerPad}>
                  <Button
                    title="Retry loading more"
                    variant="secondary"
                    onPress={() => {
                      void fetchNextPage();
                    }}
                  />
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              <EmptyState
                icon="list-outline"
                title="No entries match these filters"
                hint="Try clearing filters or selecting a wider date range."
                actionLabel="Clear filters"
                onAction={clearFilters}
              />
            }
          />
        )}
      </View>

      <CalendarPickerModal
        visible={calendarTarget !== null}
        selectedDate={
          calendarTarget === 'from' ? filters.fromDate : filters.toDate
        }
        todayDubai={todayDubai}
        title={calendarTarget === 'from' ? 'Select From Date' : 'Select To Date'}
        onSelect={(dateStr) => {
          setFilters((prev) => {
            if (calendarTarget === 'from') {
              const nextTo = prev.toDate && prev.toDate < dateStr ? dateStr : prev.toDate;
              return { ...prev, fromDate: dateStr, toDate: nextTo };
            }
            const nextFrom = prev.fromDate && prev.fromDate > dateStr ? dateStr : prev.fromDate;
            return { ...prev, fromDate: nextFrom, toDate: dateStr };
          });
        }}
        onClose={() => setCalendarTarget(null)}
      />

      <TimeKeypadModal
        visible={timeTarget !== null}
        title={timeTarget === 'from' ? 'From Time (Dubai)' : 'To Time (Dubai)'}
        initialTime={timeTarget === 'from' ? filters.fromTime : filters.toTime}
        onApply={(hhmm) => {
          setFilters((prev) =>
            timeTarget === 'from'
              ? { ...prev, fromTime: hhmm }
              : { ...prev, toTime: hhmm },
          );
        }}
        onClose={() => setTimeTarget(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
  },
  container: {
    flex: 1,
    width: '100%',
  },
  flex1: {
    flex: 1,
  },
  filterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  filterHeaderCompact: {
    paddingVertical: spacing.xs,
  },
  filtersDrawerScroll: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
    flexGrow: 0,
  },
  filtersDrawerShort: {
    maxHeight: 210,
  },
  filterSummaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
  },
  filtersDrawer: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  chipsScroll: {
    gap: spacing.sm,
  },
  pill: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    justifyContent: 'center',
  },
  pillActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentTint,
  },
  dateRangeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  rangeBox: {
    flex: 1.3,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    justifyContent: 'center',
  },
  rangeBoxSmall: {
    flex: 0.9,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    justifyContent: 'center',
  },
  disabledBox: {
    opacity: 0.4,
  },
  methodVoidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  methodChips: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  listContentTablet: {
    paddingHorizontal: spacing.xl,
  },
  separator: {
    height: spacing.md,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  voidedCard: {
    opacity: 0.55,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  rowMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  methodBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accentTint,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  amountCol: {
    alignItems: 'flex-end',
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
  barberLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  editedBadge: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  voidedBadge: {
    backgroundColor: colors.dangerTint,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.danger,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  chip: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  footerPad: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
  },
});

