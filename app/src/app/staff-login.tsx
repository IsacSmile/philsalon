import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { loginStaff } from '@/api/endpoints';
import { ApiClientError, toUserErrorMessage } from '@/api/errors';
import { AppText, PinPad, Screen, Toast } from '@/components';
import { useLayout } from '@/hooks/useLayout';
import { useSessionStore } from '@/session/store';
import { spacing } from '@/theme';
import { hapticSuccess } from '@/utils/haptics';

export default function StaffLoginScreen() {
  const router = useRouter();
  const { touchTarget, isShortHeight } = useLayout();

  const staffToken = useSessionStore((s) => s.staffToken);
  const barberToken = useSessionStore((s) => s.barberToken);
  const barber = useSessionStore((s) => s.barber);
  const noticeMessage = useSessionStore((s) => s.noticeMessage);
  const setStaffToken = useSessionStore((s) => s.setStaffToken);
  const clearNotice = useSessionStore((s) => s.clearNotice);

  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  if (barberToken && barber) {
    return <Redirect href="/(staff)" />;
  }
  if (staffToken) {
    return <Redirect href="/" />;
  }

  const handleSubmit = async () => {
    if (pin.length < 4 || loading) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await loginStaff({ pin });
      hapticSuccess();
      await setStaffToken(res.token);
      setPin('');
      router.replace('/');
    } catch (err) {
      setPin('');
      setShakeKey((k) => k + 1);
      if (err instanceof ApiClientError && err.kind === 'unauthorized') {
        setErrorMsg('Incorrect shop PIN');
      } else {
        setErrorMsg(toUserErrorMessage(err, 'Unable to sign in. Please try again.'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll>
      <Toast message={noticeMessage} tone="info" onDismiss={clearNotice} />
      <View style={styles.container}>
        <View style={[styles.header, isShortHeight && styles.headerCompact]}>
          <AppText
            variant={isShortHeight ? 'title' : 'display'}
            tone="primary"
            style={styles.wordmark}
          >
            PHILSALON
          </AppText>
          <AppText variant="caption" tone="accent" style={styles.subtitle}>
            STAFF REGISTER · DUBAI
          </AppText>
        </View>

        <View style={styles.padWrap}>
          <PinPad
            value={pin}
            onChange={(next) => {
              if (errorMsg) setErrorMsg(null);
              setPin(next);
            }}
            onSubmit={handleSubmit}
            loading={loading}
            errorMessage={errorMsg}
            shakeKey={shakeKey}
          />
        </View>

        <View style={styles.footer}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Admin login"
            onPress={() => router.push('/admin-login')}
            hitSlop={8}
            style={({ pressed }) => [
              styles.adminLink,
              { minHeight: touchTarget },
              pressed && styles.pressed,
            ]}
          >
            <AppText variant="caption" tone="secondary">
              Admin
            </AppText>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  header: {
    alignItems: 'center',
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
  },
  headerCompact: {
    marginTop: 0,
    marginBottom: spacing.md,
  },
  wordmark: {
    letterSpacing: 3,
  },
  subtitle: {
    marginTop: spacing.xs,
    letterSpacing: 2,
    fontWeight: '600',
  },
  padWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  footer: {
    alignItems: 'center',
    marginTop: spacing.md,
  },
  adminLink: {
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
