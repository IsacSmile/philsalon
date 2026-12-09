import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import type { Barber } from '@philsalon/shared';
import { fetchActiveBarbers, selectBarber } from '@/api/endpoints';
import { toUserErrorMessage } from '@/api/errors';
import {
  AppText,
  BarberCard,
  Button,
  EmptyState,
  ErrorState,
  Screen,
  SkeletonList,
  Toast,
} from '@/components';
import { useLayout } from '@/hooks/useLayout';
import { useSessionStore } from '@/session/store';
import { spacing } from '@/theme';
import { hapticError, hapticSuccess } from '@/utils/haptics';

export default function BarberPickerScreen() {
  const router = useRouter();
  const { columns } = useLayout();

  const staffToken = useSessionStore((s) => s.staffToken);
  const barberToken = useSessionStore((s) => s.barberToken);
  const barber = useSessionStore((s) => s.barber);
  const noticeMessage = useSessionStore((s) => s.noticeMessage);
  const setBarberSession = useSessionStore((s) => s.setBarberSession);
  const logoutStaffKeepLock = useSessionStore((s) => s.logoutStaffKeepLock);
  const clearNotice = useSessionStore((s) => s.clearNotice);

  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const barbersQuery = useQuery({
    queryKey: ['staff', 'barbers', 'active'],
    queryFn: fetchActiveBarbers,
    enabled: Boolean(staffToken),
  });

  if (!staffToken) {
    return <Redirect href="/staff-login" />;
  }
  if (barberToken && barber) {
    return <Redirect href="/(staff)" />;
  }

  const handleSelectImmediate = async (selectedBarber: Barber) => {
    if (submittingId !== null) return;
    setSubmittingId(selectedBarber.id);
    setSubmitError(null);

    try {
      const res = await selectBarber({ barberId: selectedBarber.id });
      hapticSuccess();
      await setBarberSession({
        barberToken: res.token,
        barber: {
          id: res.barber.id,
          name: res.barber.name,
          counterNo: res.barber.counterNo,
        },
        lockDevice: true,
      });
      router.replace('/(staff)');
    } catch (err) {
      hapticError();
      setSubmitError(toUserErrorMessage(err, 'Could not select barber. Please try again.'));
    } finally {
      setSubmittingId(null);
    }
  };

  const items = barbersQuery.data ?? [];
  const cardWidthPercent = `${Math.floor(1000 / columns) / 10}%` as `${number}%`;

  return (
    <Screen
      scroll
      refreshing={barbersQuery.isRefetching}
      onRefresh={() => {
        void barbersQuery.refetch();
      }}
    >
      <Toast
        message={submitError ?? noticeMessage}
        tone={submitError ? 'error' : 'info'}
        onDismiss={() => {
          setSubmitError(null);
          clearNotice();
        }}
      />

      <View style={styles.topBar}>
        <View style={styles.titleCol}>
          <AppText variant="title" tone="primary">
            Choose Barber
          </AppText>
          <AppText variant="body" tone="secondary" style={styles.subtitle}>
            Tap any counter — you can switch anytime inside
          </AppText>
        </View>
        <Button
          title="Log out"
          variant="ghost"
          onPress={() => {
            void logoutStaffKeepLock().then(() => router.replace('/staff-login'));
          }}
        />
      </View>

      {barbersQuery.isPending ? (
        <SkeletonList rows={4} label="Loading active barbers" />
      ) : barbersQuery.isError ? (
        <ErrorState
          title="Could not load barbers"
          message={toUserErrorMessage(barbersQuery.error, 'Network error. Pull down or tap retry.')}
          onRetry={() => {
            void barbersQuery.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="No active barbers"
          hint="Ask the shop admin to activate at least one barber."
          actionLabel="Retry"
          onAction={() => {
            void barbersQuery.refetch();
          }}
        />
      ) : (
        <View style={styles.grid}>
          {items.map((item) => (
            <View
              key={item.id}
              style={[
                styles.gridItem,
                { width: cardWidthPercent },
                submittingId !== null && submittingId !== item.id && styles.dimmed,
              ]}
            >
              <BarberCard
                barber={item}
                onPress={() => {
                  void handleSelectImmediate(item);
                }}
              />
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  titleCol: {
    flex: 1,
  },
  subtitle: {
    marginTop: spacing.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -spacing.sm,
  },
  gridItem: {
    padding: spacing.sm,
  },
  dimmed: {
    opacity: 0.55,
  },
});
