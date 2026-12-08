import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppErrorBoundary, AppText, LoadingState } from '@/components';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { appQueryClient } from '@/session/queryClient';
import { useSessionStore } from '@/session/store';
import { colors, spacing } from '@/theme';

function RootNavigator() {
  const hydrated = useSessionStore((s) => s.hydrated);
  const hydrate = useSessionStore((s) => s.hydrate);
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (!hydrated) {
    return (
      <View style={styles.splash}>
        <AppText variant="display" tone="primary" style={styles.brand}>
          PHILSALON
        </AppText>
        <AppText variant="caption" tone="accent" style={styles.sub}>
          REGISTER · UAE
        </AppText>
        <View style={styles.loaderWrap}>
          <LoadingState message="Preparing register..." />
        </View>
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: reduceMotion ? 'none' : 'fade',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="staff-login" />
      <Stack.Screen name="barber-picker" />
      <Stack.Screen name="admin-login" />
      <Stack.Screen name="(staff)" />
      <Stack.Screen name="(admin)" />
    </Stack>
  );
}

export default function RootLayout() {
  const router = useRouter();
  const [restartKey, setRestartKey] = useState(0);

  const handleRestart = () => {
    setRestartKey((k) => k + 1);
    router.replace('/');
  };

  return (
    <SafeAreaProvider>
      <AppErrorBoundary key={restartKey} onRestart={handleRestart}>
        <QueryClientProvider client={appQueryClient}>
          <StatusBar style="light" />
          <RootNavigator />
        </QueryClientProvider>
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  brand: {
    letterSpacing: 3,
  },
  sub: {
    marginTop: spacing.xs,
    letterSpacing: 2,
    fontWeight: '600',
  },
  loaderWrap: {
    height: 110,
    marginTop: spacing.lg,
  },
});
