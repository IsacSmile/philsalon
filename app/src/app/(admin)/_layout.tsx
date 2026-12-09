import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button, OfflineBanner, Toast } from '@/components';
import { useLayout } from '@/hooks/useLayout';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useSessionStore } from '@/session/store';
import { useToastStore } from '@/session/toastStore';
import { colors, radii, spacing } from '@/theme';
import { hapticTap } from '@/utils/haptics';

function AdminHeader() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { touchTarget, contentMaxWidth } = useLayout();
  const reduceMotion = useReduceMotion();

  const adminEmail = useSessionStore((s) => s.adminEmail);
  const logoutAdmin = useSessionStore((s) => s.logoutAdmin);

  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <View style={[styles.headerOuter, { paddingTop: insets.top + spacing.sm }]}>
      <View style={[styles.headerInner, { maxWidth: contentMaxWidth }]}>
        <View style={styles.titleCol}>
          <View style={styles.badgeRow}>
            <View style={styles.adminPill}>
              <AppText variant="caption" dense tone="accent" style={styles.adminPillText}>
                SUPER ADMIN
              </AppText>
            </View>
            {adminEmail ? (
              <AppText variant="caption" dense tone="secondary" numberOfLines={1} style={styles.email}>
                {adminEmail}
              </AppText>
            ) : null}
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Admin menu"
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
              title="Log out"
              variant="secondary"
              onPress={() => {
                setMenuOpen(false);
                void logoutAdmin().then(() => router.replace('/admin-login'));
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

export default function AdminLayout() {
  const { isTablet } = useLayout();
  const insets = useSafeAreaInsets();
  const hydrated = useSessionStore((s) => s.hydrated);
  const adminToken = useSessionStore((s) => s.adminToken);

  const toastMessage = useToastStore((s) => s.message);
  const toastTone = useToastStore((s) => s.tone);
  const dismissToast = useToastStore((s) => s.dismiss);

  if (hydrated && !adminToken) {
    return <Redirect href="/admin-login" />;
  }

  return (
    <View style={styles.root}>
      <Toast message={toastMessage} tone={toastTone} onDismiss={dismissToast} />
      <Tabs
        backBehavior="initialRoute"
        screenOptions={{
          header: () => (
            <View>
              <AdminHeader />
              <OfflineBanner />
            </View>
          ),
          tabBarStyle: {
            backgroundColor: colors.background,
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
            title: 'Closing',
            tabBarAccessibilityLabel: 'Closing',
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name="stats-chart-outline"
                size={isTablet ? size + 4 : size}
                color={focused ? colors.accent : colors.textSecondary}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="sales"
          options={{
            title: 'Sales',
            tabBarAccessibilityLabel: 'Sales',
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name="wallet-outline"
                size={isTablet ? size + 4 : size}
                color={focused ? colors.accent : colors.textSecondary}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="ledger"
          options={{
            title: 'Ledger',
            tabBarAccessibilityLabel: 'Ledger',
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name="list-outline"
                size={isTablet ? size + 4 : size}
                color={focused ? colors.accent : colors.textSecondary}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="barbers"
          options={{
            title: 'Barbers',
            tabBarAccessibilityLabel: 'Barbers',
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name="people-outline"
                size={isTablet ? size + 4 : size}
                color={focused ? colors.accent : colors.textSecondary}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Settings',
            tabBarAccessibilityLabel: 'Settings',
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name="settings-outline"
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
            title: 'Entry Audit',
          }}
        />
        <Tabs.Screen
          name="barber/[id]"
          options={{
            href: null,
            title: 'Barber Sales',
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
    backgroundColor: colors.background,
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
  titleCol: {
    flex: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  adminPill: {
    backgroundColor: colors.accentTint,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  adminPillText: {
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  email: {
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
    width: 180,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.sm,
  },
});
