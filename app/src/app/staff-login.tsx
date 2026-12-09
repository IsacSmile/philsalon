import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { loginStaff } from '@/api/endpoints';
import { ApiClientError, toUserErrorMessage } from '@/api/errors';
import { AppText, DeveloperSection, PinPad, Screen, SwitchRow, Toast } from '@/components';
import { useLayout } from '@/hooks/useLayout';
import {
  clearRememberedStaffPin,
  readRememberedStaffPin,
  saveRememberedStaffPin,
} from '@/session/remembered';
import { useSessionStore } from '@/session/store';
import { colors, radii, spacing } from '@/theme';
import { hapticSuccess, hapticTap } from '@/utils/haptics';

export default function StaffLoginScreen() {
  const router = useRouter();
  const { touchTarget, isShortHeight, isTablet } = useLayout();

  const staffToken = useSessionStore((s) => s.staffToken);
  const barberToken = useSessionStore((s) => s.barberToken);
  const barber = useSessionStore((s) => s.barber);
  const noticeMessage = useSessionStore((s) => s.noticeMessage);
  const setStaffToken = useSessionStore((s) => s.setStaffToken);
  const clearNotice = useSessionStore((s) => s.clearNotice);

  const [pin, setPin] = useState('');
  const [rememberPin, setRememberPin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  useEffect(() => {
    let active = true;
    void readRememberedStaffPin().then((savedPin) => {
      if (!active || !savedPin) return;
      setPin((prev) => (prev.length === 0 ? savedPin : prev));
      setRememberPin(true);
    });
    return () => {
      active = false;
    };
  }, []);

  if (barberToken && barber) {
    return <Redirect href="/(staff)" />;
  }
  if (staffToken) {
    return <Redirect href="/" />;
  }

  const handleSubmit = async () => {
    if (pin.length < 4 || loading) return;
    const submittedPin = pin;
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await loginStaff({ pin: submittedPin });
      if (rememberPin) {
        await saveRememberedStaffPin(submittedPin);
      } else {
        await clearRememberedStaffPin();
      }
      hapticSuccess();
      await setStaffToken(res.token);
      setPin(rememberPin ? submittedPin : '');
      router.replace('/');
    } catch (err) {
      setPin('');
      setShakeKey((k) => k + 1);
      if (err instanceof ApiClientError && err.kind === 'unauthorized') {
        await clearRememberedStaffPin();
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
        <View style={styles.topUtilityRow}>
          <View style={styles.locationBadge}>
            <View style={styles.liveDot} />
            <AppText variant="caption" dense tone="accent" style={styles.locationText}>
              DUBAI · AED
            </AppText>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Super Admin login"
            onPress={() => {
              hapticTap();
              router.push('/admin-login');
            }}
            hitSlop={6}
            style={({ pressed }) => [
              styles.adminPill,
              { minHeight: Math.max(40, touchTarget - 6) },
              pressed && styles.adminPillPressed,
            ]}
          >
            <Ionicons
              name="shield-checkmark-outline"
              size={16}
              color={colors.accent}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <AppText variant="label" dense tone="primary" style={styles.adminPillText}>
              Super Admin
            </AppText>
          </Pressable>
        </View>

        <View style={[styles.brandBlock, isShortHeight && styles.brandBlockCompact]}>
          <View style={[styles.crestCircle, isTablet && styles.crestCircleTablet]}>
            <AppText variant={isTablet ? 'display' : 'title'} tone="accent" style={styles.crestLetter}>
              P
            </AppText>
          </View>
          <AppText
            variant={isShortHeight ? 'title' : 'display'}
            tone="primary"
            style={styles.wordmark}
          >
            PHILSALON
          </AppText>
          <AppText variant="caption" tone="secondary" style={styles.subtitle}>
            PREMIUM COUNTER REGISTER
          </AppText>
        </View>

        <View style={[styles.authCard, isShortHeight && styles.authCardCompact]}>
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

          <View style={styles.rememberWrap}>
            <SwitchRow
              label="Remember PIN"
              value={rememberPin}
              onValueChange={(next) => {
                setRememberPin(next);
                if (!next) {
                  void clearRememberedStaffPin();
                }
              }}
              disabled={loading}
            />
          </View>
        </View>

        <DeveloperSection variant="footer" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  topUtilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  locationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accentTint,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  locationText: {
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  adminPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
  },
  adminPillPressed: {
    borderColor: colors.accent,
    backgroundColor: colors.accentTint,
  },
  adminPillText: {
    fontSize: 13,
  },
  brandBlock: {
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  brandBlockCompact: {
    marginTop: 0,
  },
  crestCircle: {
    width: 56,
    height: 56,
    borderRadius: radii.pill,
    backgroundColor: colors.accentTint,
    borderWidth: 1.5,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  crestCircleTablet: {
    width: 68,
    height: 68,
  },
  crestLetter: {
    fontFamily: 'serif',
    fontWeight: '700',
  },
  wordmark: {
    letterSpacing: 3.5,
  },
  subtitle: {
    marginTop: 2,
    letterSpacing: 2,
    fontWeight: '600',
  },
  authCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    gap: spacing.md,
    shadowColor: colors.textPrimary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  authCardCompact: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  rememberWrap: {
    marginTop: spacing.xs,
  },
});
