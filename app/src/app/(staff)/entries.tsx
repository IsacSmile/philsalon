import { memo, useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SHOP_CURRENCY, type EntryResponse } from '@philsalon/shared';
import { toUserErrorMessage } from '@/api/errors';
import { useEntries } from '@/api/hooks';
import { AppText, Card, EmptyState, ErrorState, SkeletonList } from '@/components';
import { canGoNextDubaiDate, formatDubaiDateLabel, stepDubaiDate } from '@/domain/dates';
import { formatAedAmount } from '@/domain/moneyFormat';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { hapticTap } from '@/utils/haptics';

interface EntryListRowProps {
  item: EntryResponse;
  onSelect: (id: string) => void;
}

const EntryListRow = memo(function EntryListRow({ item, onSelect }: EntryListRowProps) {
  const hasTip = item.tip !== '0.00';
  const isEdited = item.editCount > 0 && item.editedDubaiTime;

  return (
    <Card
      onPress={item.isVoided ? undefined : () => onSelect(item.id)}
      disabled={item.isVoided}
      accessibilityLabel={
        item.isVoided
          ? `Voided entry at ${item.dubaiTime}, ${formatAedAmount(item.amount)} ${SHOP_CURRENCY}`
          : `Entry at ${item.dubaiTime}, ${item.paymentMethod}, ${formatAedAmount(item.amount)} ${SHOP_CURRENCY}. Tap to edit.`
      }
      style={item.isVoided ? styles.voidedCard : undefined}
    >
      <View style={styles.cardTopRow}>
        <View style={styles.timeMethodRow}>
          <AppText variant="label" dense tone="primary" tabular>
            {item.dubaiTime}
          </AppText>
          <View style={styles.methodBadge}>
            <Ionicons
              name={item.paymentMethod === 'CASH' ? 'cash-outline' : 'card-outline'}
              size={15}
              color={colors.accent}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <AppText variant="caption" dense tone="accent" style={styles.methodText}>
              {item.paymentMethod === 'CASH' ? 'Cash' : 'Card'}
            </AppText>
          </View>
          {item.isVoided ? (
            <View style={styles.voidedBadge}>
              <AppText variant="caption" dense tone="danger" style={styles.badgeLabel}>
                Voided
              </AppText>
            </View>
          ) : isEdited ? (
            <View style={styles.editedBadge}>
              <AppText variant="caption" dense tone="secondary" style={styles.badgeLabel}>
                Edited {item.editedDubaiTime}
              </AppText>
            </View>
          ) : null}
        </View>

        <View style={styles.amountCol}>
          <AppText
            variant="numeralMedium"
            dense
            tone={item.isVoided ? 'disabled' : 'primary'}
            style={item.isVoided ? styles.strikeText : undefined}
          >
            {SHOP_CURRENCY} {formatAedAmount(item.amount)}
          </AppText>
          {hasTip ? (
            <AppText
              variant="caption"
              dense
              tone={item.isVoided ? 'disabled' : 'accent'}
              tabular
            >
              + {SHOP_CURRENCY} {formatAedAmount(item.tip)} tip
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={styles.chipsRow}>
        {item.services.map((svc, idx) => (
          <View key={`${svc.id}-${idx}`} style={styles.chip}>
            <AppText variant="caption" dense tone="secondary">
              {svc.name}
            </AppText>
          </View>
        ))}
      </View>
    </Card>
  );
});

export default function MyEntriesScreen() {
  const router = useRouter();
  const { contentMaxWidth, isTablet, touchTarget } = useLayout();
  const [selectedDate, setSelectedDate] = useState<string | undefined>(undefined);

  const entriesQuery = useEntries(selectedDate);
  const data = entriesQuery.data;
  const effectiveDate = selectedDate ?? data?.date;
  const todayDubai = data?.todayDubai;
  const items = data?.items ?? [];

  const canGoNext =
    Boolean(effectiveDate && todayDubai) &&
    canGoNextDubaiDate(effectiveDate!, todayDubai!);

  const handleStepDate = (delta: -1 | 1) => {
    if (!effectiveDate || !todayDubai) return;
    hapticTap();
    const next = stepDubaiDate(effectiveDate, delta, todayDubai);
    setSelectedDate(next === todayDubai ? undefined : next);
  };

  const handleSelectEntry = useCallback(
    (id: string) => {
      router.push({
        pathname: '/(staff)/entry/[id]',
        params: {
          id,
          date: effectiveDate ?? '',
        },
      });
    },
    [router, effectiveDate],
  );

  const renderItem = useCallback(
    ({ item }: { item: EntryResponse }) => (
      <EntryListRow item={item} onSelect={handleSelectEntry} />
    ),
    [handleSelectEntry],
  );

  return (
    <View style={styles.root}>
      <View style={[styles.container, { maxWidth: contentMaxWidth }]}>
        <View style={styles.dateBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous day"
            disabled={!effectiveDate || !todayDubai || entriesQuery.isPending}
            onPress={() => handleStepDate(-1)}
            style={({ pressed }) => [
              styles.dateNavBtn,
              { minWidth: touchTarget, minHeight: touchTarget },
              pressed && styles.dateNavPressed,
              (!effectiveDate || !todayDubai) && styles.dateNavDisabled,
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

          <View style={styles.dateCenter}>
            <AppText variant="heading" tone="primary" numberOfLines={1}>
              {effectiveDate && todayDubai
                ? formatDubaiDateLabel(effectiveDate, todayDubai)
                : 'Today'}
            </AppText>
            {effectiveDate ? (
              <AppText variant="caption" dense tone="secondary" tabular>
                {effectiveDate} · Dubai ({items.length})
              </AppText>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next day"
            disabled={!canGoNext || entriesQuery.isPending}
            onPress={() => handleStepDate(1)}
            style={({ pressed }) => [
              styles.dateNavBtn,
              { minWidth: touchTarget, minHeight: touchTarget },
              pressed && canGoNext && styles.dateNavPressed,
              !canGoNext && styles.dateNavDisabled,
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

        {entriesQuery.isPending ? (
          <SkeletonList rows={5} label="Loading your entries" />
        ) : entriesQuery.isError ? (
          <ErrorState
            title="Could not load entries"
            message={toUserErrorMessage(
              entriesQuery.error,
              'Network error. Pull down or tap retry.',
            )}
            onRetry={() => {
              void entriesQuery.refetch();
            }}
          />
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            initialNumToRender={12}
            windowSize={7}
            contentContainerStyle={[
              styles.listContent,
              items.length === 0 && styles.emptyContainer,
              isTablet && styles.listContentTablet,
            ]}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            refreshControl={
              <RefreshControl
                refreshing={entriesQuery.isRefetching}
                onRefresh={() => {
                  void entriesQuery.refetch();
                }}
                tintColor={colors.accent}
                colors={[colors.accent]}
              />
            }
            ListEmptyComponent={
              <EmptyState
                icon="receipt-outline"
                title={
                  effectiveDate === todayDubai
                    ? 'No customers yet today'
                    : 'No entries on this day'
                }
                hint={
                  effectiveDate === todayDubai
                    ? 'Entries you log will appear here right away.'
                    : 'Use the arrows above to view another day.'
                }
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
  dateNavBtn: {
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateNavPressed: {
    borderColor: colors.accent,
  },
  dateNavDisabled: {
    opacity: 0.4,
  },
  dateCenter: {
    flex: 1,
    alignItems: 'center',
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
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  timeMethodRow: {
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
    paddingVertical: 3,
  },
  methodText: {
    fontWeight: '600',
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
  badgeLabel: {
    fontSize: 12,
  },
  amountCol: {
    alignItems: 'flex-end',
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  chip: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
});
