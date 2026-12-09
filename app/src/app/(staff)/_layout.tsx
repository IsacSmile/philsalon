import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Redirect, Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Barber } from '@philsalon/shared';
import { fetchActiveBarbers, selectBarber } from '@/api/endpoints';
import { toUserErrorMessage } from '@/api/errors';
import { AppText, OfflineBanner, Toast } from '@/components';
import { useLayout } from '@/hooks/useLayout';
import { useSessionStore } from '@/session/store';
import { useToastStore } from '@/session/toastStore';
import { colors, radii, spacing } from '@/theme';
import { hapticError, hapticSelect, hapticTap } from '@/utils/haptics';

function StaffHeader() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { touchTarget, contentMaxWidth, isShortHeight } = useLayout();

  const staffToken = useSessionStore((s) => s.staffToken);
  const barber = useSessionStore((s) => s.barber);
  const setBarberSession = useSessionStore((s) => s.setBarberSession);
  const logoutStaffKeepLock = useSessionStore((s) => s.logoutStaffKeepLock);
  const showToast = useToastStore((s) => s.show);

  const [switchingId, setSwitchingId] = useState<number | null>(null);

  const barbersQuery = useQuery({
    queryKey: ['staff', 'barbers', 'active'],
    queryFn: fetchActiveBarbers,
    enabled: Boolean(staffToken),
    staleTime: 60_000,
  });

  if (!barber) return null;

  const activeBarbers: Barber[] =
    barbersQuery.data && barbersQuery.data.length > 0
      ? barbersQuery.data
      : [
          {
            id: barber.id,
            name: barber.name,
            counterNo: barber.counterNo,
            isActive: true,
            createdAt: '',
          },
        ];

  const handleSwitchBarber = async (target: Barber) => {
    if (target.id === barber.id || switchingId !== null) return;
    hapticSelect();
    setSwitchingId(target.id);
    try {
      const res = await selectBarber({ barberId: target.id });
      await setBarberSession({
        barberToken: res.token,
        barber: {
          id: res.barber.id,
          name: res.barber.name,
          counterNo: res.barber.counterNo,
        },
        lockDevice: true,
      });
    } catch (err) {
      hapticError();
      showToast(toUserErrorMessage(err, 'Could not switch barber. Check Wi-Fi and retry.'), 'error');
    } finally {
      setSwitchingId(null);
    }
  };

  return (
    <View
      style={[
        styles.headerOuter,
        { paddingTop: insets.top + (isShortHeight ? spacing.xs : spacing.sm) },
      ]}
    >
      <View style={[styles.headerInner, { maxWidth: contentMaxWidth }]}>
        <View style={styles.topRow}>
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
                Counter {barber.counterNo} · Tap a barber below to switch
              </AppText>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Log out of staff register"
            onPress={() => {
              hapticTap();
              void logoutStaffKeepLock().then(() => router.replace('/staff-login'));
            }}
            hitSlop={4}
            style={({ pressed }) => [
              styles.logoutBtn,
              { minHeight: Math.max(40, touchTarget - 6) },
              pressed && styles.logoutPressed,
            ]}
          >
            <Ionicons
              name="log-out-outline"
              size={18}
              color={colors.textSecondary}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <AppText variant="caption" dense tone="secondary" style={styles.logoutText}>
              Log out
            </AppText>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.switcherRow}
          accessibilityRole="radiogroup"
          accessibilityLabel="Active barbers"
        >
          {activeBarbers.map((item) => {
            const selected = item.id === barber.id;
            const busy = switchingId === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="radio"
                accessibilityLabel={`${item.name}, Counter ${item.counterNo}`}
                accessibilityState={{ selected, disabled: switchingId !== null }}
                disabled={switchingId !== null}
                onPress={() => {
                  void handleSwitchBarber(item);
                }}
                style={({ pressed }) => [
                  styles.barberChip,
                  { minHeight: Math.max(44, touchTarget - 4) },
                  selected ? styles.barberChipSelected : styles.barberChipIdle,
                  pressed && !selected && styles.barberChipPressed,
                ]}
              >
                {busy ? (
                  <ActivityIndicator
                    size="small"
                    color={selected ? colors.textInverse : colors.accent}
                  />
                ) : (
                  <View
                    style={[
                      styles.chipCounterTag,
                      selected ? styles.chipCounterTagSelected : styles.chipCounterTagIdle,
                    ]}
                  >
                    <AppText
                      variant="caption"
                      dense
                      tone={selected ? 'inverse' : 'accent'}
                      tabular
                      style={styles.chipCounterText}
                    >
                      {item.counterNo}
                    </AppText>
                  </View>
                )}
                <AppText
                  variant="label"
                  dense
                  tone={selected ? 'inverse' : 'primary'}
                  numberOfLines={1}
                >
                  {item.name}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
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
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  headerInner: {
    width: '100%',
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  barberInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  counterPill: {
    backgroundColor: colors.accentTint,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
  },
  barberText: {
    flex: 1,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  logoutPressed: {
    borderColor: colors.accent,
  },
  logoutText: {
    fontWeight: '600',
  },
  switcherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 2,
  },
  barberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  barberChipSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  barberChipIdle: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  barberChipPressed: {
    borderColor: colors.accent,
    backgroundColor: colors.accentTint,
  },
  chipCounterTag: {
    minWidth: 22,
    height: 22,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  chipCounterTagSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  chipCounterTagIdle: {
    backgroundColor: colors.accentTint,
  },
  chipCounterText: {
    fontWeight: '700',
  },
});
