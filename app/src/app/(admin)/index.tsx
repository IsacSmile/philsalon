import { useCallback, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { SHOP_CURRENCY } from '@philsalon/shared';
import { toUserErrorMessage } from '@/api/errors';
import { useAdminSummary } from '@/api/hooks';
import {
  AppText,
  CalendarPickerModal,
  Card,
  ErrorState,
  LoadingState,
} from '@/components';
import { canGoNextDubaiDate, formatDubaiDateLabel, stepDubaiDate } from '@/domain/dates';
import { formatAedAmount, formatAedWithCurrency } from '@/domain/moneyFormat';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { hapticTap } from '@/utils/haptics';

export default function DailyClosingScreen() {
  const router = useRouter();
  const { isTablet, isLandscape, isShortHeight, contentMaxWidth, touchTarget } = useLayout();
  const [selectedDate, setSelectedDate] = useState<string | undefined>(undefined);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const summaryQuery = useAdminSummary(selectedDate);
  const refetchSummary = summaryQuery.refetch;

  useFocusEffect(
    useCallback(() => {
      void refetchSummary();
    }, [refetchSummary]),
  );

  const data = summaryQuery.data;
  const effectiveDate = selectedDate ?? data?.date;
  const todayDubai = data?.todayDubai;
  const canGoNext =
    Boolean(effectiveDate && todayDubai) &&
    canGoNextDubaiDate(effectiveDate!, todayDubai!);

  const handleStep = (delta: -1 | 1) => {
    if (!effectiveDate || !todayDubai) return;
    hapticTap();
    const next = stepDubaiDate(effectiveDate, delta, todayDubai);
    setSelectedDate(next === todayDubai ? undefined : next);
  };

  const twoColCards = isTablet || isLandscape;

  return (
    <View style={styles.root}>
      <View style={[styles.container, { maxWidth: contentMaxWidth }]}>
        <View style={[styles.dateBar, isShortHeight && styles.dateBarCompact]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous day"
            disabled={!effectiveDate || !todayDubai || summaryQuery.isPending}
            onPress={() => handleStep(-1)}
            hitSlop={4}
            style={({ pressed }) => [
              styles.dateNavBtn,
              { minWidth: touchTarget, minHeight: touchTarget },
              pressed && styles.btnPressed,
              (!effectiveDate || !todayDubai) && styles.btnDisabled,
            ]}
          >
            <Ionicons
              name="chevron-back"
              size={22}
              color={colors.textPrimary}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open calendar date picker"
            disabled={!effectiveDate || !todayDubai}
            onPress={() => {
              hapticTap();
              setCalendarOpen(true);
            }}
            style={({ pressed }) => [
              styles.dateCenterBtn,
              { minHeight: touchTarget },
              pressed && styles.btnPressed,
            ]}
          >
            <View style={styles.dateTitleRow}>
              <Ionicons
                name="calendar-outline"
                size={18}
                color={colors.accent}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
              <AppText variant="heading" tone="primary" numberOfLines={1} dense>
                {effectiveDate && todayDubai
                  ? formatDubaiDateLabel(effectiveDate, todayDubai)
                  : 'Today'}
              </AppText>
            </View>
            {effectiveDate ? (
              <AppText variant="caption" tone="secondary" tabular dense>
                {effectiveDate} · Tap to pick date
              </AppText>
            ) : null}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next day"
            disabled={!canGoNext || summaryQuery.isPending}
            onPress={() => handleStep(1)}
            hitSlop={4}
            style={({ pressed }) => [
              styles.dateNavBtn,
              { minWidth: touchTarget, minHeight: touchTarget },
              pressed && canGoNext && styles.btnPressed,
              !canGoNext && styles.btnDisabled,
            ]}
          >
            <Ionicons
              name="chevron-forward"
              size={22}
              color={canGoNext ? colors.textPrimary : colors.textDisabled}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
          </Pressable>
        </View>

        {summaryQuery.isPending ? (
          <LoadingState message="Loading daily closing..." />
        ) : summaryQuery.isError ? (
          <ErrorState
            title="Could not load closing summary"
            message={toUserErrorMessage(
              summaryQuery.error,
              'Could not load closing summary. Pull down or tap retry.',
            )}
            onRetry={() => {
              void summaryQuery.refetch();
            }}
          />
        ) : data ? (
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              isTablet && styles.scrollContentTablet,
            ]}
            refreshControl={
              <RefreshControl
                refreshing={summaryQuery.isRefetching}
                onRefresh={() => {
                  void summaryQuery.refetch();
                }}
                tintColor={colors.accent}
                colors={[colors.accent]}
              />
            }
          >
            <View style={styles.metaBar}>
              <AppText variant="caption" tone="secondary">
                Updated {data.updatedDubaiTime}
              </AppText>
              {data.voidedCount > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${data.voidedCount} voided entries. Tap to view in ledger.`}
                  onPress={() => {
                    hapticTap();
                    router.push({
                      pathname: '/(admin)/ledger',
                      params: {
                        date: data.date,
                        includeVoided: 'true',
                      },
                    });
                  }}
                  hitSlop={4}
                  style={({ pressed }) => [
                    styles.voidChip,
                    { minHeight: 36 },
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Ionicons
                    name="alert-circle-outline"
                    size={16}
                    color={colors.danger}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  />
                  <AppText variant="caption" tone="danger" dense style={styles.voidChipText}>
                    {data.voidedCount} voided {data.voidedCount === 1 ? 'entry' : 'entries'}
                  </AppText>
                </Pressable>
              ) : null}
            </View>

            <View style={[styles.cardsGrid, twoColCards && styles.cardsGridTwoCol]}>
              <View
                style={[styles.cardWrap, twoColCards && styles.cardHalf]}
                accessible
                accessibilityLabel={`Cash collected ${formatAedAmount(data.totals.cashCollected)} ${SHOP_CURRENCY}, sales ${formatAedAmount(data.totals.cash)}, tips ${formatAedAmount(data.totals.cashTips)}`}
              >
                <Card style={styles.metricCard}>
                  <View style={styles.cardHeader}>
                    <AppText variant="label" tone="secondary">
                      CASH COLLECTED
                    </AppText>
                    <Ionicons
                      name="cash-outline"
                      size={20}
                      color={colors.accent}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                    />
                  </View>
                  <AppText variant="numeralLarge" tone="primary" dense>
                    {SHOP_CURRENCY} {formatAedAmount(data.totals.cashCollected)}
                  </AppText>
                  <AppText variant="caption" tone="accent">
                    Cash to expect in drawer
                  </AppText>
                  <AppText variant="caption" tone="secondary" tabular>
                    Sales {formatAedAmount(data.totals.cash)} + Tips{' '}
                    {formatAedAmount(data.totals.cashTips)}
                  </AppText>
                </Card>
              </View>

              <View
                style={[styles.cardWrap, twoColCards && styles.cardHalf]}
                accessible
                accessibilityLabel={`Card collected ${formatAedAmount(data.totals.cardCollected)} ${SHOP_CURRENCY}, sales ${formatAedAmount(data.totals.card)}, tips ${formatAedAmount(data.totals.cardTips)}`}
              >
                <Card style={styles.metricCard}>
                  <View style={styles.cardHeader}>
                    <AppText variant="label" tone="secondary">
                      CARD COLLECTED
                    </AppText>
                    <Ionicons
                      name="card-outline"
                      size={20}
                      color={colors.accent}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                    />
                  </View>
                  <AppText variant="numeralLarge" tone="primary" dense>
                    {SHOP_CURRENCY} {formatAedAmount(data.totals.cardCollected)}
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    Card terminal total
                  </AppText>
                  <AppText variant="caption" tone="secondary" tabular>
                    Sales {formatAedAmount(data.totals.card)} + Tips{' '}
                    {formatAedAmount(data.totals.cardTips)}
                  </AppText>
                </Card>
              </View>
            </View>

            <View style={[styles.cardsGrid, styles.subCardsGrid, twoColCards && styles.cardsGridTwoCol]}>
              <View
                style={[styles.cardWrap, twoColCards && styles.cardThird]}
                accessible
                accessibilityLabel={`Grand total ${formatAedAmount(data.totals.grandTotal)} ${SHOP_CURRENCY}`}
              >
                <Card raised style={styles.metricCard}>
                  <AppText variant="label" tone="accent">
                    GRAND TOTAL
                  </AppText>
                  <AppText variant="numeralMedium" tone="accent">
                    {formatAedWithCurrency(data.totals.grandTotal)}
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    Sales + Tips collected
                  </AppText>
                </Card>
              </View>

              <View
                style={[styles.cardWrap, twoColCards && styles.cardThird]}
                accessible
                accessibilityLabel={`Total tips ${formatAedAmount(data.totals.totalTips)} ${SHOP_CURRENCY}`}
              >
                <Card style={styles.metricCard}>
                  <AppText variant="label" tone="secondary">
                    TOTAL TIPS
                  </AppText>
                  <AppText variant="numeralMedium" tone="primary">
                    {formatAedWithCurrency(data.totals.totalTips)}
                  </AppText>
                  <AppText variant="caption" tone="secondary" tabular>
                    Cash {formatAedAmount(data.totals.cashTips)} · Card{' '}
                    {formatAedAmount(data.totals.cardTips)}
                  </AppText>
                </Card>
              </View>

              <View
                style={[styles.cardWrap, twoColCards && styles.cardThird]}
                accessible
                accessibilityLabel={`Customer count ${data.totals.customerCount}`}
              >
                <Card style={styles.metricCard}>
                  <AppText variant="label" tone="secondary">
                    CUSTOMERS
                  </AppText>
                  <AppText variant="numeralMedium" tone="primary">
                    {data.totals.customerCount}
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    Completed entries
                  </AppText>
                </Card>
              </View>
            </View>

            <AppText variant="label" tone="secondary" style={styles.sectionTitle}>
              PER-BARBER BREAKDOWN
            </AppText>

            {isTablet ? (
              <Card style={styles.tableCard}>
                <View style={[styles.tableRow, styles.tableHeader]}>
                  <AppText variant="caption" tone="secondary" style={styles.colCounter}>
                    COUNTER
                  </AppText>
                  <AppText variant="caption" tone="secondary" style={styles.colBarber}>
                    BARBER
                  </AppText>
                  <AppText variant="caption" tone="secondary" style={styles.colNum}>
                    CUST
                  </AppText>
                  <AppText variant="caption" tone="secondary" style={styles.colMoney}>
                    CASH
                  </AppText>
                  <AppText variant="caption" tone="secondary" style={styles.colMoney}>
                    CARD
                  </AppText>
                  <AppText variant="caption" tone="secondary" style={styles.colMoney}>
                    TIPS (C/D)
                  </AppText>
                </View>

                {data.perBarber.map((row) => (
                  <View key={row.barberId} style={styles.tableRow}>
                    <AppText variant="label" tone="accent" tabular dense style={styles.colCounter}>
                      C{row.counterNo}
                    </AppText>
                    <AppText variant="body" tone="primary" numberOfLines={1} dense style={styles.colBarber}>
                      {row.name}
                    </AppText>
                    <AppText variant="body" tone="primary" tabular dense style={styles.colNum}>
                      {row.customers}
                    </AppText>
                    <AppText variant="body" tone="primary" tabular dense style={styles.colMoney}>
                      {formatAedAmount(row.cash)}
                    </AppText>
                    <AppText variant="body" tone="primary" tabular dense style={styles.colMoney}>
                      {formatAedAmount(row.card)}
                    </AppText>
                    <AppText variant="caption" tone="secondary" tabular dense style={styles.colMoney}>
                      {formatAedAmount(row.cashTips)} / {formatAedAmount(row.cardTips)}
                    </AppText>
                  </View>
                ))}
              </Card>
            ) : (
              <View style={styles.barberCardsList}>
                {data.perBarber.map((row) => (
                  <Card key={row.barberId} style={styles.barberRowCard}>
                    <View style={styles.barberRowTop}>
                      <View style={styles.counterBadge}>
                        <AppText variant="label" tone="accent" tabular>
                          C{row.counterNo}
                        </AppText>
                      </View>
                      <AppText variant="heading" tone="primary" style={styles.barberName}>
                        {row.name}
                      </AppText>
                      <AppText variant="label" tone="secondary" tabular>
                        {row.customers} {row.customers === 1 ? 'cust' : 'custs'}
                      </AppText>
                    </View>

                    <View style={styles.barberMetricsRow}>
                      <View style={styles.barberMetric}>
                        <AppText variant="caption" tone="secondary">
                          Cash
                        </AppText>
                        <AppText variant="label" tone="primary" tabular>
                          {formatAedAmount(row.cash)}
                        </AppText>
                      </View>
                      <View style={styles.barberMetric}>
                        <AppText variant="caption" tone="secondary">
                          Card
                        </AppText>
                        <AppText variant="label" tone="primary" tabular>
                          {formatAedAmount(row.card)}
                        </AppText>
                      </View>
                      <View style={styles.barberMetric}>
                        <AppText variant="caption" tone="secondary">
                          Tips (Cash / Card)
                        </AppText>
                        <AppText variant="label" tone="accent" tabular>
                          {formatAedAmount(row.cashTips)} / {formatAedAmount(row.cardTips)}
                        </AppText>
                      </View>
                    </View>
                  </Card>
                ))}
              </View>
            )}
          </ScrollView>
        ) : null}
      </View>

      {effectiveDate && todayDubai ? (
        <CalendarPickerModal
          visible={calendarOpen}
          selectedDate={effectiveDate}
          todayDubai={todayDubai}
          title="Select Closing Date"
          onSelect={(dateStr) => {
            setSelectedDate(dateStr === todayDubai ? undefined : dateStr);
          }}
          onClose={() => setCalendarOpen(false)}
        />
      ) : null}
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
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  dateBarCompact: {
    paddingVertical: spacing.xs,
  },
  dateNavBtn: {
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCenterBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
  },
  dateTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  btnPressed: {
    borderColor: colors.accent,
    opacity: 0.85,
  },
  btnDisabled: {
    opacity: 0.35,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  scrollContentTablet: {
    paddingHorizontal: spacing.xl,
  },
  metaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  voidChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.dangerTint,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  voidChipText: {
    fontWeight: '600',
  },
  cardsGrid: {
    gap: spacing.md,
  },
  cardsGridTwoCol: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  subCardsGrid: {
    marginTop: 0,
  },
  cardWrap: {
    width: '100%',
  },
  cardHalf: {
    flex: 1,
    minWidth: 260,
  },
  cardThird: {
    flex: 1,
    minWidth: 200,
  },
  metricCard: {
    gap: spacing.xs,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    marginTop: spacing.md,
    letterSpacing: 0.7,
  },
  tableCard: {
    padding: 0,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  tableHeader: {
    borderTopWidth: 0,
    backgroundColor: colors.surfaceRaised,
  },
  colCounter: {
    width: 72,
  },
  colBarber: {
    flex: 1.5,
  },
  colNum: {
    width: 60,
    textAlign: 'right',
  },
  colMoney: {
    flex: 1,
    textAlign: 'right',
  },
  barberCardsList: {
    gap: spacing.md,
  },
  barberRowCard: {
    gap: spacing.md,
  },
  barberRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  counterBadge: {
    backgroundColor: colors.accentTint,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  barberName: {
    flex: 1,
  },
  barberMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  barberMetric: {
    gap: 2,
  },
});
