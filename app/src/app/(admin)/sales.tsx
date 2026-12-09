import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { SHOP_CURRENCY } from '@philsalon/shared';
import { toUserErrorMessage } from '@/api/errors';
import { useAdminSummary } from '@/api/hooks';
import {
  AppText,
  CalendarPickerModal,
  Card,
  EmptyState,
  ErrorState,
  SkeletonList,
} from '@/components';
import { canGoNextDubaiDate, formatDubaiDateLabel, stepDubaiDate } from '@/domain/dates';
import {
  addMoneyStrings,
  computeBarberCollectedTotal,
  formatAedAmount,
  formatAedWithCurrency,
} from '@/domain/moneyFormat';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { hapticTap } from '@/utils/haptics';

export default function AdminSalesScreen() {
  const router = useRouter();
  const { isTablet, isShortHeight, contentMaxWidth, touchTarget } = useLayout();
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
          <SkeletonList rows={5} label="Loading sales by barber" />
        ) : summaryQuery.isError ? (
          <ErrorState
            title="Could not load barber sales"
            message={toUserErrorMessage(
              summaryQuery.error,
              'Could not load sales. Pull down or tap retry.',
            )}
            onRetry={() => {
              void summaryQuery.refetch();
            }}
          />
        ) : data ? (
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              isTablet && styles.scrollTablet,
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
            <Card raised style={styles.totalCard}>
              <View style={styles.totalHeader}>
                <AppText variant="label" tone="accent" dense>
                  TOTAL MONEY COLLECTED
                </AppText>
                <AppText variant="caption" tone="secondary" dense>
                  {data.totals.customerCount}{' '}
                  {data.totals.customerCount === 1 ? 'customer' : 'customers'}
                </AppText>
              </View>
              <AppText variant="numeralLarge" tone="primary" dense>
                {formatAedWithCurrency(data.totals.grandTotal)}
              </AppText>
              <View style={styles.splitRow}>
                <View style={styles.splitPill}>
                  <AppText variant="caption" tone="secondary" dense>
                    Cash
                  </AppText>
                  <AppText variant="label" tone="primary" tabular dense>
                    {formatAedAmount(data.totals.cashCollected)}
                  </AppText>
                </View>
                <View style={styles.splitPill}>
                  <AppText variant="caption" tone="secondary" dense>
                    Card
                  </AppText>
                  <AppText variant="label" tone="primary" tabular dense>
                    {formatAedAmount(data.totals.cardCollected)}
                  </AppText>
                </View>
                <View style={styles.splitPill}>
                  <AppText variant="caption" tone="secondary" dense>
                    Tips
                  </AppText>
                  <AppText variant="label" tone="accent" tabular dense>
                    {formatAedAmount(data.totals.totalTips)}
                  </AppText>
                </View>
              </View>
            </Card>

            <AppText variant="label" tone="secondary" style={styles.sectionTitle}>
              BARBER SALES ({data.perBarber.length})
            </AppText>

            {data.perBarber.length === 0 ? (
              <EmptyState
                icon="people-outline"
                title="No barbers found"
                hint="Add barbers from the Barbers tab."
              />
            ) : (
              <View style={styles.barberList}>
                {data.perBarber.map((row) => {
                  const totalMoney = computeBarberCollectedTotal(row);
                  const totalTips = addMoneyStrings(row.cashTips, row.cardTips);

                  return (
                    <Card
                      key={row.barberId}
                      onPress={() => {
                        router.push({
                          pathname: '/(admin)/barber/[id]',
                          params: {
                            id: String(row.barberId),
                            name: row.name,
                            counterNo: String(row.counterNo),
                            date: data.date,
                          },
                        });
                      }}
                      accessibilityLabel={`${row.name}, Counter ${row.counterNo}, total ${formatAedAmount(totalMoney)} ${SHOP_CURRENCY}, ${row.customers} customers. Tap to view all sales.`}
                      style={styles.barberCard}
                    >
                      <View style={styles.barberTopRow}>
                        <View style={styles.barberLeft}>
                          <View style={styles.counterBadge}>
                            <AppText variant="label" tone="accent" tabular dense>
                              C{row.counterNo}
                            </AppText>
                          </View>
                          <View style={styles.flex1}>
                            <AppText variant="heading" tone="primary" numberOfLines={1}>
                              {row.name}
                            </AppText>
                            <AppText variant="caption" tone="secondary" dense tabular>
                              {row.customers} {row.customers === 1 ? 'sale' : 'sales'}
                            </AppText>
                          </View>
                        </View>

                        <View style={styles.barberRight}>
                          <AppText variant="numeralMedium" tone="primary" dense>
                            {SHOP_CURRENCY} {formatAedAmount(totalMoney)}
                          </AppText>
                          <Ionicons
                            name="chevron-forward"
                            size={18}
                            color={colors.textSecondary}
                            accessibilityElementsHidden
                            importantForAccessibility="no-hide-descendants"
                          />
                        </View>
                      </View>

                      <View style={styles.barberBreakdown}>
                        <AppText variant="caption" tone="secondary" tabular dense>
                          Cash {formatAedAmount(row.cash)}
                        </AppText>
                        <AppText variant="caption" tone="secondary" tabular dense>
                          Card {formatAedAmount(row.card)}
                        </AppText>
                        <AppText variant="caption" tone="accent" tabular dense>
                          Tips {formatAedAmount(totalTips)}
                        </AppText>
                      </View>
                    </Card>
                  );
                })}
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
          title="Select Sales Date"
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
  flex1: {
    flex: 1,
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
  scrollTablet: {
    paddingHorizontal: spacing.xl,
  },
  totalCard: {
    gap: spacing.sm,
  },
  totalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  splitRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  splitPill: {
    flex: 1,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
    gap: 2,
  },
  sectionTitle: {
    marginTop: spacing.sm,
    letterSpacing: 0.7,
  },
  barberList: {
    gap: spacing.md,
  },
  barberCard: {
    gap: spacing.sm,
  },
  barberTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  barberLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  counterBadge: {
    backgroundColor: colors.accentTint,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
  },
  barberRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  barberBreakdown: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs + 2,
    gap: spacing.sm,
  },
});

