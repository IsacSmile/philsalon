import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { SHOP_NAME, SHOP_TIMEZONE } from '@philsalon/shared';
import { ApiClientError, toUserErrorMessage } from '@/api/errors';
import { useChangeAdminPassword, useChangeStaffPin } from '@/api/hooks';
import { AppText, Button, Card, DeveloperSection, ServicesManager } from '@/components';
import {
  clearRememberedStaffPin,
  readRememberedAdminCred,
  saveRememberedAdminCred,
} from '@/session/remembered';
import {
  validateAdminPasswordChange,
  validateStaffPinChange,
} from '@/domain/adminForms';
import { useLayout } from '@/hooks/useLayout';
import { useSessionStore } from '@/session/store';
import { useToastStore } from '@/session/toastStore';
import { colors, radii, spacing } from '@/theme';
import { hapticError, hapticSelect, hapticSuccess } from '@/utils/haptics';

type SettingsSection = 'security' | 'services';

export default function AdminSettingsScreen() {
  const { contentMaxWidth, isTablet, touchTarget } = useLayout();
  const showToast = useToastStore((s) => s.show);
  const setAdminSession = useSessionStore((s) => s.setAdminSession);

  const [section, setSection] = useState<SettingsSection>('security');

  // Change Staff PIN state
  const changePinMutation = useChangeStaffPin();
  const [pinAdminPassword, setPinAdminPassword] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccessNote, setPinSuccessNote] = useState<string | null>(null);

  // Change Admin Password state
  const changePasswordMutation = useChangeAdminPassword();
  const [currPassword, setCurrPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);

  const pinValidation = validateStaffPinChange({
    currentPassword: pinAdminPassword,
    newPin,
    confirmPin,
  });

  const pwValidation = validateAdminPasswordChange({
    currentPassword: currPassword,
    newPassword,
    confirmPassword,
  });

  const handleSaveStaffPin = async () => {
    if (!pinValidation.valid || changePinMutation.isPending) return;
    setPinError(null);
    setPinSuccessNote(null);

    try {
      await changePinMutation.mutateAsync({
        currentPassword: pinAdminPassword.trim(),
        newPin: newPin.trim(),
      });
      hapticSuccess();
      await clearRememberedStaffPin();
      setPinAdminPassword('');
      setNewPin('');
      setConfirmPin('');
      setPinSuccessNote(
        'Staff PIN updated. All staff and barber devices must sign in again with the new PIN.',
      );
      showToast('Staff PIN updated', 'success');
    } catch (err) {
      hapticError();
      if (err instanceof ApiClientError) {
        if (err.kind === 'unauthorized' && err.code !== 'INVALID_CREDENTIALS') {
          return;
        }
        setPinError(
          err.status === 401
            ? 'Incorrect current password.'
            : toUserErrorMessage(err, 'Could not update staff PIN. Please retry.'),
        );
        return;
      }
      setPinError(toUserErrorMessage(err, 'Could not update staff PIN. Please retry.'));
    }
  };

  const handleSaveAdminPassword = async () => {
    if (!pwValidation.valid || changePasswordMutation.isPending) return;
    setPwError(null);

    try {
      const res = await changePasswordMutation.mutateAsync({
        currentPassword: currPassword.trim(),
        newPassword: newPassword.trim(),
      });
      await setAdminSession({ adminToken: res.token, email: res.admin.email });
      const existingRemembered = await readRememberedAdminCred();
      if (existingRemembered) {
        await saveRememberedAdminCred({
          email: res.admin.email,
          password: newPassword.trim(),
        });
      }
      hapticSuccess();
      setCurrPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Admin password updated', 'success');
    } catch (err) {
      hapticError();
      if (err instanceof ApiClientError) {
        if (err.kind === 'unauthorized' && err.code !== 'INVALID_CREDENTIALS') {
          return;
        }
        setPwError(
          err.status === 401
            ? 'Incorrect current password.'
            : toUserErrorMessage(err, 'Could not update password. Please retry.'),
        );
        return;
      }
      setPwError(toUserErrorMessage(err, 'Could not update password. Please retry.'));
    }
  };

  const appVersion = Constants.expoConfig?.version ?? '0.1.0';

  return (
    <View style={styles.root}>
      <View style={[styles.topTabsWrap, { maxWidth: contentMaxWidth }]}>
        <View style={styles.segmentRow}>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: section === 'security' }}
            onPress={() => {
              hapticSelect();
              setSection('security');
            }}
            style={[
              styles.segmentBtn,
              { minHeight: touchTarget },
              section === 'security' && styles.segmentActive,
            ]}
          >
            <AppText
              variant="label"
              tone={section === 'security' ? 'accent' : 'secondary'}
            >
              Security & Info
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: section === 'services' }}
            onPress={() => {
              hapticSelect();
              setSection('services');
            }}
            style={[
              styles.segmentBtn,
              { minHeight: touchTarget },
              section === 'services' && styles.segmentActive,
            ]}
          >
            <AppText
              variant="label"
              tone={section === 'services' ? 'accent' : 'secondary'}
            >
              Services
            </AppText>
          </Pressable>
        </View>
      </View>

      {section === 'services' ? (
        <View style={styles.servicesWrap}>
          <ServicesManager scope="admin" showHeader={false} />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex1}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.scrollContent,
              { maxWidth: contentMaxWidth },
              isTablet && styles.scrollTablet,
            ]}
          >
            <Card style={styles.card}>
              <AppText variant="heading" tone="primary">
                Change Staff PIN
              </AppText>
              <AppText variant="caption" tone="secondary">
                All staff and barber devices will be asked to re-enter the new PIN.
              </AppText>

              <TextInput
                value={pinAdminPassword}
                onChangeText={(t) => {
                  setPinAdminPassword(t);
                  if (pinError) setPinError(null);
                }}
                placeholder="Current admin password"
                placeholderTextColor={colors.textDisabled}
                secureTextEntry
                autoCapitalize="none"
                maxFontSizeMultiplier={1.4}
                editable={!changePinMutation.isPending}
                accessibilityLabel="Current admin password for PIN change"
                style={[styles.input, { minHeight: touchTarget }]}
              />

              <TextInput
                value={newPin}
                onChangeText={(t) => {
                  setNewPin(t.replace(/\D/g, '').slice(0, 8));
                  if (pinError) setPinError(null);
                }}
                placeholder="New staff PIN (4–8 digits)"
                placeholderTextColor={colors.textDisabled}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={8}
                maxFontSizeMultiplier={1.4}
                editable={!changePinMutation.isPending}
                accessibilityLabel="New staff PIN"
                style={[styles.input, { minHeight: touchTarget }]}
              />

              <TextInput
                value={confirmPin}
                onChangeText={(t) => {
                  setConfirmPin(t.replace(/\D/g, '').slice(0, 8));
                  if (pinError) setPinError(null);
                }}
                placeholder="Confirm new staff PIN"
                placeholderTextColor={colors.textDisabled}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={8}
                maxFontSizeMultiplier={1.4}
                editable={!changePinMutation.isPending}
                accessibilityLabel="Confirm new staff PIN"
                style={[styles.input, { minHeight: touchTarget }]}
              />

              {pinError || (newPin.length > 0 && !pinValidation.valid) ? (
                <AppText variant="caption" tone="danger">
                  {pinError ?? pinValidation.error}
                </AppText>
              ) : null}

              {pinSuccessNote ? (
                <AppText variant="caption" tone="success">
                  {pinSuccessNote}
                </AppText>
              ) : null}

              <Button
                title="Update Staff PIN"
                variant="primary"
                loading={changePinMutation.isPending}
                disabled={!pinValidation.valid}
                onPress={() => {
                  void handleSaveStaffPin();
                }}
              />
            </Card>

            <Card style={styles.card}>
              <AppText variant="heading" tone="primary">
                Change Admin Password
              </AppText>
              <AppText variant="caption" tone="secondary">
                Minimum 10 characters. Other admin sessions will be signed out.
              </AppText>

              <TextInput
                value={currPassword}
                onChangeText={(t) => {
                  setCurrPassword(t);
                  if (pwError) setPwError(null);
                }}
                placeholder="Current password"
                placeholderTextColor={colors.textDisabled}
                secureTextEntry
                autoCapitalize="none"
                maxFontSizeMultiplier={1.4}
                editable={!changePasswordMutation.isPending}
                accessibilityLabel="Current admin password"
                style={[styles.input, { minHeight: touchTarget }]}
              />

              <TextInput
                value={newPassword}
                onChangeText={(t) => {
                  setNewPassword(t);
                  if (pwError) setPwError(null);
                }}
                placeholder="New password (min 10 chars)"
                placeholderTextColor={colors.textDisabled}
                secureTextEntry
                autoCapitalize="none"
                maxFontSizeMultiplier={1.4}
                editable={!changePasswordMutation.isPending}
                accessibilityLabel="New admin password"
                style={[styles.input, { minHeight: touchTarget }]}
              />

              <TextInput
                value={confirmPassword}
                onChangeText={(t) => {
                  setConfirmPassword(t);
                  if (pwError) setPwError(null);
                }}
                placeholder="Confirm new password"
                placeholderTextColor={colors.textDisabled}
                secureTextEntry
                autoCapitalize="none"
                maxFontSizeMultiplier={1.4}
                editable={!changePasswordMutation.isPending}
                accessibilityLabel="Confirm new admin password"
                style={[styles.input, { minHeight: touchTarget }]}
              />

              {pwError || (newPassword.length > 0 && !pwValidation.valid) ? (
                <AppText variant="caption" tone="danger">
                  {pwError ?? pwValidation.error}
                </AppText>
              ) : null}

              <Button
                title="Update Admin Password"
                variant="secondary"
                loading={changePasswordMutation.isPending}
                disabled={!pwValidation.valid}
                onPress={() => {
                  void handleSaveAdminPassword();
                }}
              />
            </Card>

            <Card style={styles.card}>
              <AppText variant="heading" tone="primary">
                Shop Details
              </AppText>
              <View style={styles.infoRow}>
                <AppText variant="body" tone="secondary">
                  Shop
                </AppText>
                <AppText variant="label" tone="primary">
                  {SHOP_NAME}
                </AppText>
              </View>
              <View style={styles.infoRow}>
                <AppText variant="body" tone="secondary">
                  Timezone
                </AppText>
                <AppText variant="label" tone="primary">
                  {SHOP_TIMEZONE}
                </AppText>
              </View>
              <View style={styles.infoRow}>
                <AppText variant="body" tone="secondary">
                  App Version
                </AppText>
                <AppText variant="label" tone="primary" tabular>
                  {appVersion}
                </AppText>
              </View>
            </Card>

            <DeveloperSection variant="card" />
          </ScrollView>
        </KeyboardAvoidingView>
      )}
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
  servicesWrap: {
    flex: 1,
    width: '100%',
  },
  topTabsWrap: {
    width: '100%',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    backgroundColor: colors.accentTint,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  scrollContent: {
    width: '100%',
    alignSelf: 'center',
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  scrollTablet: {
    paddingHorizontal: spacing.xl,
  },
  card: {
    gap: spacing.md,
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
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});

