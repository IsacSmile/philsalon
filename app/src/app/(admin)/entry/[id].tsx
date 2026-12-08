import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { toUserErrorMessage } from '@/api/errors';
import { useEntryAudit } from '@/api/hooks';
import { AppText, Card, ErrorState, LoadingState } from '@/components';
import { computeAuditTimeline } from '@/domain/auditDiff';
import { formatAedWithCurrency } from '@/domain/moneyFormat';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { hapticTap } from '@/utils/haptics';

export default function AdminEntryAuditScreen() {
  const router = useRouter();
  const { contentMaxWidth, isTablet, touchTarget } = useLayout();
  const params = useLocalSearchParams<{ id?: string }>();
  const entryId = typeof params.id === 'string' ? params.id : '';

  const auditQuery = useEntryAudit(entryId);
  const data = auditQuery.data;

  const timeline = useMemo(() => {
    if (!data) return [];
    return computeAuditTimeline(data.entry, data.audits);
  }, [data]);

  return (
    <View style={styles.root}>
      <View style={[styles.subHeaderOuter, { maxWidth: contentMaxWidth }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Ledger"
          onPress={() => {
            hapticTap();
            router.back();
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
            Ledger
          </AppText>
        </Pressable>
        <AppText variant="label" tone="accent">
          Entry Audit
        </AppText>
      </View>

      {auditQuery.isPending ? (
        <LoadingState message="Loading entry audit..." />
      ) : auditQuery.isError ? (
        <ErrorState
          title="Could not load entry"
          message={toUserErrorMessage(
            auditQuery.error,
            'Could not load entry audit. Tap retry.',
          )}
          onRetry={() => {
            void auditQuery.refetch();
          }}
        />
      ) : data ? (
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={[
            styles.scrollContent,
            { maxWidth: contentMaxWidth },
            isTablet && styles.scrollTablet,
          ]}
        >
          <Card style={styles.entryCard}>
            <View style={styles.topRow}>
              <View>
                <AppText variant="title" tone="primary">
                  Counter {data.entry.counterNo} · {data.entry.barberName}
                </AppText>
                <AppText variant="caption" tone="secondary" tabular>
                  {data.entry.createdAt.slice(0, 10)} · {data.entry.dubaiTime} Dubai
                </AppText>
              </View>
              <View
                style={[
                  styles.statusBadge,
                  data.entry.isVoided ? styles.voidBadge : styles.activeBadge,
                ]}
              >
                <AppText
                  variant="caption"
                  tone={data.entry.isVoided ? 'danger' : 'success'}
                >
                  {data.entry.isVoided ? 'Voided' : 'Active'}
                </AppText>
              </View>
            </View>

            <View style={styles.detailGrid}>
              <View style={styles.detailItem}>
                <AppText variant="caption" tone="secondary">
                  Payment
                </AppText>
                <AppText variant="heading" tone="primary">
                  {data.entry.paymentMethod}
                </AppText>
              </View>
              <View style={styles.detailItem}>
                <AppText variant="caption" tone="secondary">
                  Amount
                </AppText>
                <AppText variant="numeralMedium" tone="primary">
                  {formatAedWithCurrency(data.entry.amount)}
                </AppText>
              </View>
              <View style={styles.detailItem}>
                <AppText variant="caption" tone="secondary">
                  Tip
                </AppText>
                <AppText variant="numeralMedium" tone="accent">
                  {formatAedWithCurrency(data.entry.tip)}
                </AppText>
              </View>
            </View>

            <View style={styles.chipsRow}>
              {data.entry.services.map((s, idx) => (
                <View key={`${s.id}-${idx}`} style={styles.chip}>
                  <AppText variant="caption" tone="primary">
                    {s.name}
                  </AppText>
                </View>
              ))}
            </View>

            {data.entry.isVoided ? (
              <AppText variant="caption" tone="danger">
                Voided{data.entry.voidedDubaiTime ? ` at ${data.entry.voidedDubaiTime}` : ''}
                {data.entry.voidedByName ? ` by ${data.entry.voidedByName}` : ''}
              </AppText>
            ) : null}
          </Card>

          <AppText variant="label" tone="secondary" style={styles.sectionTitle}>
            AUDIT HISTORY ({timeline.length})
          </AppText>

          {timeline.length === 0 ? (
            <Card>
              <AppText variant="body" tone="secondary">
                No edits or voids recorded.
              </AppText>
            </Card>
          ) : (
            <View style={styles.auditList}>
              {timeline.map((item) => (
                <Card key={item.id} style={styles.auditCard}>
                  <View style={styles.auditHeader}>
                    <AppText variant="label" tone="primary">
                      {item.changedByName ?? 'Staff'}
                    </AppText>
                    <AppText variant="caption" tone="secondary" tabular>
                      {item.changedAt.slice(0, 10)} · {item.changedDubaiTime}
                    </AppText>
                  </View>

                  {item.diffs.map((d) => (
                    <View key={d.field} style={styles.diffRow}>
                      <AppText variant="caption" tone="accent">
                        {d.field}
                      </AppText>
                      <AppText variant="body" tone="secondary">
                        {d.before} →{' '}
                        <AppText variant="body" tone="primary">
                          {d.after}
                        </AppText>
                      </AppText>
                    </View>
                  ))}
                </Card>
              ))}
            </View>
          )}
        </ScrollView>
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
  flex1: {
    flex: 1,
    width: '100%',
  },
  subHeaderOuter: {
    width: '100%',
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
  scrollContent: {
    width: '100%',
    alignSelf: 'center',
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  scrollTablet: {
    paddingHorizontal: spacing.xl,
  },
  entryCard: {
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  statusBadge: {
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  activeBadge: {
    borderColor: colors.success,
    backgroundColor: colors.successTint,
  },
  voidBadge: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerTint,
  },
  detailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.lg,
  },
  detailItem: {
    gap: 2,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  sectionTitle: {
    marginTop: spacing.sm,
    letterSpacing: 0.7,
  },
  auditList: {
    gap: spacing.md,
  },
  auditCard: {
    gap: spacing.sm,
  },
  auditHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  diffRow: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: 2,
  },
});

