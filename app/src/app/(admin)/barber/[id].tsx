import { memo, useCallback, useMemo, useState } from 'react';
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
import { SHOP_CURRENCY, type AdminLedgerItem } from '@philsalon/shared';
import { toUserErrorMessage } from '@/api/errors';
import { useAdminLedger, useAdminSummary } from '@/api/hooks';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  SkeletonList,
  SwitchRow,
} from '@/components';
import { getLedgerPresetRange, type LedgerFilters } from '@/domain/ledger';
import { addMoneyStrings, formatAedAmount, formatAedWithCurrency } from '@/domain/moneyFormat';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { hapticSelect, hapticTap } from '@/utils/haptics';

type BarberPeriod = 'day' | 'yesterday' | 'last7' | 'all';

const BarberSaleRow = memo(function BarberSaleRow({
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
      accessibilityLabel={`${datePart} at ${item.dubaiTime}, ${item.paymentMethod}, ${formatAedAmount(item.amount)} ${SHOP_CURRENCY}${item.isVoided ? ', voided' : ''}. Tap for audit history.`}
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

export default function AdminBarberSalesDetailScreen() {
  const router = useRouter();
  const { contentMaxWidth, isTablet, touchTarget } = useLayout();
  const params = useLocalSearchParams<{
    id?: string;
    name?: string;
    counterNo?: string;
    date?: string;
  }>();

  const barberId = Number(params.id);
  const validBarberId = Number.isInteger(barberId) && barberId > 0 ? barberId : null;
  const barberName = typeof params.name === 'string' && params.name ? params.name : 'Barber';
  const counterNo = typeof params.counterNo === 'string' ? params.counterNo : '';
  const initialDate = typeof params.date === 'string' && params.date ? params.date : null;

  const summaryToday = useAdminSummary();
  const todayDubai = summaryToday.data?.todayDubai ?? initialDate ?? '2026-12-08';

  const [period, setPeriod] = useState<BarberPeriod>('day');
  const [includeVoided, setIncludeVoided] = useState(false);

  const filters: LedgerFilters = useMemo(() => {
    let fromDate: string | null = null;
    let toDate: string | null = null;

    if (period === 'day') {
      const target = initialDate ?? todayDubai;
      fromDate = target;
      toDate = target;
    } else if (period === 'yesterday') {
      const range = getLedgerPresetRange('yesterday', todayDubai);
      fromDate = range.fromDate;
      toDate = range.toDate;
    } else if (period === 'last7') {
      const range = getLedgerPresetRange('last7', todayDubai);
      fromDate = range.fromDate;
      toDate = range.toDate;
    }

    return {
      fromDate,
      toDate,
      fromTime: '',
      toTime: '',
      barberId: validBarberId,
      paymentMethod: null,
      includeVoided,
    };
  }, [period, initialDate, todayDubai, validBarberId, includeVoided]);

  const ledgerQuery = useAdminLedger(filters);
  const { fetchNextPage } = ledgerQuery;

  const items = useMemo(
    () => ledgerQuery.data?.pages.flatMap((p) => p.items) ?? [],
    [ledgerQuery.data],
  );

  const totals = useMemo(() => {
    const activeItems = items.filter((item) => !item.isVoided);
    const cashAmounts = activeItems
      .filter((i) => i.paymentMethod === 'CASH')
      .map((i) => i.amount);
    const cardAmounts = activeItems
      .filter((i) => i.paymentMethod === 'CARD')
      .map((i) => i.amount);
    const tipAmounts = activeItems.map((i) => i.tip);
    const cash = addMoneyStrings(...cashAmounts);
    const card = addMoneyStrings(...cardAmounts);
    const tips = addMoneyStrings(...tipAmounts);
    const grandTotal = addMoneyStrings(cash, card, tips);
    return {
      count: activeItems.length,
      cash,
      card,
      tips,
      grandTotal,
    };
  }, [items]);

  const handleOpenEntry = useCallback(
    (id: string) => {
      router.push({
        pathname: '/(admin)/entry/[id]',
        params: { id },
      });
    },
    [router],
  );

  const renderRow = useCallback(
    ({ item }: { item: AdminLedgerItem }) => (
      <BarberSaleRow item={item} onOpen={handleOpenEntry} />
    ),
    [handleOpenEntry],
  );

  return (
    <View style={styles.root}>
      <View style={[styles.container, { maxWidth: contentMaxWidth }]}>
        <View style={styles.subHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to Barber Sales"
            onPress={() => {
              hapticTap();
              router.replace('/(admin)/sales');
            }}
            hitSlop={4}
            style={({ pressed }) => [
              styles.backBtn,
              { minHeight: touchTarget },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="chevron-back"
              size={20}
              color={colors.textPrimary}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <AppText variant="label" tone="primary">
              Sales
            </AppText>
          </Pressable>

          <View style={styles.barberPill}>
            {counterNo ? (
              <AppText variant="caption" tone="accent" tabular dense style={styles.counterLabel}>
                C{counterNo}
              </AppText>
            ) : null}
            <AppText variant="label" tone="primary" numberOfLines={1} dense>
              {barberName}
            </AppText>
          </View>
        </View>

        <View style={styles.filterSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pillsRow}
          >
            {(
              [
                {
                  id: 'day',
                  label: !initialDate || initialDate === todayDubai ? 'Today' : initialDate,
                },
                { id: 'yesterday', label: 'Yesterday' },
                { id: 'last7', label: 'Last 7 days' },
                { id: 'all', label: 'All time' },
              ] as const
            ).map((opt) => {
              const active = period === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    hapticSelect();
                    setPeriod(opt.id);
                  }}
                  style={[styles.pill, active && styles.pillActive]}
                >
                  <AppText
                    variant="caption"
                    tone={active ? 'inverse' : 'secondary'}
                    dense
                    style={styles.pillText}
                  >
                    {opt.label}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>

          <SwitchRow
            label="Include voided entries"
            value={includeVoided}
            onValueChange={setIncludeVoided}
          />
        </View>

        {ledgerQuery.isPending ? (
          <SkeletonList rows={5} label="Loading barber sales" />
        ) : ledgerQuery.isError ? (
          <ErrorState
            title="Could not load barber sales"
            message={toUserErrorMessage(
              ledgerQuery.error,
              'Could not load barber sales. Pull down or tap retry.',
            )}
            onRetry={() => {
              void ledgerQuery.refetch();
            }}
          />
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            renderItem={renderRow}
            initialNumToRender={12}
            windowSize={7}
            ListHeaderComponent={
              <Card raised style={styles.summaryCard}>
                <View style={styles.summaryHeader}>
                  <AppText variant="label" tone="accent" dense>
                    BARBER TOTAL{ledgerQuery.hasNextPage ? ' (LOADED)' : ''}
                  </AppText>
                  <AppText variant="caption" tone="secondary" dense tabular>
                    {totals.count} {totals.count === 1 ? 'sale' : 'sales'}
                  </AppText>
                </View>
                <AppText variant="numeralLarge" tone="primary" dense>
                  {formatAedWithCurrency(totals.grandTotal)}
                </AppText>
                <View style={styles.summarySplit}>
                  <AppText variant="caption" tone="secondary" tabular dense>
                    Cash {formatAedAmount(totals.cash)}
                  </AppText>
                  <AppText variant="caption" tone="secondary" tabular dense>
                    Card {formatAedAmount(totals.card)}
                  </AppText>
                  <AppText variant="caption" tone="accent" tabular dense>
                    Tips {formatAedAmount(totals.tips)}
                  </AppText>
                </View>
              </Card>
            }
            contentContainerStyle={[
              styles.listContent,
              items.length === 0 && styles.emptyContainer,
              isTablet && styles.listTablet,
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
                icon="receipt-outline"
                title="No sales for this period"
                hint="Switch to All time or select another date range."
              />
            }
          />
        )}
      </View>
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
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingRight: spacing.md,
  },
  pressed: {
    opacity: 0.7,
  },
  barberPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.accentTint,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  counterLabel: {
    fontWeight: '700',
  },
  filterSection: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  pillsRow: {
    gap: spacing.sm,
  },
  pill: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    justifyContent: 'center',
  },
  pillActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  pillText: {
    fontWeight: '600',
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  listTablet: {
    paddingHorizontal: spacing.xl,
  },
  summaryCard: {
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  summaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summarySplit: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs + 2,
    marginTop: spacing.xs,
  },
  separator: {
    height: spacing.md,
  },
  emptyContainer: {
    flexGrow: 1,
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
    backgroundColor: colors.background,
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
