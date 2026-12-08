import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { selectBarber } from '@/api/endpoints';
import { ApiClientError, toUserErrorMessage } from '@/api/errors';
import { Button, ErrorState, LoadingState, Screen } from '@/components';
import { resolveStartRoute } from '@/session/routing';
import { useSessionStore } from '@/session/store';
import { spacing } from '@/theme';

export default function IndexGateScreen() {
  const router = useRouter();
  const hydrated = useSessionStore((s) => s.hydrated);
  const staffToken = useSessionStore((s) => s.staffToken);
  const barberToken = useSessionStore((s) => s.barberToken);
  const lockedBarberId = useSessionStore((s) => s.lockedBarberId);
  const barber = useSessionStore((s) => s.barber);
  const setBarberSession = useSessionStore((s) => s.setBarberSession);
  const clearBarberLockAndToken = useSessionStore((s) => s.clearBarberLockAndToken);
  const logoutStaffKeepLock = useSessionStore((s) => s.logoutStaffKeepLock);

  const [networkError, setNetworkError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const runStartup = useCallback(async () => {
    if (!hydrated) return;

    const decision = resolveStartRoute({
      staffToken,
      barberToken,
      lockedBarberId,
      hasBarberProfile: Boolean(barber),
    });

    if (decision.action === 'navigate') {
      router.replace(decision.route);
      return;
    }

    setNetworkError(null);
    try {
      const res = await selectBarber({ barberId: decision.barberId });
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
      if (err instanceof ApiClientError) {
        if (err.kind === 'unauthorized') {
          router.replace('/staff-login');
          return;
        }
        if (err.kind === 'validation') {
          await clearBarberLockAndToken(
            'Your locked barber is no longer active. Please pick a barber.',
          );
          router.replace('/barber-picker');
          return;
        }
        setNetworkError(
          toUserErrorMessage(
            err,
            'Could not connect to the shop server. Check Wi-Fi and retry.',
          ),
        );
        return;
      }
      setNetworkError(
        toUserErrorMessage(
          err,
          'Could not connect to the shop server. Check Wi-Fi and retry.',
        ),
      );
    }
  }, [
    hydrated,
    staffToken,
    barberToken,
    lockedBarberId,
    barber,
    router,
    setBarberSession,
    clearBarberLockAndToken,
  ]);

  useEffect(() => {
    void runStartup();
  }, [runStartup, attempt]);

  if (networkError) {
    return (
      <Screen>
        <ErrorState
          title="Connection issue"
          message={networkError}
          onRetry={() => setAttempt((a) => a + 1)}
        />
        <View style={styles.secondaryAction}>
          <Button
            title="Switch to Staff Login"
            variant="ghost"
            onPress={() => {
              void logoutStaffKeepLock().then(() => router.replace('/staff-login'));
            }}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <LoadingState message="Opening Philsalon Register..." />
    </Screen>
  );
}

const styles = StyleSheet.create({
  secondaryAction: {
    paddingBottom: spacing.xl,
  },
});
