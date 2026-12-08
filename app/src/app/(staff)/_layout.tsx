import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button, ConfirmSheet, OfflineBanner, Toast } from '@/components';
import { useLayout } from '@/hooks/useLayout';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useSessionStore } from '@/session/store';
import { useToastStore } from '@/session/toastStore';
import { colors, radii, spacing } from '@/theme';
import { hapticTap } from '@/utils/haptics';

function StaffHeader() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { touchTarget, contentMaxWidth } = useLayout();
  const reduceMotion = useReduceMotion();

  const barber = useSessionStore((s) => s.barber);
  const clearBarberLockAndToken = useSessionStore((s) => s.clearBarberLockAndToken);
  const logoutStaffKeepLock = useSessionStore((s) => s.logoutStaffKeepLock);

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmSwitch, setConfirmSwitch] = useState(false);

  if (!barber) return null;

  return (
    <View style={[styles.headerOuter, { paddingTop: insets.top + spacing.sm }]}>
      <View style={[styles.headerInner, { maxWidth: contentMaxWidth }]}>
        <View style={styles.barberInfo}>
          <View style={styles.counterPill}>
            <AppText variant="label" dense tone="accent" tabular>
              C{barber.counterNo}
            </AppText>
          </View>
          <View style={styles.barberText}>
            <AppText variant="heading" tone="primary" numberOfLines={1}>
              {barber.name}
            </AppText>
            <AppText variant="caption" dense tone="secondary">
              Counter {barber.counterNo}
            </AppText>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Barber session menu"
          onPress={() => {
            hapticTap();
            setMenuOpen(true);
          }}
          style={({ pressed }) => [
            styles.menuBtn,
            { minWidth: touchTarget, minHeight: touchTarget },
            pressed && styles.menuBtnPressed,
          ]}
        >
          <Ionicons
            name="ellipsis-horizontal"
            size={22}
            color={colors.textPrimary}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        </Pressable>
      </View>

      <Modal
        visible={menuOpen}
        transparent
        animationType={reduceMotion ? 'none' : 'fade'}
        onRequestClose={() => setMenuOpen(false)}
      >
        <View style={styles.menuBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Close menu"
            onPress={() => setMenuOpen(false)}
          />
          <View
            accessibilityViewIsModal
            style={[styles.menuCard, { top: insets.top + 58 }]}
          >
            <Button
              title="Switch barber"
              variant="secondary"
              onPress={() => {
                setMenuOpen(false);
                setConfirmSwitch(true);
              }}
            />
            <Button
              title="Log out"
              variant="ghost"
              onPress={() => {
                setMenuOpen(false);
                void logoutStaffKeepLock().then(() => router.replace('/staff-login'));
              }}
            />
          </View>
        </View>
      </Modal>

      <ConfirmSheet
        visible={confirmSwitch}
        title="Switch barber?"
        message="This will unlock this device and return to the barber picker."
        confirmLabel="Switch barber"
        onConfirm={() => {
          setConfirmSwitch(false);
          void clearBarberLockAndToken().then(() => router.replace('/barber-picker'));
        }}
        onCancel={() => setConfirmSwitch(false)}
      />
    </View>
  );
}

export default function StaffLayout() {
  const { isTablet } = useLayout();
  const insets = useSafeAreaInsets();
  const hydrated = useSessionStore((s) => s.hydrated);
  const barberToken = useSessionStore((s) => s.barberToken);
  const barber = useSessionStore((s) => s.barber);

  const toastMessage = useToastStore((s) => s.message);
  const toastTone = useToastStore((s) => s.tone);
  const dismissToast = useToastStore((s) => s.dismiss);

  if (hydrated && (!barberToken || !barber)) {
    return <Redirect href="/staff-login" />;
  }

  return (
    <View style={styles.root}>
      <Toast message={toastMessage} tone={toastTone} onDismiss={dismissToast} />
      <Tabs
        backBehavior="initialRoute"
        screenOptions={{
          header: () => (
            <View>
              <StaffHeader />
              <OfflineBanner />
            </View>
          ),
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            borderTopWidth: 1,
            height: (isTablet ? 68 : 58) + insets.bottom,
            paddingBottom: Math.max(insets.bottom, spacing.xs),
            paddingTop: spacing.xs,
          },
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textSecondary,
          tabBarLabelStyle: {
            fontSize: isTablet ? 14 : 12,
            fontWeight: '600',
          },
          tabBarAllowFontScaling: true,
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'New Entry',
            tabBarAccessibilityLabel: 'New Entry',
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name="add-circle-outline"
                size={isTablet ? size + 4 : size}
                color={focused ? colors.accent : colors.textSecondary}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="entries"
          options={{
            title: 'My Entries',
            tabBarAccessibilityLabel: 'My Entries',
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name="receipt-outline"
                size={isTablet ? size + 4 : size}
                color={focused ? colors.accent : colors.textSecondary}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="services"
          options={{
            title: 'Services',
            tabBarAccessibilityLabel: 'Services',
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name="cut-outline"
                size={isTablet ? size + 4 : size}
                color={focused ? colors.accent : colors.textSecondary}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="entry/[id]"
          options={{
            href: null,
            title: 'Edit Entry',
          }}
        />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerOuter: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  headerInner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  barberInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  counterPill: {
    backgroundColor: colors.accentTint,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  barberText: {
    flex: 1,
  },
  menuBtn: {
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBtnPressed: {
    borderColor: colors.accent,
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  menuCard: {
    position: 'absolute',
    right: spacing.lg,
    width: 210,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.sm,
    gap: spacing.xs,
  },
});
