import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { loginAdmin } from '@/api/endpoints';
import { ApiClientError, toUserErrorMessage } from '@/api/errors';
import { AppText, Button, Card, Screen, SwitchRow, Toast } from '@/components';
import { useLayout } from '@/hooks/useLayout';
import {
  clearRememberedAdminCred,
  readRememberedAdminCred,
  saveRememberedAdminCred,
} from '@/session/remembered';
import { useSessionStore } from '@/session/store';
import { colors, radii, spacing } from '@/theme';
import { hapticError, hapticSuccess } from '@/utils/haptics';

export default function AdminLoginScreen() {
  const router = useRouter();
  const { touchTarget } = useLayout();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const adminToken = useSessionStore((s) => s.adminToken);
  const adminNoticeMessage = useSessionStore((s) => s.adminNoticeMessage);
  const setAdminSession = useSessionStore((s) => s.setAdminSession);
  const clearAdminNotice = useSessionStore((s) => s.clearAdminNotice);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberCred, setRememberCred] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void readRememberedAdminCred().then((saved) => {
      if (!active || !saved) return;
      setEmail((prev) => (prev === '' ? saved.email : prev));
      setPassword((prev) => (prev === '' ? saved.password : prev));
      setRememberCred(true);
    });
    return () => {
      active = false;
    };
  }, []);

  if (adminToken) {
    return <Redirect href="/(admin)" />;
  }

  const canSubmit = email.trim().length > 0 && password.trim().length > 0 && !loading;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await loginAdmin({ email: trimmedEmail, password: trimmedPassword });
      if (rememberCred) {
        await saveRememberedAdminCred({ email: trimmedEmail, password: trimmedPassword });
      } else {
        await clearRememberedAdminCred();
      }
      hapticSuccess();
      await setAdminSession({ adminToken: res.token, email: res.admin.email });
      if (!rememberCred) setPassword('');
      router.replace('/(admin)');
    } catch (err) {
      hapticError();
      if (err instanceof ApiClientError && err.kind === 'unauthorized') {
        setErrorMsg('Invalid email or password');
      } else {
        setErrorMsg(toUserErrorMessage(err, 'Unable to sign in. Please try again.'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll>
      <Toast message={adminNoticeMessage} tone="info" onDismiss={clearAdminNotice} />
      <View style={styles.container}>
        <View style={styles.topRow}>
          <Button
            title="Staff Login"
            variant="ghost"
            onPress={() => router.replace('/staff-login')}
          />
        </View>

        <View style={styles.formWrap}>
          <View style={styles.headerBlock}>
            <View style={styles.crest}>
              <Ionicons
                name="shield-checkmark-outline"
                size={26}
                color={colors.accent}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
            </View>
            <AppText variant="display" tone="primary">
              Super Admin
            </AppText>
            <AppText variant="body" tone="secondary" style={styles.subtitle}>
              Sign in to view daily closing, barber sales, and shop settings
            </AppText>
          </View>

          <Card style={styles.card}>
            <View style={styles.field}>
              <AppText variant="label" tone="secondary" style={styles.fieldLabel}>
                Email
              </AppText>
              <TextInput
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="admin@philsalon.ae"
                placeholderTextColor={colors.textDisabled}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                returnKeyType="next"
                maxFontSizeMultiplier={1.4}
                onSubmitEditing={() => passwordRef.current?.focus()}
                accessibilityLabel="Admin email"
                editable={!loading}
                style={[styles.input, { minHeight: touchTarget }]}
              />
            </View>

            <View style={styles.field}>
              <AppText variant="label" tone="secondary" style={styles.fieldLabel}>
                Password
              </AppText>
              <View style={styles.passwordRow}>
                <TextInput
                  ref={passwordRef}
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Enter password"
                  placeholderTextColor={colors.textDisabled}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  maxFontSizeMultiplier={1.4}
                  onSubmitEditing={() => {
                    void handleSubmit();
                  }}
                  accessibilityLabel="Admin password"
                  editable={!loading}
                  style={[styles.input, styles.passwordInput, { minHeight: touchTarget }]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={({ pressed }) => [
                    styles.eyeBtn,
                    { minWidth: touchTarget, minHeight: touchTarget },
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={22}
                    color={colors.textSecondary}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  />
                </Pressable>
              </View>
            </View>

            <SwitchRow
              label="Remember email & password"
              value={rememberCred}
              onValueChange={(next) => {
                setRememberCred(next);
                if (!next) {
                  void clearRememberedAdminCred();
                }
              }}
              disabled={loading}
            />

            {errorMsg ? (
              <AppText variant="caption" tone="danger" style={styles.error}>
                {errorMsg}
              </AppText>
            ) : null}

            <Button
              title="Sign In"
              onPress={() => {
                void handleSubmit();
              }}
              loading={loading}
              disabled={!canSubmit}
              style={styles.submitBtn}
            />
          </Card>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topRow: {
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  formWrap: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  headerBlock: {
    marginBottom: spacing.xl,
  },
  crest: {
    width: 48,
    height: 48,
    borderRadius: radii.pill,
    backgroundColor: colors.accentTint,
    borderWidth: 1,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  subtitle: {
    marginTop: spacing.xs,
  },
  card: {
    gap: spacing.lg,
  },
  field: {
    gap: spacing.xs,
  },
  fieldLabel: {
    marginBottom: 2,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
    fontSize: 16,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  passwordInput: {
    flex: 1,
  },
  eyeBtn: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    borderColor: colors.accent,
  },
  error: {
    textAlign: 'center',
  },
  submitBtn: {
    marginTop: spacing.xs,
  },
});
