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
  ConfirmSheet,
  EmptyState,
  ErrorState,
  Screen,
  SkeletonList,
  SwitchRow,
  Toast,
} from '@/components';
import { useLayout } from '@/hooks/useLayout';
import { useSessionStore } from '@/session/store';
import { spacing } from '@/theme';
import { hapticError, hapticSuccess } from '@/utils/haptics';

export default function BarberPickerScreen() {
  const router = useRouter();
  const { columns, isTablet } = useLayout();

  const staffToken = useSessionStore((s) => s.staffToken);
  const barberToken = useSessionStore((s) => s.barberToken);
  const barber = useSessionStore((s) => s.barber);
  const noticeMessage = useSessionStore((s) => s.noticeMessage);
  const setBarberSession = useSessionStore((s) => s.setBarberSession);
  const logoutStaffKeepLock = useSessionStore((s) => s.logoutStaffKeepLock);
  const clearNotice = useSessionStore((s) => s.clearNotice);

  const [selected, setSelected] = useState<Barber | null>(null);
  const [lockDevice, setLockDevice] = useState<boolean>(!isTablet);
  const [submitting, setSubmitting] = useState(false);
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

  const openConfirm = (b: Barber) => {
    setSelected(b);
    setLockDevice(!isTablet);
    setSubmitError(null);
  };

  const handleConfirm = async () => {
    if (!selected || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await selectBarber({ barberId: selected.id });
      hapticSuccess();
      await setBarberSession({
        barberToken: res.token,
        barber: {
          id: res.barber.id,
          name: res.barber.name,
          counterNo: res.barber.counterNo,
        },
        lockDevice,
      });
      setSelected(null);
      router.replace('/(staff)');
    } catch (err) {
      hapticError();
      setSubmitError(toUserErrorMessage(err, 'Could not select barber. Please try again.'));
    } finally {
      setSubmitting(false);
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
            Select Barber
          </AppText>
          <AppText variant="body" tone="secondary" style={styles.subtitle}>
            Tap your counter to begin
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
              style={[styles.gridItem, { width: cardWidthPercent }]}
            >
              <BarberCard barber={item} onPress={() => openConfirm(item)} />
            </View>
          ))}
        </View>
      )}

      <ConfirmSheet
        visible={Boolean(selected)}
        title={
          selected
            ? `Continue as ${selected.name} (Counter ${selected.counterNo})`
            : ''
        }
        message="All entries logged in this session will be recorded under this counter."
        confirmLabel="Continue"
        loading={submitting}
        onConfirm={() => {
          void handleConfirm();
        }}
        onCancel={() => {
          if (!submitting) setSelected(null);
        }}
      >
        <SwitchRow
          label="Lock this device to this barber"
          description="Skip the barber picker next time after entering the shop PIN."
          value={lockDevice}
          onValueChange={setLockDevice}
          disabled={submitting}
        />
      </ConfirmSheet>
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
});
